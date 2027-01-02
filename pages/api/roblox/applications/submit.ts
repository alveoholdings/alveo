import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "@/utils/database";

const GROUP_ID = process.env.ROBLOX_GROUP_ID!; // np. 33471808
const TRAINEE_ROLE_ID = Number(process.env.ROBLOX_TRAINEE_ROLE_ID!); // ID rangi Trainee w grupie
const ROBLOX_OPEN_CLOUD_KEY = process.env.ROBLOX_OPEN_CLOUD_KEY!;
const PASS_THRESHOLD = Number(process.env.ROBLOX_PASS_THRESHOLD ?? 0.7); // 70%

function parseConfig(config: unknown): Record<string, any> {
  if (!config) return {};
  if (typeof config === "string") {
    try {
      return JSON.parse(config);
    } catch {
      return {};
    }
  }
  return typeof config === "object" ? (config as Record<string, any>) : {};
}

async function promoteToTrainee(userId: number): Promise<boolean> {
  if (!GROUP_ID || !TRAINEE_ROLE_ID || !ROBLOX_OPEN_CLOUD_KEY) return false;

  const url = `https://apis.roblox.com/cloud/v2/groups/${GROUP_ID}/memberships/${userId}`;
  // Uwaga: w Open Cloud v2 membership ID to zazwyczaj format "{groupId}/{userId}" albo endpoint v1/v2 zależnie od wersji w projekcie.
  // Jeśli używasz v1 w innych endpointach Alveo, trzymaj spójny helper z reszty repo.
  const res = await fetch(
    `https://apis.roblox.com/cloud/v2/groups/${GROUP_ID}/memberships/${GROUP_ID}-${userId}`,
    {
      method: "PATCH",
      headers: {
        "x-api-key": ROBLOX_OPEN_CLOUD_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        role: `groups/${GROUP_ID}/roles/${TRAINEE_ROLE_ID}`,
      }),
    }
  );

  return res.ok;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = req.headers["x-api-key"];
  if (!apiKey || apiKey !== process.env.ROBLOX_APP_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { formId, robloxUserId, robloxUsername, answers } = req.body ?? {};
  if (!formId || !robloxUserId || !answers || typeof answers !== "object") {
    return res.status(400).json({ error: "Invalid payload" });
  }

  try {
    const questions = await prisma.applicationQuestion.findMany({
      where: { formId: String(formId) },
      orderBy: { order: "asc" },
    });

    let score = 0;
    let maxScore = 0;

    const normalizedAnswers = questions.map((q) => {
      const cfg = parseConfig(q.config);
      const pts = typeof q.points === "number" && q.points > 0 ? q.points : 1;
      maxScore += pts;

      const userAnswer = String((answers as Record<string, unknown>)[q.id] ?? "");
      const correctAnswer =
        cfg.correctAnswer ?? cfg.correctOption ?? cfg.answer ?? cfg.correct ?? null;

      const isCorrect =
        correctAnswer !== null &&
        userAnswer.trim().toLowerCase() === String(correctAnswer).trim().toLowerCase();

      if (isCorrect) score += pts;

      return {
        questionId: q.id,
        questionTitle: q.title,
        answer: userAnswer,
        correctAnswer,
        isCorrect,
        pointsAwarded: isCorrect ? pts : 0,
      };
    });

    const ratio = maxScore > 0 ? score / maxScore : 0;
    const passed = ratio >= PASS_THRESHOLD;

    // 1. Zapis do submissions (dopasuj nazwę modelu w Prismie, np. applicationSubmission)
    const submission = await prisma.applicationSubmission.create({
      data: {
        formId: String(formId),
        robloxUserId: String(robloxUserId),
        robloxUsername: String(robloxUsername ?? ""),
        answers: normalizedAnswers as any,
        score,
        maxScore,
        passed,
        status: passed ? "PASSED" : "FAILED",
      } as any,
    });

    // 2. Auto-ranga Trainee tylko przy zaliczeniu
    let rankUpdated = false;
    if (passed) {
      try {
        rankUpdated = await promoteToTrainee(Number(robloxUserId));
      } catch (rankErr) {
        console.error("Rank promotion failed:", rankErr);
      }
    }

    return res.status(200).json({
      success: true,
      submissionId: submission.id,
      passed,
      score,
      maxScore,
      rankUpdated,
    });
  } catch (err) {
    console.error("Submit application error:", err);
    return res.status(500).json({ error: "Database error" });
  }
}
