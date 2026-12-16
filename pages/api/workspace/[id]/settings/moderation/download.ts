import type { NextApiRequest, NextApiResponse } from "next";
import { getConfig, setConfig } from "@/utils/configEngine";
import { withPermissionCheck } from "@/utils/permissionsManager";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";

export default withPermissionCheck(handler, "admin");

export async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    return res
      .status(405)
      .json({ success: false, error: "Method not allowed" });
  }

  try {
    const workspaceGroupId = parseInt(req.query.id as string, 10);
    if (Number.isNaN(workspaceGroupId)) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid workspace ID" });
    }

    let moderationConfig = await getConfig("moderation", workspaceGroupId);
    if (!moderationConfig?.key) {
      moderationConfig = {
        ...(moderationConfig || {}),
        key: crypto.randomBytes(16).toString("hex"),
      };
      await setConfig("moderation", moderationConfig, workspaceGroupId);
    }

    const alveoPath = path.join(process.cwd(), "Alveo-moderation.rbxmx");
    const legacyPath = path.join(process.cwd(), "Firefli-moderation.rbxmx");
    const modulePath = fs.existsSync(alveoPath)
      ? alveoPath
      : fs.existsSync(legacyPath)
        ? legacyPath
        : null;

    if (!modulePath) {
      return res.status(404).json({
        success: false,
        error: "Alveo-moderation.rbxmx not found",
      });
    }

    const xmlString = fs.readFileSync(modulePath, "utf8");

    let protocol =
      req.headers["x-forwarded-proto"] ||
      req.headers.referer?.split("://")[0] ||
      "http";

    if (typeof protocol === "string") {
      protocol = protocol.split(",")[0];
    } else if (Array.isArray(protocol)) {
      protocol = protocol[0].split(",")[0];
    }

    const host = req.headers.host;
    const currentUrl = new URL(`${protocol}://${host}`);

    const renderedXml = xmlString
      .replace(/<apikey>/g, moderationConfig.key)
      .replace(/<url>/g, currentUrl.origin);

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="Alveo-moderation.rbxmx"'
    );
    res.setHeader("Content-Type", "application/rbxmx; charset=utf-8");
    return res.status(200).send(renderedXml);
  } catch (error: any) {
    console.error("Error downloading Alveo moderation module:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to generate module download",
    });
  }
}
