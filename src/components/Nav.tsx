import Link from "next/link";
import Image from "next/image";
import { CalendarCheck, Flame, GraduationCap, LogOut } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { currentStreak } from "@/lib/habits";
import { auth, signIn, signOut } from "@/lib/auth";
import { NavLinks } from "@/components/NavLinks";

export async function Nav() {
  const session = await auth();
  const user = session?.user?.id
    ? await prisma.user
        .findUnique({ where: { id: session.user.id }, select: { streak: true, lastActiveAt: true } })
        .catch(() => null)
    : null;
  const streak = user ? currentStreak(user.streak, user.lastActiveAt) : null;

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 overflow-x-auto whitespace-nowrap px-4 sm:gap-2 sm:px-6">
        <Link href={session?.user ? "/dashboard" : "/"} className="mr-2 flex shrink-0 items-center gap-2 font-semibold tracking-tight sm:mr-4">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand text-white">
            <GraduationCap className="h-4 w-4" aria-hidden />
          </span>
          <span className="hidden sm:inline">SuperTutor</span>
        </Link>
        <nav className="flex items-center gap-0.5">
          <NavLinks />
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2 pl-2">
          {session?.user ? (
            <>
              <Link
                href="/dashboard"
                aria-label={streak ? `Today. ${streak.days} day streak` : "Today"}
                title={streak?.studiedToday ? "You've studied today" : "Study today to keep your streak"}
                className="flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-ink"
              >
                <CalendarCheck className="h-4 w-4 md:hidden" aria-hidden />
                <span className="hidden md:inline">Today</span>
                {streak && (
                  <span className="flex items-center gap-0.5 tabular-nums">
                    <Flame className={`h-3.5 w-3.5 ${streak.studiedToday ? "text-warning" : "text-slate-500"}`} aria-hidden />
                    {streak.days}
                  </span>
                )}
              </Link>
              {session.user.image && (
                <Image
                  src={session.user.image}
                  alt=""
                  width={28}
                  height={28}
                  className="hidden rounded-full border border-line sm:block"
                />
              )}
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/" });
                }}
              >
                <button
                  aria-label="Sign out"
                  className="flex items-center rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-50 hover:text-ink"
                >
                  <LogOut className="h-4 w-4 md:hidden" aria-hidden />
                  <span className="hidden md:inline">Sign out</span>
                </button>
              </form>
            </>
          ) : (
            <form
              action={async () => {
                "use server";
                await signIn("google");
              }}
            >
              <button className="btn-primary px-3.5 py-1.5 text-sm">Sign in</button>
            </form>
          )}
        </div>
      </div>
    </header>
  );
}
