import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "@/utils/database";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = req.headers["x-api-key"];
  if (!apiKey || apiKey !== process.env.ROBLOX_APP_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { formId, userId, username, answers } = req.body;

  if (!formId || !userId || !answers) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  try {
    const submission = await prisma.applicationSubmission.create({
      data: {
        formId: String(formId),
        userId: BigInt(userId),
        username: String(username ?? ""),
        answers,
        status: "pending_review",
      },
    });

    return res.status(200).json({
      success: true,
      id: submission.id.toString(),
    });
  } catch (err) {
    console.error("Error saving Roblox submission:", err);
    return res.status(500).json({ error: "Database error" });
  }
}
