import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "@/utils/database";
import { withPermissionCheck } from "@/utils/permissionsManager";
import { refreshSessionDiscordEmbed } from "@/lib/sessionEmbed";

type Data = {
  success: boolean;
  error?: string;
  updatedCount?: number;
};

export default withPermissionCheck(handler, [
  "sessions_shift_manage",
  "sessions_training_manage",
  "sessions_event_manage",
  "sessions_other_manage"
]);

function formatSessionDateLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "numeric",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  })
    .format(date)
    .replace(",", " at");
}

async function syncDiscordEmbedForSession(sessionId: string) {
  const updatedSession = await prisma.session.findUnique({
    where: { id: sessionId },
    include: {
      sessionType: true,
      sessionTag: true,
      owner: true,
      users: {
        where: {
          archived: { not: true },
        },
        include: {
          user: true,
        },
      },
    },
  });

  if (!updatedSession || !updatedSession.discordMessageId) return;

  const channelId =
    updatedSession.discordChannelId || process.env.DISCORD_SESSION_CHANNEL_ID;
  if (!channelId) return;

  const slotsConfig: any[] = Array.isArray((updatedSession.sessionType as any)?.slots)
    ? (updatedSession.sessionType as any).slots
    : [];

  const primaryHostSlotDef = slotsConfig.find((s) => s?.hostRole === "primary");
  const coHostSlotDef = slotsConfig.find(
    (s) =>
      s?.id !== primaryHostSlotDef?.id &&
      (s?.hostRole === "secondary" ||
        s?.name?.toLowerCase().includes("co-host") ||
        s?.name?.toLowerCase().includes("cohost"))
  );

  const primaryAssignment = primaryHostSlotDef
    ? updatedSession.users.find(
        (u) => u.roleID === primaryHostSlotDef.id && u.slot === 1
      )
    : undefined;

  const coHostAssignment = coHostSlotDef
    ? updatedSession.users.find(
        (u) => u.roleID === coHostSlotDef.id && u.slot === 1
      )
    : undefined;

  const hostUsername = updatedSession.ownerId
    ? updatedSession.owner?.username ||
      updatedSession.owner?.displayName ||
      String(updatedSession.ownerId)
    : primaryAssignment
      ? primaryAssignment.user?.username ||
        primaryAssignment.user?.displayName ||
        String(primaryAssignment.userid)
      : null;

  const hostRobloxId = updatedSession.ownerId
    ? updatedSession.ownerId.toString()
    : primaryAssignment
      ? primaryAssignment.userid.toString()
      : null;

  const title =
    updatedSession.name ||
    updatedSession.sessionType?.name ||
    "Training Session";

  const newMessageId = await refreshSessionDiscordEmbed({
    channelId,
    previousChannelId: updatedSession.discordChannelId,
    previousMessageId: updatedSession.discordMessageId,
    session: {
      title,
      dateLabel: formatSessionDateLabel(new Date(updatedSession.date)),
      sessionTag: updatedSession.sessionTag?.name ?? null,
      hostSlot1: hostUsername
        ? {
            username: hostUsername,
            robloxId: hostRobloxId,
          }
        : null,
      coHostSlot1: coHostAssignment
        ? {
            username:
              coHostAssignment.user?.username ||
              coHostAssignment.user?.displayName ||
              String(coHostAssignment.userid),
            robloxId: coHostAssignment.userid.toString(),
          }
        : null,
    },
  });

  await prisma.session.update({
    where: { id: updatedSession.id },
    data: {
      discordChannelId: channelId,
      discordMessageId: newMessageId,
    },
  });
}

async function syncDiscordEmbedsForSessions(sessionIds: string[]) {
  if (!sessionIds.length) return;

  const publishedSessions = await prisma.session.findMany({
    where: {
      id: { in: sessionIds },
      discordMessageId: { not: null },
    },
    select: { id: true },
  });

  if (!publishedSessions.length) return;

  await Promise.allSettled(
    publishedSessions.map((s) => syncDiscordEmbedForSession(s.id))
  );
}

export async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }

  const { sid } = req.query;
  const { updateScope, newDate, newTime, newDuration, newName } = req.body;

  if (!updateScope || !["single", "future", "future_type", "all"].includes(updateScope)) {
    return res.status(400).json({ 
      success: false, 
      error: "Invalid or missing updateScope. Must be 'single', 'future', 'future_type', or 'all'" 
    });
  }

  try {
    const originalSession = await prisma.session.findUnique({
      where: { id: sid as string },
      include: {
        schedule: true,
        sessionType: {
          select: {
            workspaceGroupId: true,
          },
        },
      },
    });

    if (!originalSession) {
      return res.status(404).json({ success: false, error: "Session not found" });
    }

    let updatedCount = 0;
    let affectedSessionIds: string[] = [];

    if (updateScope === "single") {
      const updateData: any = {};
      if (newDate) updateData.date = new Date(newDate);
      if (newTime) {
        const [hours, minutes] = newTime.split(":").map(Number);
        const date = updateData.date || new Date(originalSession.date);
        date.setHours(hours, minutes, 0, 0);
        updateData.date = date;
      }
      if (newDuration !== undefined) updateData.duration = newDuration;
      if (newName !== undefined) updateData.name = newName;

      await prisma.session.update({
        where: { id: sid as string },
        data: updateData,
      });
      updatedCount = 1;
      affectedSessionIds = [sid as string];

      await prisma.sessionLog.create({
        data: {
          sessionId: sid as string,
          actorId: BigInt(req.session.userid),
          action: "session_updated",
          metadata: {
            updateScope: "single",
            changes: updateData,
          },
        },
      });
    } else if (updateScope === "future") {
      if (!originalSession.scheduleId) {
        return res.status(400).json({ 
          success: false, 
          error: "This session is not part of a recurring pattern" 
        });
      }

      const originalDate = new Date(originalSession.date);
      const dayOfWeek = originalDate.getDay();
      const sessionsToUpdate = await prisma.session.findMany({
        where: {
          scheduleId: originalSession.scheduleId,
          date: {
            gte: originalDate,
          },
        },
      });

      const filteredSessions = sessionsToUpdate.filter(s => new Date(s.date).getDay() === dayOfWeek);
      affectedSessionIds = filteredSessions.map((s) => s.id);

      if (filteredSessions.length > 0) {
        if (newTime) {
          const [hours, minutes] = newTime.split(":").map(Number);
          
          for (const session of filteredSessions) {
            const sessionDate = new Date(session.date);
            sessionDate.setHours(hours, minutes, 0, 0);
            
            const updateData: any = { date: sessionDate };
            if (newDuration !== undefined) updateData.duration = newDuration;
            if (newName !== undefined) updateData.name = newName;
            
            await prisma.session.update({
              where: { id: session.id },
              data: updateData,
            });
          }
          updatedCount = filteredSessions.length;
        } else {
          const updateData: any = {};
          if (newDuration !== undefined) updateData.duration = newDuration;
          if (newName !== undefined) updateData.name = newName;
          
          const result = await prisma.session.updateMany({
            where: { id: { in: affectedSessionIds } },
            data: updateData,
          });
          updatedCount = result.count;
        }
      }

      await prisma.sessionLog.create({
        data: {
          sessionId: sid as string,
          actorId: BigInt(req.session.userid),
          action: "session_pattern_updated",
          metadata: {
            updateScope: "future",
            patternId: originalSession.scheduleId,
            dayOfWeek: dayOfWeek,
            affectedCount: updatedCount,
            newTime: newTime,
            newDuration: newDuration,
            newName: newName,
          },
        },
      });
    } else if (updateScope === "future_type") {
      const originalDate = new Date(originalSession.date);
      const normalisedType = (originalSession.type || "other").toLowerCase();

      const sessionsToUpdate = await prisma.session.findMany({
        where: {
          date: {
            gte: originalDate,
          },
          sessionType: {
            workspaceGroupId: originalSession.sessionType.workspaceGroupId,
          },
          OR: [
            {
              type: {
                equals: normalisedType,
                mode: "insensitive",
              },
            },
            ...(normalisedType === "other" ? [{ type: null }] : []),
          ],
        },
      });

      affectedSessionIds = sessionsToUpdate.map((s) => s.id);

      if (sessionsToUpdate.length > 0) {
        // For future_type scope, date/time is intentionally immutable.
        const updateData: any = {};
        if (newDuration !== undefined) updateData.duration = newDuration;
        if (newName !== undefined) updateData.name = newName;

        if (Object.keys(updateData).length > 0) {
          const result = await prisma.session.updateMany({
            where: { id: { in: affectedSessionIds } },
            data: updateData,
          });
          updatedCount = result.count;
        }
      }

      await prisma.sessionLog.create({
        data: {
          sessionId: sid as string,
          actorId: BigInt(req.session.userid),
          action: "session_pattern_updated",
          metadata: {
            updateScope: "future_type",
            sessionType: normalisedType,
            affectedCount: updatedCount,
            newTime: newTime,
            newDuration: newDuration,
            newName: newName,
          },
        },
      });
    } else if (updateScope === "all") {
      if (!originalSession.scheduleId) {
        return res.status(400).json({ 
          success: false, 
          error: "This session is not part of a recurring pattern" 
        });
      }

      const allSessions = await prisma.session.findMany({
        where: { scheduleId: originalSession.scheduleId },
      });
      affectedSessionIds = allSessions.map((s) => s.id);

      if (newTime) {
        const [hours, minutes] = newTime.split(":").map(Number);

        for (const session of allSessions) {
          const sessionDate = new Date(session.date);
          sessionDate.setHours(hours, minutes, 0, 0);
          
          const updateData: any = { date: sessionDate };
          if (newDuration !== undefined) updateData.duration = newDuration;
          if (newName !== undefined) updateData.name = newName;
          
          await prisma.session.update({
            where: { id: session.id },
            data: updateData,
          });
        }
        updatedCount = allSessions.length;
      } else {
        const updateData: any = {};
        if (newDuration !== undefined) updateData.duration = newDuration;
        if (newName !== undefined) updateData.name = newName;
        
        const result = await prisma.session.updateMany({
          where: { scheduleId: originalSession.scheduleId },
          data: updateData,
        });
        updatedCount = result.count;
      }

      await prisma.sessionLog.create({
        data: {
          sessionId: sid as string,
          actorId: BigInt(req.session.userid),
          action: "session_pattern_updated",
          metadata: {
            updateScope: "all",
            patternId: originalSession.scheduleId,
            affectedCount: updatedCount,
            newTime: newTime,
            newDuration: newDuration,
            newName: newName,
          },
        },
      });
    }

    try {
      await syncDiscordEmbedsForSessions(affectedSessionIds);
    } catch (discordError) {
      console.error("Error syncing Discord embeds after session update:", discordError);
    }

    res.status(200).json({ 
      success: true, 
      updatedCount 
    });
  } catch (error) {
    console.error("Error updating session pattern:", error);
    res.status(500).json({ 
      success: false, 
      error: "Failed to update session pattern" 
    });
  }
}
