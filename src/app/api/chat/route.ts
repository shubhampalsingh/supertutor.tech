import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { TUTOR_SYSTEM, SOLVE_SYSTEM } from "@/lib/anthropic";
import { streamText } from "@/lib/agents/llm";
import { missingKeyResponse } from "@/lib/ai/models";
import { bumpActivity, consumeGuestUsage, consumeUserUsage } from "@/lib/limits";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const bodySchema = z.object({
  chatId: z.string().optional(),
  mode: z.enum(["tutor", "solve"]).default("tutor"),
  subject: z.string().max(60).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(20_000),
        image: z
          .object({
            mediaType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
            data: z.string().max(8_000_000), // ~6MB image as base64
          })
          .optional(),
      })
    )
    .min(1)
    .max(60),
});

export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const { chatId, mode, subject, messages } = parsed.data;
  const role = mode === "solve" ? "solve" : "tutor";
  const missing = missingKeyResponse(role);
  if (missing) return missing;

  const session = await auth();
  const userId = session?.user?.id ?? null;

  // Rate limiting: photo messages count as "solves", plain messages as chat.
  const lastMsg = messages[messages.length - 1];
  const kind = lastMsg.image ? "solves" : "chatMessages";
  const allowed = userId
    ? await consumeUserUsage(userId, kind)
    : await consumeGuestUsage(kind);
  if (!allowed) {
    return Response.json(
      {
        error: userId
          ? "You've reached today's free limit. It resets at midnight UTC."
          : "You have used the guest limit. Sign in with Google to continue.",
        limitReached: true,
      },
      { status: 429 }
    );
  }

  const system =
    (mode === "solve" ? SOLVE_SYSTEM : TUTOR_SYSTEM) +
    (subject ? `\n\nThe student picked the subject: ${subject}.` : "");

  // Persist (logged-in users only): ensure a chat session, save the user turn.
  let persistedChatId: string | null = null;
  if (userId) {
    if (chatId) {
      const existing = await prisma.chatSession.findFirst({
        where: { id: chatId, userId },
      });
      persistedChatId = existing?.id ?? null;
    }
    if (!persistedChatId) {
      const created = await prisma.chatSession.create({
        data: {
          userId,
          mode,
          subject,
          title: (lastMsg.content || "Photo problem").slice(0, 60),
        },
      });
      persistedChatId = created.id;
    }
    await prisma.chatMessage.create({
      data: {
        chatId: persistedChatId,
        role: "user",
        content: lastMsg.content,
        hasImage: Boolean(lastMsg.image),
      },
    });
  }

  return streamText({
    role,
    fallback: false,
    thinking: true,
    maxTokens: 4096,
    effort: mode === "solve" ? "medium" : "low",
    system,
    messages,
    refusalText: "I can't help with that request. Let's return to your studies.",
    headers: persistedChatId ? { "x-chat-id": persistedChatId } : {},
    onDone: async (full) => {
      if (!userId || !persistedChatId) return;
      await prisma.chatMessage
        .create({ data: { chatId: persistedChatId, role: "assistant", content: full } })
        .catch(() => {});
      await prisma.chatSession
        .update({ where: { id: persistedChatId }, data: { updatedAt: new Date() } })
        .catch(() => {});
      await bumpActivity(userId, kind === "solves" ? 15 : 5).catch(() => {});
    },
  });
}
