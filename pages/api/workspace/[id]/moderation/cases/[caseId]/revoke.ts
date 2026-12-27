import { NextApiRequest, NextApiResponse } from "next";
import axios from "axios";
import { withPermissionCheck } from "@/utils/permissionsManager";
import prisma from "@/utils/database";

const BAN_ACTIONS = new Set(["temp_ban", "perm_ban"]);

async function clearRobloxBan(universeId: string, userId: string) {
  const apiKey = process.env.ROBLOX_OPEN_CLOUD_KEY;
  if (!apiKey || !universeId) {
    return "skipped" as const;
  }

  const url = `https://apis.roblox.com/cloud/v2/universes/${universeId}/user-restrictions/${userId}?updateMask=gameJoinRestriction`;

  await axios.patch(
    url,
    {
      gameJoinRestriction: {
        active: false,
      },
    },
    {
      headers: {
        "x-api-key": apiKey,
        "Content-Type": "application/json",
      },
    },
  );

  return "cleared" as const;
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed",
    });
  }

  const { id: workspaceId, caseId } = req.query;
  const groupId = BigInt(workspaceId as string);
  const { reason, universeId: bodyUniverseId } = req.body;

  if (!reason || !String(reason).trim()) {
    return res.status(400).json({
      success: false,
      error: "Revocation reason is required",
    });
  }

  try {
    const existingCase = await prisma.moderationCase.findFirst({
      where: {
        id: caseId as string,
        workspaceGroupId: groupId,
      },
    });

    if (!existingCase) {
      return res.status(404).json({
        success: false,
        error: "Case not found",
      });
    }

    if (existingCase.revokedAt) {
      return res.status(400).json({
        success: false,
        error: "Case action has already been revoked",
      });
    }

    if (!existingCase.action) {
      return res.status(400).json({
        success: false,
        error: "Case has no action to revoke",
      });
    }

    const revokedAt = new Date();
    const trimmedReason = String(reason).trim();

    const updatedCase = await prisma.moderationCase.update({
      where: {
        id: caseId as string,
      },
      data: {
        revokedAt,
        revokedBy: req.session.userid!,
        revokeReason: trimmedReason,
      },
      include: {
        targetUser: {
          select: {
            userid: true,
            username: true,
            picture: true,
          },
        },
        revokedByUser: {
          select: {
            userid: true,
            username: true,
            picture: true,
          },
        },
      },
    });

    let robloxUnbanStatus: "cleared" | "skipped" | "kept_active_other_ban" | "failed" =
      "skipped";
    let robloxError: string | null = null;

    if (BAN_ACTIONS.has(existingCase.action)) {
      await prisma.playerBan.updateMany({
        where: {
          workspaceGroupId: groupId,
          userId: existingCase.targetUserId,
          active: true,
        },
        data: {
          active: false,
        },
      });

      const remainingActiveBans = await prisma.playerBan.count({
        where: {
          workspaceGroupId: groupId,
          userId: existingCase.targetUserId,
          active: true,
        },
      });

      if (remainingActiveBans > 0) {
        robloxUnbanStatus = "kept_active_other_ban";
      } else {
        const universeId = String(
          bodyUniverseId ?? process.env.ROBLOX_UNIVERSE_ID ?? "",
        ).trim();

        if (universeId && process.env.ROBLOX_OPEN_CLOUD_KEY) {
          try {
            robloxUnbanStatus = await clearRobloxBan(
              universeId,
              existingCase.targetUserId.toString(),
            );
          } catch (robloxErr: any) {
            robloxUnbanStatus = "failed";
            robloxError =
              robloxErr?.response?.data?.message ||
              robloxErr?.message ||
              "Roblox Open Cloud unban failed";
            console.error("Error clearing ban on Roblox:", robloxErr?.response?.data || robloxErr);
          }
        }
      }
    }

    await prisma.moderationLog.create({
      data: {
        workspaceGroupId: groupId,
        actionBy: req.session.userid!,
        action: "case_revoked",
        targetUser: existingCase.targetUserId,
        targetUsername: existingCase.targetUsername,
        caseId: caseId as string,
        details: {
          action: existingCase.action,
          reason: trimmedReason,
          robloxUnbanStatus,
          robloxError,
        },
      },
    });

    return res.status(200).json({
      success: true,
      data: updatedCase,
      robloxUnbanStatus,
      ...(robloxError ? { warning: `Revoked in panel, Roblox unban failed: ${robloxError}` } : {}),
    });
  } catch (error) {
    console.error("Error revoking case:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to revoke case action",
    });
  }
}

export default withPermissionCheck(handler, ["revoke_punishments"]);
