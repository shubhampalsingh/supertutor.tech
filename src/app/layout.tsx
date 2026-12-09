import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { Nav } from "@/components/Nav";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

const description =
  "Turn any goal into a study plan built from your own course materials. SuperTutor teaches each topic, checks what stuck, and tells you exactly what to study next, a few minutes a day.";

export const metadata: Metadata = {
  title: { default: "SuperTutor: study a little every day, from your own notes", template: "%s · SuperTutor" },
  description,
  metadataBase: new URL("https://supertutor.tech"),
  openGraph: {
    title: "SuperTutor: study a little every day, from your own notes",
    description,
    url: "https://supertutor.tech",
    siteName: "SuperTutor",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} flex min-h-screen flex-col antialiased`}>
        <Nav />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 sm:px-6">{children}</main>
        <footer className="border-t border-line bg-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span>
              <span className="font-semibold text-ink">SuperTutor</span> · supertutor.tech
            </span>
            <nav className="flex gap-5">
              <Link href="/plan" className="hover:text-ink">Study plans</Link>
              <Link href="/tutor" className="hover:text-ink">Tutor</Link>
              <Link href="/quiz" className="hover:text-ink">Practice</Link>
              <Link href="/dashboard" className="hover:text-ink">Today</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
