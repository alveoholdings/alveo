import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "@/utils/database";
import { withPermissionCheck } from "@/utils/permissionsManager";

export default withPermissionCheck(async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "DELETE" && req.method !== "POST") {
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }

  const workspaceId = Number(req.query.id);
  if (!workspaceId || Number.isNaN(workspaceId)) {
    return res.status(400).json({ success: false, error: "Invalid workspace ID" });
  }

  try {
    // Usuwa wszystkie sesje (w tym cykliczne/ze wszystkich dni) z tego workspace'u
    // Jeśli masz osobne tabele np. SessionLog / SessionParticipant, Prisma usunie je kaskadowo
    // lub możesz dodać je tutaj przed prisma.session.deleteMany(...)
    const deleted = await prisma.session.deleteMany({
      where: {
        sessionType: {
          workspaceGroupId: workspaceId,
        },
      },
    });

    return res.status(200).json({
      success: true,
      deletedCount: deleted.count,
    });
  } catch (error) {
    console.error("Failed to delete all sessions:", error);
    return res
      .status(500)
      .json({ success: false, error: "Failed to delete sessions" });
  }
}, "manage_sessions");
