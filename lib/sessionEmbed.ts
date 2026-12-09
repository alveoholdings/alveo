const DISCORD_API = "https://discord.com/api/v10";

export interface SessionSlot {
  username?: string | null;
  robloxId?: string | number | null;
}

export interface SessionEmbedData {
  title: string;
  dateLabel: string;
  badges?: string[];
  sessionTag?: string | null;
  hostSlot1?: SessionSlot | null;
  coHostSlot1?: SessionSlot | null;
}

function getBotToken(): string {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!token) {
    throw new Error("Missing DISCORD_BOT_TOKEN environment variable");
  }
  return token;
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

  const hostText = session.hostSlot1?.username?.trim()
    ? `**${session.hostSlot1.username.trim()}**`
    : "Unclaimed";

  const coHostText = session.coHostSlot1?.username?.trim()
    ? `**${session.coHostSlot1.username.trim()}**`
    : "Unclaimed";

  const fields: Array<{ name: string; value: string; inline: boolean }> = [
    { name: "Host — Slot 1", value: hostText, inline: true },
    { name: "Co-Host — Slot 1", value: coHostText, inline: true },
  ];

  if (session.sessionTag?.trim()) {
    fields.push({
      name: "Session Tag",
      value: session.sessionTag.trim(),
      inline: false,
    });
  }

  if (session.badges?.length) {
    const cleanBadges = session.badges.map((b) => b.trim()).filter(Boolean);
    if (cleanBadges.length > 0) {
      fields.push({
        name: "Status",
        value: cleanBadges.join(" • "),
        inline: false,
      });
    }
  }

  const res = await fetch(
    `${DISCORD_API}/channels/${cleanChannelId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bot ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        embeds: [
          {
            title: (session.title || "Training Session").slice(0, 256),
            description: `🕒 ${session.dateLabel}`.slice(0, 4096),
            color: 0x2563eb,
            fields,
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
}): Promise<string> {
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
