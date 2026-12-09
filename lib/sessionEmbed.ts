import prisma from "@/utils/database";

const DISCORD_API = "https://discord.com/api/v10";
const CALENDAR_EMOJI = "<:calendar:1566064197102604328>";
const EMBED_COLOR = 0x000e6d;
const JOIN_GAME_URL =
  "https://www.roblox.com/games/108551519927045/Livo-Trainingszentrum";
const AUTO_DELETE_DELAY_MS = 60 * 60 * 1000; // 1 godzina po starcie sesji
const MAX_TIMEOUT_MS = 2_147_483_647; // limit setTimeout w Node.js (~24.8 dni)

export interface SessionSlot {
  username?: string | null;
  robloxId?: string | number | null;
}

export interface SessionEmbedData {
  sessionId?: string;
  title: string;
  sessionKindLabel?: string;
  startDate: Date;
  endDate?: Date | null;
  badges?: string[];
  sessionTag?: string | null;
  hostSlot1?: SessionSlot | null;
  coHostSlot1?: SessionSlot | null;
  mentionRoleId?: string | null;
  joinGameUrl?: string;
}

const activeDeleteTimers = new Map<string, NodeJS.Timeout>();
let sweeperStarted = false;

function getBotToken(): string {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!token) {
    throw new Error("Missing DISCORD_BOT_TOKEN environment variable");
  }
  return token;
}

function formatSentTimestamp(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Warsaw",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value || "";

  return `${get("day")} ${get("month")} ${get("year")} ${get("hour")}:${get("minute")}`;
}

function toDiscordUnix(date: Date): number {
  return Math.floor(date.getTime() / 1000);
}

export function cancelScheduledDiscordAutoDelete(messageId?: string | null): void {
  if (!messageId) return;
  const existing = activeDeleteTimers.get(messageId);
  if (existing) {
    clearTimeout(existing);
    activeDeleteTimers.delete(messageId);
  }
}

export async function deleteDiscordMsg(
  channelId?: string | null,
  messageId?: string | null
): Promise<void> {
  if (!channelId || !messageId) return;

  cancelScheduledDiscordAutoDelete(messageId);

  const token = getBotToken();
  const res = await fetch(
    `${DISCORD_API}/channels/${channelId}/messages/${messageId}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bot ${token}`,
      },
    }
  );

  if (!res.ok && res.status !== 404) {
    const text = await res.text();
    throw new Error(`Discord DELETE failed (${res.status}): ${text}`);
  }
}

export async function cleanupExpiredSessionEmbeds(): Promise<number> {
  const cutoffDate = new Date(Date.now() - AUTO_DELETE_DELAY_MS);

  const expiredSessions = await prisma.session.findMany({
    where: {
      discordMessageId: { not: null },
      date: { lte: cutoffDate },
    },
    select: {
      id: true,
      discordChannelId: true,
      discordMessageId: true,
    },
  });

  if (!expiredSessions.length) return 0;

  let removedCount = 0;
  for (const s of expiredSessions) {
    if (!s.discordMessageId) continue;

    try {
      await deleteDiscordMsg(s.discordChannelId, s.discordMessageId);
      await prisma.session.update({
        where: { id: s.id },
        data: { discordMessageId: null },
      });
      removedCount++;
      console.log(
        `[DiscordEmbed] Auto-deleted expired embed ${s.discordMessageId} for session=${s.id}`
      );
    } catch (err) {
      console.error(
        `[DiscordEmbed] Failed auto-delete for session=${s.id}, message=${s.discordMessageId}:`,
        err
      );
    }
  }

  return removedCount;
}

export function ensureDiscordEmbedSweeper(): void {
  if (sweeperStarted) return;
  sweeperStarted = true;

  // Odpal raz po starcie procesu (np. po restarcie na Renderze), a potem co 60s
  setTimeout(() => {
    cleanupExpiredSessionEmbeds().catch((err) =>
      console.error("[DiscordEmbed] Initial sweeper error:", err)
    );
  }, 5_000).unref?.();

  const interval = setInterval(() => {
    cleanupExpiredSessionEmbeds().catch((err) =>
      console.error("[DiscordEmbed] Periodic sweeper error:", err)
    );
  }, 60_000);

  interval.unref?.();
}

export function scheduleDiscordAutoDelete(params: {
  channelId: string;
  messageId: string;
  startDate: Date;
  sessionId?: string;
}): void {
  ensureDiscordEmbedSweeper();
  cancelScheduledDiscordAutoDelete(params.messageId);

  const deleteAtMs =
    new Date(params.startDate).getTime() + AUTO_DELETE_DELAY_MS;
  const delayMs = deleteAtMs - Date.now();

  if (delayMs > MAX_TIMEOUT_MS) {
    // Ponad 24 dni do sesji — przejmie to cykliczny sweeper z bazy
    return;
  }

  const safeDelay = Math.max(0, delayMs);

  const timer = setTimeout(async () => {
    activeDeleteTimers.delete(params.messageId);
    try {
      await deleteDiscordMsg(params.channelId, params.messageId);

      if (params.sessionId) {
        await prisma.session.updateMany({
          where: {
            id: params.sessionId,
            discordMessageId: params.messageId,
          },
          data: {
            discordMessageId: null,
          },
        });
      }

      console.log(
        `[DiscordEmbed] Auto-deleted embed ${params.messageId} (1h after session start)`
      );
    } catch (err) {
      console.error(
        `[DiscordEmbed] Error in auto-delete timer for message ${params.messageId}:`,
        err
      );
    }
  }, safeDelay);

  timer.unref?.();
  activeDeleteTimers.set(params.messageId, timer);
}

export async function sendSessionEmbed(
  channelId: string,
  session: SessionEmbedData
): Promise<string> {
  const cleanChannelId = channelId?.trim();
  if (!cleanChannelId) {
    throw new Error("Missing Discord channelId for sendSessionEmbed");
  }

  const token = getBotToken();
  const hostName = session.hostSlot1?.username?.trim();
  const coHostName = session.coHostSlot1?.username?.trim();

  const kindLabel = (session.sessionKindLabel || "Training").trim();
  const kindLower = kindLabel.toLowerCase();
  const baseTitle = session.title?.trim() || `${kindLabel} Session`;
  const embedTitle = `${CALENDAR_EMOJI} ${baseTitle}`.slice(0, 256);

  const startDateObj = new Date(session.startDate);
  const startUnix = toDiscordUnix(startDateObj);
  const lines: string[] = [
    `A ${kindLower} session has been planned.`,
    "> More information can be found below",
    "",
  ];

  if (hostName) {
    lines.push(`Host: **${hostName}**`);
  }

  if (coHostName) {
    lines.push(`Co-Host: **${coHostName}**`);
  }

  lines.push(`Starting Time: <t:${startUnix}:F> <t:${startUnix}:R>`);

  if (session.endDate && !Number.isNaN(new Date(session.endDate).getTime())) {
    const endUnix = toDiscordUnix(new Date(session.endDate));
    lines.push(`End Time: <t:${endUnix}:F> <t:${endUnix}:R>`);
  }

  if (session.sessionTag?.trim()) {
    lines.push(`Tag: **${session.sessionTag.trim()}**`);
  }

  if (session.badges?.length) {
    const cleanBadges = session.badges.map((b) => b.trim()).filter(Boolean);
    if (cleanBadges.length > 0) {
      lines.push(`Status: ${cleanBadges.join(" • ")}`);
    }
  }

  const description = lines.join("\n").slice(0, 4096);
  const content = session.mentionRoleId?.trim()
    ? `<@&${session.mentionRoleId.trim()}>`
    : undefined;
  const buttonUrl = (session.joinGameUrl || JOIN_GAME_URL).trim();

  const res = await fetch(
    `${DISCORD_API}/channels/${cleanChannelId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bot ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        content,
        allowed_mentions: content
          ? { roles: [session.mentionRoleId!.trim()] }
          : { parse: [] },
        embeds: [
          {
            title: embedTitle,
            description,
            color: EMBED_COLOR,
            footer: {
              text: formatSentTimestamp(new Date()),
            },
          },
        ],
        components: [
          {
            type: 1,
            components: [
              {
                type: 2,
                style: 5,
                label: "Join Game",
                url: buttonUrl,
              },
            ],
          },
        ],
      }),
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord POST failed (${res.status}): ${text}`);
  }

  const data = await res.json();
  const messageId = String(data.id);

  scheduleDiscordAutoDelete({
    channelId: cleanChannelId,
    messageId,
    startDate: startDateObj,
    sessionId: session.sessionId,
  });

  console.log(
    `[DiscordEmbed] Sent embed ${messageId} to channel ${cleanChannelId} (auto-delete at ${new Date(startDateObj.getTime() + AUTO_DELETE_DELAY_MS).toISOString()})`
  );
  return messageId;
}

export async function refreshSessionDiscordEmbed(params: {
  channelId: string;
  previousChannelId?: string | null;
  previousMessageId?: string | null;
  session: SessionEmbedData;
}): Promise<string | null> {
  const hasHost = Boolean(params.session.hostSlot1?.username?.trim());

  if (!hasHost) {
    if (params.previousMessageId) {
      try {
        await deleteDiscordMsg(
          params.previousChannelId || params.channelId,
          params.previousMessageId
        );
        console.log(
          `[DiscordEmbed] Removed embed ${params.previousMessageId} because session has no host`
        );
      } catch (err) {
        console.warn(
          `[DiscordEmbed] Failed to delete embed ${params.previousMessageId} on unclaim/no-host:`,
          err
        );
      }
    }
    return null;
  }

  if (params.previousMessageId) {
    try {
      await deleteDiscordMsg(
        params.previousChannelId || params.channelId,
        params.previousMessageId
      );
    } catch (err) {
      console.warn(
        `[DiscordEmbed] Failed to delete previous message ${params.previousMessageId}, continuing to post new embed:`,
        err
      );
    }
  }

  // Jeśli sesja wystartowała ponad godzinę temu, nie publikuj już nowego embeda
  const isAlreadyExpired =
    Date.now() >= new Date(params.session.startDate).getTime() + AUTO_DELETE_DELAY_MS;
  if (isAlreadyExpired) {
    return null;
  }

  return sendSessionEmbed(params.channelId, params.session);
}
