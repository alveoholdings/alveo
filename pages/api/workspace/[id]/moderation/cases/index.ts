import { NextApiRequest, NextApiResponse } from "next";
import { withPermissionCheck } from "@/utils/permissionsManager";
import prisma from "@/utils/database";

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id: workspaceId } = req.query;
  const groupId = BigInt(workspaceId as string);

  if (req.method === "GET") {
    try {
      const {
        status,
        action,
        targetUserId,
        createdBy,
        page = "1",
        limit = "50",
        sortBy = "createdAt",
        sortOrder = "desc",
        search,
      } = req.query;

      const where: any = {
        workspaceGroupId: groupId,
      };

      if (status === "revoked") {
        where.revokedAt = { not: null };
      } else if (status) {
        where.status = status as string;
        where.revokedAt = null;
      }
      if (action) where.action = action as string;
      if (targetUserId) where.targetUserId = BigInt(targetUserId as string);
      if (createdBy) where.createdBy = BigInt(createdBy as string);
      if (search && typeof search === "string" && search.trim()) {
        where.OR = [
          { targetUsername: { contains: search.trim(), mode: "insensitive" } },
          { reason: { contains: search.trim(), mode: "insensitive" } },
        ];
      }

      const pageNum = parseInt(page as string);
      const limitNum = parseInt(limit as string);
      const skip = (pageNum - 1) * limitNum;
      const orderBy: any = {};
      orderBy[sortBy as string] = sortOrder as string;

      const [cases, total] = await Promise.all([
        prisma.moderationCase.findMany({
          where,
          include: {
            targetUser: {
              select: {
                userid: true,
                username: true,
                picture: true,
              },
            },
            createdByUser: {
              select: {
                userid: true,
                username: true,
                picture: true,
              },
            },
            resolvedByUser: {
              select: {
                userid: true,
                username: true,
                picture: true,
              },
            },
            reportedByUser: {
              select: {
                userid: true,
                username: true,
                picture: true,
              },
            },
            evidence: {
              select: {
                id: true,
                fileName: true,
                fileType: true,
                fileSize: true,
                createdAt: true,
              },
            },
          },
          orderBy,
          skip,
          take: limitNum,
        }),
        prisma.moderationCase.count({ where }),
      ]);

      return res.status(200).json({
        success: true,
        data: {
          cases,
          pagination: {
            total,
            page: pageNum,
            limit: limitNum,
            pages: Math.ceil(total / limitNum),
          },
        },
      });
    } catch (error) {
      console.error("Error fetching moderation cases:", error);
      return res.status(500).json({
        success: false,
        error: "Failed to fetch moderation cases",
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
        targetUserId,
        targetUsername,
        reason,
        description,
        action,
        reportedBy,
        internalNotes,
        publicNote,
        banDuration,
        isPermanent = false,
        expiresAt,
        placeIds,
      } = req.body;

      if (!targetUserId || !reason) {
        return res.status(400).json({
          success: false,
          error: "targetUserId and reason are required",
        });
      }

      const allowedActions = ["warning", "kick", "temp_ban", "perm_ban"];

      if (!action || !allowedActions.includes(action)) {
        return res.status(400).json({
          success: false,
          error: "Invalid action. Must be warning, kick, or ban.",
        });
      }

      if (action === "temp_ban" && !expiresAt) {
        return res.status(400).json({
          success: false,
          error: "expiresAt is required for temporary bans",
        });
      }

      const finalIsPermanent = action === "perm_ban";
      const finalExpiresAt =
        action === "temp_ban" && expiresAt ? new Date(expiresAt) : null;
      const now = new Date();
      const parsedTargetUserId = BigInt(targetUserId);
      const parsedModeratorId = BigInt(moderatorId);

      const parsedPlaceIds: bigint[] = Array.isArray(placeIds)
        ? placeIds
            .map((id: any) => {
              try {
                return BigInt(id);
              } catch {
                return null;
              }
            })
            .filter((id): id is bigint => id !== null)
        : [];

      await prisma.user.upsert({
        where: { userid: parsedTargetUserId },
        update: targetUsername ? { username: String(targetUsername) } : {},
        create: {
          userid: parsedTargetUserId,
          username: targetUsername ? String(targetUsername) : null,
        },
      });

      const moderationCase = await prisma.moderationCase.create({
        data: {
          workspaceGroupId: groupId,
          targetUserId: parsedTargetUserId,
          targetUsername,
          createdBy: parsedModeratorId,
          resolvedBy: parsedModeratorId,
          reason,
          description,
          action,
          status: "resolved",
          resolvedAt: now,
          reportedBy: reportedBy ? BigInt(reportedBy) : null,
          internalNotes,
          publicNote,
          banDuration,
          isPermanent: finalIsPermanent,
          expiresAt: finalExpiresAt,
          placeIds: parsedPlaceIds,
        },
        include: {
          targetUser: {
            select: {
              userid: true,
              username: true,
              picture: true,
            },
          },
          createdByUser: {
            select: {
              userid: true,
              username: true,
              picture: true,
            },
          },
        },
      });

      if (action === "temp_ban" || action === "perm_ban") {
        const existingActiveBan = await prisma.playerBan.findFirst({
          where: {
            workspaceGroupId: groupId,
            userId: parsedTargetUserId,
            active: true,
          },
        });

        if (existingActiveBan) {
          await prisma.playerBan.update({
            where: { id: existingActiveBan.id },
            data: {
              reason,
              expiresAt: finalExpiresAt,
              bannedById: parsedModeratorId,
              active: true,
            },
          });
        } else {
          await prisma.playerBan.create({
            data: {
              workspaceGroupId: groupId,
              userId: parsedTargetUserId,
              bannedById: parsedModeratorId,
              reason,
              expiresAt: finalExpiresAt,
              active: true,
            },
          });
        }
      }

      await prisma.moderationLog.create({
        data: {
          workspaceGroupId: groupId,
          actionBy: parsedModeratorId,
          action: "case_created",
          targetUser: parsedTargetUserId,
          targetUsername,
          caseId: moderationCase.id,
          details: {
            reason,
            action,
            status: "resolved",
          },
        },
      });

      return res.status(201).json({
        success: true,
        data: moderationCase,
      });
    } catch (error) {
      console.error("Error creating moderation case:", error);
      return res.status(500).json({
        success: false,
        error: "Failed to create moderation case",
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
    return withPermissionCheck(handler, ["create_moderation_cases"])(req, res);
  }
  return handler(req, res);
}
