import { createHmac } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { DAILY_GOAL_XP, levelFor, nextStreak, type Reward } from "@/lib/habits";

// Daily free-tier limits
export const LIMITS = {
  user: { chatMessages: 30, quizzes: 5, decks: 5, solves: 10, plans: 5, uploads: 20 },
  guest: { chatMessages: 5, quizzes: 1, decks: 1, solves: 2, plans: 0, uploads: 0 },
} as const;

export type UsageKind = "chatMessages" | "quizzes" | "decks" | "solves" | "plans" | "uploads";

export function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Check + increment a logged-in user's daily usage. Returns false if over limit. */
export async function consumeUserUsage(
  userId: string,
  kind: UsageKind
): Promise<boolean> {
  const date = todayUTC();
  const row = await prisma.usageDay.upsert({
    where: { userId_date: { userId, date } },
    create: { userId, date },
    update: {},
  });
  if (row[kind] >= LIMITS.user[kind]) return false;
  await prisma.usageDay.update({
    where: { id: row.id },
    data: { [kind]: { increment: 1 } },
  });
  return true;
}

// ---- Guest usage via signed cookie ----

const COOKIE = "st_guest_usage";

function sign(payload: string): string {
  const secret = process.env.AUTH_SECRET || "dev-secret";
  return createHmac("sha256", secret).update(payload).digest("hex").slice(0, 16);
}

type GuestUsage = { d: string } & Record<UsageKind, number>;

function emptyUsage(): GuestUsage {
  return { d: todayUTC(), chatMessages: 0, quizzes: 0, decks: 0, solves: 0, plans: 0, uploads: 0 };
}

export async function readGuestUsage(): Promise<GuestUsage> {
  const store = await cookies();
  const raw = store.get(COOKIE)?.value;
  if (!raw) return emptyUsage();
  const [payload, sig] = raw.split(".");
  if (!payload || sig !== sign(payload)) return emptyUsage();
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as GuestUsage;
    if (parsed.d !== todayUTC()) return emptyUsage();
    return parsed;
  } catch {
    return emptyUsage();
  }
}

export async function consumeGuestUsage(kind: UsageKind): Promise<boolean> {
  const usage = await readGuestUsage();
  if (usage[kind] >= LIMITS.guest[kind]) return false;
  usage[kind] += 1;
  const payload = Buffer.from(JSON.stringify(usage)).toString("base64url");
  const store = await cookies();
  store.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24,
    path: "/",
  });
  return true;
}

// ---- Streak + XP ----

/**
 * Record study activity: add XP (to the user and to today's total) and move the
 * streak on. Returns what changed so the UI can acknowledge it.
 */
export async function bumpActivity(userId: string, xp: number): Promise<Reward | null> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return null;

  const now = new Date();
  const date = todayUTC();
  const streak = nextStreak(user.streak, user.lastActiveAt, now);

  const [updated, day] = await Promise.all([
    prisma.user.update({
      where: { id: userId },
      data: { xp: { increment: xp }, streak, lastActiveAt: now },
    }),
    prisma.usageDay.upsert({
      where: { userId_date: { userId, date } },
      create: { userId, date, xp },
      update: { xp: { increment: xp } },
    }),
  ]);

  const before = levelFor(updated.xp - xp).level;
  const after = levelFor(updated.xp).level;
  return {
    xp,
    totalXp: updated.xp,
    todayXp: day.xp,
    goalReachedNow: day.xp >= DAILY_GOAL_XP && day.xp - xp < DAILY_GOAL_XP,
    streak,
    level: after,
    levelUp: after > before,
  };
}
