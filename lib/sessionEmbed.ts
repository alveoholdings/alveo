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

export async function deleteDiscordMsg(
  channelId?: string | null,
  messageId?: string | null
) {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token || !channelId || !messageId) return;

  const res = await fetch(
    `${DISCORD_API}/channels/${channelId}/messages/${messageId}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bot ${token}` },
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
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error("Missing DISCORD_BOT_TOKEN");

  const hostText = session.hostSlot1?.username
    ? `**${session.hostSlot1.username}**`
    : "Unclaimed";

  const coHostText = session.coHostSlot1?.username
    ? `**${session.coHostSlot1.username}**`
    : "Unclaimed";

  const fields = [
    { name: "Host — Slot 1", value: hostText, inline: true },
    { name: "Co-Host — Slot 1", value: coHostText, inline: true },
  ];

  if (session.sessionTag) {
    fields.push({ name: "Session Tag", value: session.sessionTag, inline: false });
  }

  if (session.badges?.length) {
    fields.push({
      name: "Status",
      value: session.badges.join(" • "),
      inline: false,
    });
  }

  const res = await fetch(`${DISCORD_API}/channels/${channelId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bot ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      embeds: [
        {
          title: session.title,
          description: `🕒 ${session.dateLabel}`,
          color: 0x2563eb,
          fields,
        },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord POST failed (${res.status}): ${text}`);
  }

  const data = await res.json();
  return String(data.id);
}

export async function refreshSessionDiscordEmbed(params: {
  channelId: string;
  previousChannelId?: string | null;
  previousMessageId?: string | null;
  session: SessionEmbedData;
}): Promise<string> {
  await deleteDiscordMsg(
    params.previousChannelId || params.channelId,
    params.previousMessageId
  );
  return sendSessionEmbed(params.channelId, params.session);
}
