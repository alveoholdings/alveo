import type { NextApiRequest, NextApiResponse } from 'next';
import prisma, { Session } from '@/utils/database';
import { withPermissionCheck } from '@/utils/permissionsManager';

type Data = {
	success: boolean;
	error?: string;
	sessions?: (Session & { isLive?: boolean })[];
	nextSession?: (Session & { isLive?: boolean }) | null;
};

export default withPermissionCheck(handler);

function hasAnyClaim(session: any): boolean {
	if (session?.owner) return true;
	const activeUsers = Array.isArray(session?.users)
		? session.users.filter((u: any) => u && u.archived !== true && u.user)
		: [];
	return activeUsers.length > 0;
}

export async function handler(
	req: NextApiRequest,
	res: NextApiResponse<Data>
) {
	if (req.method !== 'GET') {
		return res.status(405).json({ success: false, error: 'Method not allowed' });
	}

	const workspaceGroupId = parseInt(req.query.id as string, 10);
	if (Number.isNaN(workspaceGroupId)) {
		return res.status(400).json({ success: false, error: 'Invalid workspace ID' });
	}

	const { startDate, endDate } = req.query;
	const now = new Date();

	let todayStart: Date;
	let todayEnd: Date;

	if (startDate && endDate) {
		todayStart = new Date(startDate as string);
		todayEnd = new Date(endDate as string);
	} else {
		todayStart = new Date(now);
		todayStart.setHours(0, 0, 0, 0);
		todayEnd = new Date(now);
		todayEnd.setHours(23, 59, 59, 999);
	}

	const allTodaySessions = await prisma.session.findMany({
		where: {
			sessionType: {
				workspaceGroupId,
			},
			date: {
				gte: todayStart,
				lte: todayEnd,
			},
		},
		include: {
			owner: {
				select: {
					username: true,
					picture: true,
					userid: true,
				},
			},
			users: {
				where: {
					archived: { not: true },
				},
				include: {
					user: {
						select: {
							username: true,
							picture: true,
							userid: true,
						},
					},
				},
			},
			sessionType: {
				select: {
					name: true,
					statues: true,
				},
			},
		},
		orderBy: {
			date: 'asc',
		},
	});

	// Tylko sesje claimed i tylko w trakcie trwania (lub jeszcze nie zakończone)
	const claimedTodaySessions = allTodaySessions.filter((session) => {
		if (!hasAnyClaim(session)) return false;
		const startTime = new Date(session.date);
		const durationMinutes = session.duration || 30;
		const endTime = new Date(startTime.getTime() + durationMinutes * 60_000);
		return now <= endTime;
	});

	// Trwające w tej chwili (w tym również dopiero co rozpoczęte)
	const activeSessions = claimedTodaySessions
		.filter((session) => {
			const startTime = new Date(session.date);
			const durationMinutes = session.duration || 30;
			const endTime = new Date(startTime.getTime() + durationMinutes * 60_000);
			return now >= startTime && now <= endTime;
		})
		.map((session) => ({
			...session,
			isLive: true,
		}));

	// Najbliższa sesja z dzisiaj (trwająca albo nadchodząca, nigdy zakończona)
	let nextSession: (any & { isLive?: boolean }) | null = null;
	if (activeSessions.length === 0) {
		const candidate = claimedTodaySessions.find((session) => {
			const startTime = new Date(session.date);
			const durationMinutes = session.duration || 30;
			const endTime = new Date(startTime.getTime() + durationMinutes * 60_000);
			return now <= endTime;
		});

		if (candidate) {
			const startTime = new Date(candidate.date);
			const durationMinutes = candidate.duration || 30;
			const endTime = new Date(startTime.getTime() + durationMinutes * 60_000);
			const isCurrentlyRunning = now >= startTime && now <= endTime;
			nextSession = {
				...candidate,
				isLive: isCurrentlyRunning,
			};
		}
	}

	const serializedSessions = JSON.parse(
		JSON.stringify(activeSessions, (_key, value) =>
			typeof value === 'bigint' ? value.toString() : value
		)
	);

	const serializedNextSession = nextSession
		? JSON.parse(
				JSON.stringify(nextSession, (_key, value) =>
					typeof value === 'bigint' ? value.toString() : value
				)
		  )
		: null;

	return res.status(200).json({
		success: true,
		sessions: serializedSessions,
		nextSession: serializedNextSession,
	});
}
