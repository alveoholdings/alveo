import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "@/utils/database";

function normalizeQuestions(raw: unknown) {
  let list: unknown[] = [];

  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  } else if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.items)) list = obj.items;
    else if (Array.isArray(obj.questions)) list = obj.questions;
  }

  return list.map((item, idx) => {
    const q = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;

    const questionText =
      (typeof q.question === "string" && q.question) ||
      (typeof q.text === "string" && q.text) ||
      (typeof q.prompt === "string" && q.prompt) ||
      (typeof q.title === "string" && q.title) ||
      (typeof q.label === "string" && q.label) ||
      "";

    let rawOptions = q.options ?? q.choices ?? q.answers ?? [];
    if (typeof rawOptions === "string") {
      try {
        rawOptions = JSON.parse(rawOptions);
      } catch {
        rawOptions = [];
      }
    }

    const options = Array.isArray(rawOptions)
      ? rawOptions
          .map((opt) => {
            if (typeof opt === "string") return opt;
            if (opt && typeof opt === "object") {
              const o = opt as Record<string, unknown>;
              return String(o.label ?? o.text ?? o.value ?? o.option ?? "");
            }
            return "";
          })
          .filter(Boolean)
      : [];

    return {
      id: String(q.id ?? idx + 1),
      question: questionText,
      options,
    };
  });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = req.headers["x-api-key"];
  if (!apiKey || apiKey !== process.env.ROBLOX_APP_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const formId = req.query.formId as string;
  if (!formId) {
    return res.status(400).json({ error: "Missing formId" });
  }

  try {
    const form = await prisma.applicationForm.findUnique({
      where: { id: formId },
      select: {
        id: true,
        questions: true,
      },
    });

    if (!form) {
      return res.status(404).json({ error: "Form not found" });
    }

    const normalized = normalizeQuestions(form.questions);

    return res.status(200).json({
      success: true,
      formId: form.id,
      questions: normalized,
    });
  } catch (err) {
    console.error("Error fetching Roblox questions:", err);
    return res.status(500).json({ error: "Database error" });
  }
}
