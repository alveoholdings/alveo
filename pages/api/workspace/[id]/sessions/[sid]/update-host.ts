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
  const windowMs = 60 * 1000;
  const maxRequests = 20;

  let entry = roleAssignmentLimits[key];
  if (!entry || now >= entry.resetTime) {
    entry = { count: 0, resetTime: now + windowMs };
    roleAssignmentLimits[key] = entry;
  }

  entry.count++;
  if (entry.count > maxRequests) {
    res.status(429).json({
      success: false,
      error: 'Too many role assignment attempts. Please wait a moment before making more changes.'
    });
    return false;
  }
  return true;
}

function formatSessionDateLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "numeric",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  })
    .format(date)
    .replace(",", " at");
}

async function syncSessionDiscordEmbed(sessionId: string) {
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

  if (!updatedSession) return;

  const channelId =
    updatedSession.discordChannelId || process.env.DISCORD_SESSION_CHANNEL_ID;
  if (!channelId) return;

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
        (u) => u.roleID === primaryHostSlotDef.id && u.slot === 1
      )
    : undefined;

  const coHostAssignment = coHostSlotDef
    ? updatedSession.users.find(
        (u) => u.roleID === coHostSlotDef.id && u.slot === 1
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

  const title =
    updatedSession.name ||
    updatedSession.sessionType?.name ||
    "Training Session";

  const newMessageId = await refreshSessionDiscordEmbed({
    channelId,
    previousChannelId: updatedSession.discordChannelId,
    previousMessageId: updatedSession.discordMessageId,
    session: {
      title,
      dateLabel: formatSessionDateLabel(new Date(updatedSession.date)),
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
}

type Data = {
  success: boolean;
  error?: string;
};

export async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (!checkRoleAssignmentRateLimit(req, res)) return;
  
  if (req.method !== "PUT") {
    return res
      .status(405)
      .json({ success: false, error: "Method not allowed" });
  }

  const { sid } = req.query;
  const { ownerId } = req.body;
  const currentUserId = (req as any).session?.userid;

  if (!sid) {
    return res
      .status(400)
      .json({ success: false, error: "Session ID is required" });
  }

  try {
    const session = await prisma.session.findUnique({
      where: { id: sid as string },
      include: {
        sessionType: true,
      },
    });

    if (!session) {
      return res
        .status(404)
        .json({ success: false, error: "Session not found" });
    }

    const sessionCategory = session.type?.toLowerCase() || 'other';
    const validTypes = ['shift', 'training', 'event', 'other'];
    const type = validTypes.includes(sessionCategory) ? sessionCategory : 'other';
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
    const hasAssignPermission = isAdmin || userPermissions.includes(`sessions_${type}_assign`);
    const hasClaimPermission = isAdmin || userPermissions.includes(`sessions_${type}_claim`);
    const isAssigningToSelf = ownerId && ownerId.toString() === currentUserId.toString();
    const isRemoving = !ownerId;
    const currentSession = await prisma.session.findUnique({
      where: { id: sid as string },
      select: { ownerId: true },
    });
    
    const isRemovingSelf = isRemoving && currentSession?.ownerId && currentSession.ownerId.toString() === currentUserId.toString();
    let canUpdateHost = false;
    if (isRemoving) {
      if (isRemovingSelf) {
        canUpdateHost = hasClaimPermission || hasAssignPermission;
      } else {
        canUpdateHost = hasAssignPermission;
      }
    } else {
      if (isAssigningToSelf) {
        canUpdateHost = hasClaimPermission || hasAssignPermission;
      } else {
        canUpdateHost = hasAssignPermission;
      }
    }
    
    if (!canUpdateHost) {
      return res.status(403).json({ 
        success: false, 
        error: "You do not have permission to assign this host role" 
      });
    }

    if (ownerId) {
      const targetUser = await prisma.user.findFirst({
        where: { userid: BigInt(ownerId) },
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

      if (!targetUser) {
        return res
          .status(404)
          .json({ success: false, error: "User not found" });
      }
    }

    await prisma.session.update({
      where: { id: sid as string },
      data: {
        ownerId: ownerId ? BigInt(ownerId) : null,
      },
    });

    try {
      await syncSessionDiscordEmbed(sid as string);
    } catch (discordError) {
      console.error("Error syncing Discord embed after host update:", discordError);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    console.error("Error updating session host:", error);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
}

export default withPermissionCheck(handler);
