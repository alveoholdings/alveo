const DISCORD_API = "https://discord.com/api/v10";
const CALENDAR_EMOJI = "<:calendar:1566064197102604328>";
const EMBED_COLOR = 0x000e6d;
const JOIN_GAME_URL =
  "https://www.roblox.com/games/108551519927045/Livo-Trainingszentrum";

export interface SessionSlot {
  username?: string | null;
  robloxId?: string | number | null;
}

export interface SessionEmbedData {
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

export async function deleteDiscordMsg(
  channelId?: string | null,
  messageId?: string | null
): Promise<void> {
  if (!channelId || !messageId) return;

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

  const startUnix = toDiscordUnix(new Date(session.startDate));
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
  console.log(
    `[DiscordEmbed] Sent embed ${messageId} to channel ${cleanChannelId}`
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

  return sendSessionEmbed(params.channelId, params.session);
}
