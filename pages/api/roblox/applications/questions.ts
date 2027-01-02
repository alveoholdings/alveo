import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "@/utils/database";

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
    // UWAGA: dopasuj nazwę modelu (np. applicationForm) i pola (questions) do swojego schema.prisma
    const form = await prisma.applicationForm.findUnique({
      where: { id: formId },
      select: {
        id: true,
        title: true,
        questions: true,
      },
    });

    if (!form) {
      return res.status(404).json({ error: "Form not found" });
    }

    return res.status(200).json({
      success: true,
      formId: form.id,
      title: form.title,
      questions: form.questions, // tablica pytań z bazy
    });
  } catch (err) {
    console.error("Error fetching Roblox questions:", err);
    return res.status(500).json({ error: "Database error" });
  }
}
