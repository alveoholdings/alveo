import axios from "axios";
import React, { useState } from "react";
import { useRouter } from "next/router";
import { IconChevronRight, IconSpeakerphone } from "@tabler/icons-react";
import type { Session, user } from "@/utils/database";
import { useSessionColors } from "@/hooks/useSessionColors";

const BG_COLORS = [
  "bg-amber-200",
  "bg-red-300",
  "bg-lime-200",
  "bg-emerald-300",
  "bg-rose-200",
  "bg-green-100",
  "bg-teal-200",
  "bg-yellow-200",
  "bg-red-100",
  "bg-green-300",
  "bg-lime-300",
  "bg-emerald-200",
  "bg-rose-300",
  "bg-amber-300",
  "bg-red-200",
  "bg-green-200",
];

function getRandomBg(userid: string, username?: string) {
  const key = `${userid ?? ""}:${username ?? ""}`;
  let hash = 5381;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) - hash) ^ key.charCodeAt(i);
  }
  const index = (hash >>> 0) % BG_COLORS.length;
  return BG_COLORS[index];
}

type SessionWithClaim = Session & {
  owner?: user | null;
  users?: Array<{
    archived?: boolean;
    role?: string;
    user?: user | null;
  }>;
  claimedUsers?: Array<user | null>;
  isLive?: boolean;
};

function resolveClaimedHost(session: any): user | null {
  if (session?.owner) {
    return session.owner;
  }

  const activeUsers = Array.isArray(session?.users)
    ? session.users.filter((entry: any) => entry && entry.archived !== true && entry.user)
    : [];

  if (activeUsers.length > 0) {
    const hostEntry =
      activeUsers.find((entry: any) =>
        String(entry?.role || "").toLowerCase().includes("host")
      ) || activeUsers[0];
    if (hostEntry?.user) return hostEntry.user;
  }

  if (Array.isArray(session?.claimedUsers)) {
    const firstClaimed = session.claimedUsers.find(Boolean);
    if (firstClaimed) return firstClaimed;
  }

  return null;
}

function isSessionClaimed(session: any): boolean {
  return Boolean(resolveClaimedHost(session));
}

const Sessions: React.FC = () => {
  const [activeSessions, setActiveSessions] = useState<
    Array<SessionWithClaim & { resolvedHost: user }>
  >([]);
  const [nextSession, setNextSession] = useState<
    (SessionWithClaim & { resolvedHost: user }) | null
  >(null);

  const router = useRouter();
  const workspaceId = router.query.id as string | undefined;
  const { getSessionTypeColor, getTextColorForBackground } =
    useSessionColors(workspaceId);

  React.useEffect(() => {
    if (!workspaceId) return;

    let cancelled = false;
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);

    axios
      .get(
        `/api/workspace/${workspaceId}/home/activeSessions?startDate=${encodeURIComponent(
          startOfDay.toISOString()
        )}&endDate=${encodeURIComponent(endOfDay.toISOString())}`
      )
      .then((res) => {
        if (cancelled || res.status !== 200) return;

        const rawSessions = Array.isArray(res.data?.sessions)
          ? res.data.sessions
          : [];

        const claimedSessions = rawSessions
          .filter((session: any) => isSessionClaimed(session))
          .map((session: any) => ({
            ...session,
            resolvedHost: resolveClaimedHost(session)!,
          }));

        setActiveSessions(claimedSessions);

        const rawNext = res.data?.nextSession;
        if (rawNext && isSessionClaimed(rawNext)) {
          setNextSession({
            ...rawNext,
            resolvedHost: resolveClaimedHost(rawNext)!,
          });
        } else {
          setNextSession(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("Error fetching active sessions:", err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const goToSessions = () => {
    if (!workspaceId) return;
    router.push(`/workspace/${workspaceId}/sessions`);
  };

  const getCurrentStatus = (session: any) => {
    const now = new Date();
    const sessionStart = new Date(session.date);
    const sessionDuration = session.duration || 30;
    const sessionEnd = new Date(
      sessionStart.getTime() + sessionDuration * 60 * 1000
    );

    if (now > sessionEnd) return "Concluded";

    const minutesFromStart = (now.getTime() - sessionStart.getTime()) / 1000 / 60;
    const statues = (session as any).sessionType?.statues || [];

    const sortedStatues = [...statues].sort(
      (a: any, b: any) => b.timeAfter - a.timeAfter
    );
    for (const status of sortedStatues) {
      if (minutesFromStart >= status.timeAfter) {
        return status.name;
      }
    }
    return null;
  };

  const renderSessionCard = (
    session: SessionWithClaim & { resolvedHost: user },
    showTimePrefix = false
  ) => {
    const host = session.resolvedHost;
    const avatarSrc =
      host?.picture ||
      (workspaceId && host?.userid
        ? `/api/workspace/${workspaceId}/avatar/${host.userid}`
        : "/default-avatar.jpg");

    const titleText =
      session.name || (session as any).sessionType?.name || "Session";
    const truncatedTitle =
      titleText.length > 14 ? `${titleText.substring(0, 14)}...` : titleText;
    const status = getCurrentStatus(session);

    return (
      <div
        key={session.id}
        className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm hover:shadow-md transition-shadow overflow-hidden border border-zinc-200 dark:border-zinc-700"
      >
        <div className="p-4">
          <div className="flex items-start gap-3">
            <div
              className={`rounded-lg h-10 w-10 flex items-center justify-center ${getRandomBg(
                host?.userid?.toString() ?? undefined,
                host?.username ?? undefined
              )}`}
            >
              <img
                src={avatarSrc}
                alt={`${host?.username || "User"}'s avatar`}
                className="rounded-lg h-10 w-10 object-cover border-2 border-white dark:border-zinc-800"
                onError={(e) => {
                  e.currentTarget.src = "/default-avatar.jpg";
                }}
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <p className="text-base font-medium text-zinc-900 dark:text-white truncate">
                  {truncatedTitle}
                </p>
                {session.isLive && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200 animate-pulse">
                    • LIVE
                  </span>
                )}
                {session.type && (
                  <span
                    className={`${getSessionTypeColor(
                      session.type
                    )} ${getTextColorForBackground(
                      getSessionTypeColor(session.type)
                    )} px-2 py-0.5 rounded text-xs font-medium flex-shrink-0`}
                  >
                    {session.type.charAt(0).toUpperCase() + session.type.slice(1)}
                  </span>
                )}
                {status && status !== "Open" && status !== "Concluded" && (
                  <span className="bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 px-2 py-0.5 rounded text-xs font-medium">
                    {status}
                  </span>
                )}
              </div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {showTimePrefix
                  ? `${new Date(session.date).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })} • `
                  : ""}
                {host?.username ? `Hosted by ${host.username}` : "No Host"}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4 h-full">
      {activeSessions.length === 0 && !nextSession ? (
        <div className="flex flex-col items-center justify-center flex-1 text-center">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
            <IconSpeakerphone className="w-8 h-8 text-primary" />
          </div>
          <p className="text-lg font-medium text-zinc-900 dark:text-white mb-1">
            No sessions
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">
            There are no sessions claimed for today
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {activeSessions.map((session) => renderSessionCard(session, false))}
          {nextSession &&
            activeSessions.length === 0 &&
            renderSessionCard(nextSession, true)}
          <button
            onClick={goToSessions}
            className="inline-flex items-center justify-center gap-2 text-sm text-primary hover:text-primary/80 transition-colors"
          >
            View all sessions
            <IconChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default Sessions;
