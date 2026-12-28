import { PrismaClient, role, workspace, user, Session, SessionType, schedule, ActivitySession, document, wallPost, inactivityNotice, sessionUser, Quota, Ally, allyVisit, RoleMember } from "@prisma/client";
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

declare global {
    var prisma: PrismaClient | undefined;
    var pgPool: Pool | undefined;
}

const poolMax = Number.parseInt(process.env.DB_POOL_MAX ?? '3', 10);

const pool = globalThis.pgPool ?? new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number.isFinite(poolMax) && poolMax > 0 ? poolMax : 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
});

if (!globalThis.pgPool) globalThis.pgPool = pool;

const adapter = new PrismaPg(pool);
const prisma = globalThis.prisma ?? new PrismaClient({ adapter });

if (!globalThis.prisma) globalThis.prisma = prisma;

export type { role, workspace, user, Session, SessionType, schedule, ActivitySession, document, wallPost, inactivityNotice, sessionUser, Quota, Ally, allyVisit, RoleMember };
export default prisma;
