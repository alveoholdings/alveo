import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "@/utils/database";
import { withPermissionCheck } from "@/utils/permissionsManager";
import { refreshSessionDiscordEmbed } from "@/lib/sessionEmbed";

const roleAssignmentLimits: { [key: string]: { count: number; resetTime: number } } = {};
function checkRoleAssignmentRateLimit(req: NextApiRequest, res: NextApiResponse): boolean {
  const workspaceId = req.query?.id || 'unknown';
  const userId = (req as any).session?.userid || 'anonymous';
  const key = `workspace:${workspaceId}:user:${userId}`;
  const now = Date.now();
  const windowMs = 2 * 1000;
  const maxRequests = 10;

  let entry = roleAssignmentLimits[key];
  if (!entry || now >= entry.resetTime) {
    entry = { count: 0, resetTime: now + windowMs };
    roleAssignmentLimits[key] = entry;
  }

  entry.count++;
  if (entry.count > maxRequests) {
    res.status(429).json({
      success: false,
      error: 'Too many role assignment requests. Slow down!'
    });
    return false;
  }
  return true;
}

function resolveChannelIdForSession(updatedSession: any): string | undefined {
  if (updatedSession.discordChannelId?.trim()) {
    return updatedSession.discordChannelId.trim();
  }

  const rawType = (
    updatedSession.type ||
    updatedSession.sessionType?.name ||
    ""
  )
    .toLowerCase()
    .trim();

  if (rawType === "training" || rawType.includes("training")) {
    return process.env.DISCORD_TRAINING_CHANNEL_ID?.trim() || undefined;
  }
  if (rawType === "shift" || rawType.includes("shift")) {
    return process.env.DISCORD_SHIFT_CHANNEL_ID?.trim() || undefined;
  }
  if (rawType === "event" || rawType.includes("event")) {
    return process.env.DISCORD_EVENT_CHANNEL_ID?.trim() || undefined;
  }
  if (rawType === "other" || rawType.includes("other")) {
    return process.env.DISCORD_OTHER_CHANNEL_ID?.trim() || undefined;
  }

  return undefined;
}

function resolveSessionEndDate(updatedSession: any): Date | null {
  const start = new Date(updatedSession.date);
  if (Number.isNaN(start.getTime())) return null;

  const durationMinutes = Number(
    (updatedSession as any).duration ??
      (updatedSession.sessionType as any)?.duration
  );

  if (Number.isFinite(durationMinutes) && durationMinutes > 0) {
    return new Date(start.getTime() + durationMinutes * 60 * 1000);
  }
  return null;
}

async function syncSessionDiscordEmbed(sessionId: string) {
  console.log(`[SessionEmbedSync] Starting sync for session=${sessionId}`);

  const updatedSession = await prisma.session.findUnique({
    where: { id: sessionId },
    include: {
      sessionType: true,
      sessionTag: true,
      owner: true,
      users: {
        where: {
          archived: { not: true },
        },
        include: {
          user: true,
        },
      },
    },
  });

  if (!updatedSession) {
    console.warn(`[SessionEmbedSync] Session not found in DB: ${sessionId}`);
    return;
  }

  const channelId = resolveChannelIdForSession(updatedSession);

  if (!channelId) {
    console.warn(
      `[SessionEmbedSync] Skipped: no channelId for session=${sessionId} (type=${updatedSession.type || updatedSession.sessionType?.name || "unknown"})`
    );
    return;
  }

  const slotsConfig: any[] = Array.isArray((updatedSession.sessionType as any)?.slots)
    ? (updatedSession.sessionType as any).slots
    : [];

  const primaryHostSlotDef = slotsConfig.find((s) => s?.hostRole === "primary");
  const coHostSlotDef = slotsConfig.find(
    (s) =>
      s?.id !== primaryHostSlotDef?.id &&
      (s?.hostRole === "secondary" ||
        s?.name?.toLowerCase().includes("co-host") ||
        s?.name?.toLowerCase().includes("cohost"))
  );

  const primaryAssignment = primaryHostSlotDef
    ? updatedSession.users.find(
        (u) => u.roleID === primaryHostSlotDef.id && (u.slot === 1 || u.slot === 0)
      )
    : updatedSession.users.find((u) => u.slot === 1 || u.slot === 0);

  const coHostAssignment = coHostSlotDef
    ? updatedSession.users.find(
        (u) => u.roleID === coHostSlotDef.id && (u.slot === 1 || u.slot === 0)
      )
    : undefined;

  const hostUsername = updatedSession.ownerId
    ? updatedSession.owner?.username ||
      updatedSession.owner?.displayName ||
      String(updatedSession.ownerId)
    : primaryAssignment
      ? primaryAssignment.user?.username ||
        primaryAssignment.user?.displayName ||
        String(primaryAssignment.userid)
      : null;

  const hostRobloxId = updatedSession.ownerId
    ? updatedSession.ownerId.toString()
    : primaryAssignment
      ? primaryAssignment.userid.toString()
      : null;

  const kindLabel =
    updatedSession.type ||
    updatedSession.sessionType?.name ||
    "Training";

  const title =
    updatedSession.name ||
    updatedSession.sessionType?.name ||
    `${kindLabel} Session has been planned`;

  console.log(
    `[SessionEmbedSync] Syncing embed for session=${sessionId} channel=${channelId} host=${hostUsername ?? "none"} prevMsg=${updatedSession.discordMessageId ?? "none"}`
  );

  const newMessageId = await refreshSessionDiscordEmbed({
    channelId,
    previousChannelId: updatedSession.discordChannelId,
    previousMessageId: updatedSession.discordMessageId,
    session: {
      title,
      sessionKindLabel: kindLabel,
      startDate: new Date(updatedSession.date),
      endDate: resolveSessionEndDate(updatedSession),
      sessionTag: updatedSession.sessionTag?.name ?? null,
      hostSlot1: hostUsername
        ? {
            username: hostUsername,
            robloxId: hostRobloxId,
          }
        : null,
      coHostSlot1: coHostAssignment
        ? {
            username:
              coHostAssignment.user?.username ||
              coHostAssignment.user?.displayName ||
              String(coHostAssignment.userid),
            robloxId: coHostAssignment.userid.toString(),
          }
        : null,
    },
  });

  await prisma.session.update({
    where: { id: updatedSession.id },
    data: {
      discordChannelId: channelId,
      discordMessageId: newMessageId,
    },
  });

  if (newMessageId) {
    console.log(
      `[SessionEmbedSync] SENT embed messageId=${newMessageId} for session=${sessionId}`
    );
  } else {
    console.log(
      `[SessionEmbedSync] REMOVED embed (no host) for session=${sessionId}`
    );
  }
}

type Data = {
  success: boolean;
  error?: string;
};

async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (!checkRoleAssignmentRateLimit(req, res)) return;
  
  if (req.method !== "POST") {
    return res
      .status(405)
      .json({ success: false, error: "Method not allowed" });
  }

  const { sid } = req.query;
  const { userId, roleId, slot, action } = req.body;
  const currentUserId = (req as any).session?.userid;

  if (!sid || !roleId || slot === undefined || !action) {
    return res
      .status(400)
      .json({ success: false, error: "Missing required parameters" });
  }

  if (action !== "claim" && action !== "unclaim") {
    return res
      .status(400)
      .json({
        success: false,
        error: 'Invalid action. Must be "claim" or "unclaim"',
      });
  }

  try {
    const session = await prisma.session.findUnique({
      where: { id: sid as string },
      include: {
        users: true,
        sessionType: true,
      },
    });

    if (!session) {
      return res
        .status(404)
        .json({ success: false, error: "Session not found" });
    }
    const currentUser = await prisma.user.findFirst({
      where: { userid: BigInt(currentUserId) },
      include: {
        roles: {
          where: {
            workspaceGroupId: parseInt(req.query.id as string),
          },
        },
        workspaceMemberships: {
          where: {
            workspaceGroupId: parseInt(req.query.id as string),
          },
        },
      },
    });

    if (!currentUser || !currentUser.roles[0]) {
      return res.status(403).json({ 
        success: false, 
        error: "You do not have permission to perform this action" 
      });
    }

    const membership = currentUser.workspaceMemberships[0];
    const isAdmin = membership?.isAdmin || false;
    const userPermissions = currentUser.roles[0].permissions;
    const sessionCategory = session.type?.toLowerCase() || 'other';
    const validTypes = ['shift', 'training', 'event', 'other'];
    const type = validTypes.includes(sessionCategory) ? sessionCategory : 'other';
    const hasAssignPermission = isAdmin || userPermissions.includes(`sessions_${type}_assign`) || userPermissions.includes("admin"); 
    const hasClaimPermission = isAdmin || userPermissions.includes(`sessions_${type}_claim`) || userPermissions.includes("admin")
    const isAssigningToSelf = userId && userId.toString() === currentUserId.toString();
    const sessionSlots = (session.sessionType as any)?.slots || [];
    const matchingSlot = sessionSlots.find((s: any) => s.id === roleId);
    const slotName = matchingSlot?.name?.toLowerCase() || '';
    const isHostRole = !!(matchingSlot?.hostRole);

    if (action === "unclaim") {
      const existingAssignment = await prisma.sessionUser.findFirst({
        where: {
          sessionid: sid as string,
          roleID: roleId,
          slot: slot,
        },
      });

      const isRemovingSelf = !!(existingAssignment && existingAssignment.userid.toString() === currentUserId.toString());
      let canUnclaim = false;
      
      if (isRemovingSelf) {
        canUnclaim = hasClaimPermission || hasAssignPermission;
      } else {
        canUnclaim = hasAssignPermission;
      }
      
      if (!canUnclaim) {
        return res.status(403).json({ 
          success: false, 
          error: "You do not have permission to remove this role" 
        });
      }
    } else if (action === "claim") {
      let canClaim = false;
      
      if (isAssigningToSelf) {
        canClaim = hasClaimPermission || hasAssignPermission;
      } else {
        canClaim = hasAssignPermission;
      }
      
      if (!canClaim) {
        return res.status(403).json({ 
          success: false, 
          error: "You do not have permission to assign this role" 
        });
      }
    }

    console.log(
      `Role ${action} attempt: session=${sid}, roleId=${roleId}, slot=${slot}, userId=${userId}`
    );

    if (action === "claim") {
      if (!userId) {
        return res
          .status(400)
          .json({
            success: false,
            error: "userId is required for claim action",
          });
      }

      const targetUser = await prisma.user.findFirst({
        where: { userid: BigInt(userId) },
        include: {
          roles: {
            where: {
              workspaceGroupId: parseInt(req.query.id as string),
            },
          },
        },
      });

      if (!targetUser) {
        return res
          .status(404)
          .json({ success: false, error: "User not found" });
      }

      const slotGroupRoles: number[] = Array.isArray((matchingSlot as any)?.groupRoles)
        ? (matchingSlot as any).groupRoles
        : [];
      if (slotGroupRoles.length > 0 && !isAdmin && !hasAssignPermission && isAssigningToSelf) {
        const workspaceGroupId = parseInt(req.query.id as string);
        const targetRank = await prisma.rank.findFirst({
          where: {
            userId: BigInt(userId),
            workspaceGroupId,
          },
        });
        const targetRankId = targetRank ? Number(targetRank.rankId) : null;
        const rankMatches = targetRankId !== null && slotGroupRoles.includes(targetRankId);

        let roleMatches = false;
        if (!rankMatches) {
          const eligibleWorkspaceRoles = await prisma.role.findMany({
            where: {
              workspaceGroupId,
              groupRoles: { hasSome: slotGroupRoles },
              members: { some: { userid: BigInt(userId) } },
            },
            select: { id: true },
          });
          roleMatches = eligibleWorkspaceRoles.length > 0;
        }

        if (!rankMatches && !roleMatches) {
          return res.status(403).json({
            success: false,
            error: "This user does not meet the requirements.",
          });
        }
      }

      const existingClaim = await prisma.sessionUser.findFirst({
        where: {
          sessionid: sid as string,
          roleID: roleId,
          slot: slot,
        },
      });

      if (existingClaim) {
        if (existingClaim.userid.toString() !== userId) {
          return res
            .status(400)
            .json({
              success: false,
              error: "This slot is already claimed by another user",
            });
        }
        return res.status(200).json({ success: true });
      }

      const result = await prisma.sessionUser.create({
        data: {
          userid: BigInt(userId),
          sessionid: sid as string,
          roleID: roleId,
          slot: slot,
        },
      });
    } else {
      const result = await prisma.sessionUser.deleteMany({
        where: {
          sessionid: sid as string,
          roleID: roleId,
          slot: slot,
        },
      });
    }

    try {
      await syncSessionDiscordEmbed(sid as string);
    } catch (discordError) {
      console.error("[SessionEmbedSync] ERROR syncing Discord embed:", discordError);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    console.error("Error managing role claim:", error);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
}

export default withPermissionCheck(handler);
