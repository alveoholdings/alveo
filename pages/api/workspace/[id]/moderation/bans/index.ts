import { NextApiRequest, NextApiResponse } from "next";
import axios from "axios";
import { withPermissionCheck } from "@/utils/permissionsManager";
import prisma from "@/utils/database";
import { isProtectedUser } from "@/utils/protectedUsers";

const DEFAULT_PRIVATE_REASON = "Ban added via Alveo Staff Management Portal";

async function applyRobloxBan(params: {
  universeId: string;
  userId: string;
  reason: string;
  privateReason: string;
  isPermanent: boolean;
  expiresAt: Date | null;
  applyToAlts: boolean;
}) {
  const apiKey = process.env.ROBLOX_OPEN_CLOUD_KEY;
  if (!apiKey) {
    throw new Error("Missing ROBLOX_OPEN_CLOUD_KEY environment variable");
  }

  let duration: string | undefined;
  if (!params.isPermanent && params.expiresAt) {
    const diffSeconds = Math.max(
      60,
      Math.floor((params.expiresAt.getTime() - Date.now()) / 1000),
    );
    duration = `${diffSeconds}s`;
  }

  const url = `https://apis.roblox.com/cloud/v2/universes/${params.universeId}/user-restrictions/${params.userId}?updateMask=gameJoinRestriction`;

  const payload = {
    gameJoinRestriction: {
      active: true,
      displayReason: params.reason.slice(0, 400),
      privateReason: params.privateReason.slice(0, 1000),
      excludeAltAccounts: !params.applyToAlts,
      ...(duration ? { duration } : {}),
    },
  };

  const response = await axios.patch(url, payload, {
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
    },
  });

  return response.data;
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id: workspaceId } = req.query;

  if (!workspaceId || typeof workspaceId !== "string") {
    return res.status(400).json({
      success: false,
      error: "Invalid workspace ID",
    });
  }

  let groupId: bigint;
  try {
    groupId = BigInt(workspaceId);
  } catch {
    return res.status(400).json({
      success: false,
      error: "Invalid workspace ID format",
    });
  }

  if (req.method === "GET") {
    try {
      const bans = await prisma.playerBan.findMany({
        where: {
          workspaceGroupId: groupId,
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      return res.status(200).json({
        success: true,
        data: bans,
      });
    } catch (error) {
      console.error("Error fetching player bans:", error);
      return res.status(500).json({
        success: false,
        error: "Failed to fetch player bans",
      });
    }
  }

  if (req.method === "POST") {
    try {
      const moderatorId = req.session?.userid;
      if (!moderatorId) {
        return res.status(401).json({
          success: false,
          error: "Unauthorized",
        });
      }

      const {
        userId,
        targetUserId,
        username,
        targetUsername,
        reason,
        duration,
        banDuration,
        expiresAt,
        isPermanent,
        caseId,
        applyToAlts,
        privateReason,
        universeId: bodyUniverseId,
      } = req.body;

      const rawTargetId = userId ?? targetUserId;
      const finalUsername = username ?? targetUsername ?? null;
      const finalReason = reason || "Banned by moderator";
      const finalPrivateReason =
        typeof privateReason === "string" && privateReason.trim().length > 0
          ? privateReason.trim()
          : DEFAULT_PRIVATE_REASON;
      const shouldApplyToAlts =
        typeof applyToAlts === "boolean" ? applyToAlts : true;

      if (!rawTargetId) {
        return res.status(400).json({
          success: false,
          error: "userId is required",
        });
      }

      let parsedUserId: bigint;
      try {
        parsedUserId = BigInt(rawTargetId);
      } catch {
        return res.status(400).json({
          success: false,
          error: "Invalid userId",
        });
      }

      if (isProtectedUser(parsedUserId)) {
        return res.status(403).json({
          success: false,
          error: "This user is protected and cannot be banned.",
        });
      }

      const parsedBannedById = BigInt(moderatorId);
      const now = new Date();
      let finalExpiresAt: Date | null = null;

      if (!isPermanent) {
        if (expiresAt) {
          const parsedDate = new Date(expiresAt);
          if (!isNaN(parsedDate.getTime())) {
            finalExpiresAt = parsedDate;
          }
        } else if (duration || banDuration) {
          const minutes = Number(duration ?? banDuration);
          if (!isNaN(minutes) && minutes > 0) {
            finalExpiresAt = new Date(now.getTime() + minutes * 60 * 1000);
          }
        }
      }

      const effectiveIsPermanent = Boolean(isPermanent || !finalExpiresAt);
      const universeId = String(
        bodyUniverseId ?? process.env.ROBLOX_UNIVERSE_ID ?? "",
      ).trim();

      let robloxSyncStatus: "applied" | "skipped" | "failed" = "skipped";
      let robloxError: string | null = null;

      if (universeId && process.env.ROBLOX_OPEN_CLOUD_KEY) {
        try {
          await applyRobloxBan({
            universeId,
            userId: parsedUserId.toString(),
            reason: finalReason,
            privateReason: finalPrivateReason,
            isPermanent: effectiveIsPermanent,
            expiresAt: finalExpiresAt,
            applyToAlts: shouldApplyToAlts,
          });
          robloxSyncStatus = "applied";
        } catch (robloxErr: any) {
          robloxSyncStatus = "failed";
          robloxError =
            robloxErr?.response?.data?.message ||
            robloxErr?.message ||
            "Roblox Open Cloud ban failed";
          console.error("Error applying ban on Roblox:", robloxError);
          return res.status(502).json({
            success: false,
            error: `Failed to apply ban on Roblox: ${robloxError}`,
          });
        }
      }

      await prisma.user.upsert({
        where: { userid: parsedUserId },
        update: finalUsername ? { username: String(finalUsername) } : {},
        create: {
          userid: parsedUserId,
          username: finalUsername ? String(finalUsername) : null,
        },
      });

      const existingActiveBan = await prisma.playerBan.findFirst({
        where: {
          workspaceGroupId: groupId,
          userId: parsedUserId,
          active: true,
        },
      });

      const banRecord = existingActiveBan
        ? await prisma.playerBan.update({
            where: { id: existingActiveBan.id },
            data: {
              reason: finalReason,
              expiresAt: finalExpiresAt,
              bannedById: parsedBannedById,
              active: true,
            },
          })
        : await prisma.playerBan.create({
            data: {
              workspaceGroupId: groupId,
              userId: parsedUserId,
              bannedById: parsedBannedById,
              reason: finalReason,
              expiresAt: finalExpiresAt,
              active: true,
            },
          });

      if (caseId) {
        await prisma.moderationCase.updateMany({
          where: {
            id: String(caseId),
            workspaceGroupId: groupId,
          },
          data: {
            status: "resolved",
            resolvedAt: now,
            resolvedBy: parsedBannedById,
            expiresAt: finalExpiresAt,
            isPermanent: effectiveIsPermanent,
          },
        });
      }

      await prisma.moderationLog.create({
        data: {
          workspaceGroupId: groupId,
          actionBy: parsedBannedById,
          action: "ban_executed",
          targetUser: parsedUserId,
          targetUsername: finalUsername,
          caseId: caseId ? String(caseId) : null,
          details: {
            reason: finalReason,
            privateReason: finalPrivateReason,
            applyToAlts: shouldApplyToAlts,
            robloxSyncStatus,
            universeId: universeId || null,
            expiresAt: finalExpiresAt ? finalExpiresAt.toISOString() : null,
            isPermanent: effectiveIsPermanent,
          },
        },
      });

      return res.status(200).json({
        success: true,
        data: {
          message:
            robloxSyncStatus === "applied"
              ? "Ban executed and synced to Roblox"
              : "Ban executed successfully",
          ban: banRecord,
          robloxSyncStatus,
        },
      });
    } catch (error) {
      console.error("Error executing ban:", error);
      return res.status(500).json({
        success: false,
        error: "Failed to execute ban",
      });
    }
  }

  return res.status(405).json({
    success: false,
    error: "Method not allowed",
  });
}

export default async function (req: NextApiRequest, res: NextApiResponse) {
  if (req.method === "GET") {
    return withPermissionCheck(handler, ["view_moderation"])(req, res);
  }
  if (req.method === "POST") {
    return withPermissionCheck(handler, ["execute_punishments"])(req, res);
  }
  return handler(req, res);
}
