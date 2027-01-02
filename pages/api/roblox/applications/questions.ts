import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "@/utils/database";

function parseConfig(config: unknown): Record<string, unknown> {
  if (!config) return {};
  if (typeof config === "string") {
    try {
      const parsed = JSON.parse(config);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  if (typeof config === "object") {
    return config as Record<string, unknown>;
  }
  return {};
}

function extractOptions(type: string, config: unknown): string[] {
  if (type === "yes_no") {
    return ["Yes", "No"];
  }

  const cfg = parseConfig(config);
  const raw =
    cfg.options ??
    cfg.choices ??
    cfg.items ??
    cfg.answers ??
    cfg.values ??
    [];

  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = raw.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }

  return list
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const o = item as Record<string, unknown>;
        return String(o.label ?? o.text ?? o.value ?? o.title ?? o.option ?? "").trim();
      }
      return "";
    })
    .filter((s) => s.length > 0);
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
    const rows = await prisma.applicationQuestion.findMany({
      where: { formId },
      orderBy: { order: "asc" },
      select: {
        id: true,
        title: true,
        type: true,
        config: true,
        order: true,
      },
    });

    const questions = rows.map((row) => ({
      id: row.id,
      question: row.title,
      type: row.type,
      order: row.order,
      options: extractOptions(row.type, row.config),
    }));

    return res.status(200).json({
      success: true,
      formId,
      questions,
    });
  } catch (err) {
    console.error("Error fetching Roblox questions:", err);
    return res.status(500).json({ error: "Database error" });
  }
}
