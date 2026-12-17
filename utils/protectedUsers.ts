// utils/protectedUsers.ts

// Wpisz ID użytkowników (jako string lub number), których nie można warn / kick / ban / itp.
export const PROTECTED_USER_IDS = new Set<string>([
  "4017732236",
  "2588611913",

]);

export function isProtectedUser(
  targetUserId: bigint | number | string | null | undefined,
  extraProtectedIds?: (bigint | number | string)[]
): boolean {
  if (targetUserId === null || targetUserId === undefined) return false;

  const targetStr = String(targetUserId).trim();
  if (!targetStr) return false;

  if (PROTECTED_USER_IDS.has(targetStr)) {
    return true;
  }

  if (Array.isArray(extraProtectedIds)) {
    for (const id of extraProtectedIds) {
      if (String(id).trim() === targetStr) {
        return true;
      }
    }
  }

  return false;
}
