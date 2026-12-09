import { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AgentRefusal, jsonCall } from "@/lib/agents/llm";
import { bumpActivity, consumeGuestUsage, consumeUserUsage } from "@/lib/limits";
import { missingKeyResponse } from "@/lib/ai/models";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const bodySchema = z.object({
  topic: z.string().min(2).max(200),
  count: z.number().int().min(5).max(20).default(10),
  gradeLevel: z.string().max(60).optional(),
});

const deckJsonSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    cards: {
      type: "array",
      items: {
        type: "object",
        properties: {
          front: { type: "string" },
          back: { type: "string" },
        },
        required: ["front", "back"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "cards"],
  additionalProperties: false,
} as const;

export async function POST(req: NextRequest) {
  const missing = missingKeyResponse("flashcards");
  if (missing) return missing;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const { topic, count, gradeLevel } = parsed.data;

  const session = await auth();
  const userId = session?.user?.id ?? null;
  const allowed = userId
    ? await consumeUserUsage(userId, "decks")
    : await consumeGuestUsage("decks");
  if (!allowed) {
    return Response.json(
      {
        error: userId
          ? "You've reached today's flashcard limit. It resets at midnight UTC."
          : "You have used the guest limit. Sign in with Google to continue.",
        limitReached: true,
      },
      { status: 429 }
    );
  }

  let deck: { title: string; cards: { front: string; back: string }[] };
  try {
    deck = await jsonCall<typeof deck>({
      role: "flashcards",
      fallback: false,
      maxTokens: 8000,
      effort: "medium",
      schema: deckJsonSchema,
      system:
        "You create excellent study flashcards. Fronts are short prompts or questions; " +
        "backs are concise answers (1-3 sentences) that are easy to recall. " +
        "Cover the topic's most important ideas. Match the grade level if given. Plain-text math.",
      user: `Create ${count} flashcards on: ${topic}${
        gradeLevel ? ` (student level: ${gradeLevel})` : ""
      }`,
    });
  } catch (e) {
    if (e instanceof AgentRefusal) {
      return Response.json({ error: "That topic isn't something I can make cards for. Please try a different topic." }, { status: 400 });
    }
    console.error("deck generation failed", e);
    return Response.json({ error: "Deck generation failed. Please try again." }, { status: 502 });
  }

  let deckId: string | null = null;
  if (userId) {
    const saved = await prisma.deck.create({
      data: {
        userId,
        title: deck.title,
        topic,
        cards: { create: deck.cards.map((c) => ({ front: c.front, back: c.back })) },
      },
    });
    deckId = saved.id;
    await bumpActivity(userId, 10).catch(() => {});
  }

  return Response.json({ deckId, ...deck });
}
