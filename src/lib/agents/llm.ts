/**
 * Provider-agnostic LLM calls for the agents.
 *
 * Each call names an agent role; src/lib/ai/models.ts maps the role to a model
 * from env. Claude models go through the Anthropic SDK exactly as before
 * (structured outputs, effort, server-side refusal fallback). OpenAI, Google
 * Gemini and AI Gateway models go through the Vercel AI SDK, with the same
 * JSON schema and the effort level mapped to the SDK's portable `reasoning`.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { generateText, jsonSchema, Output, streamText as aiStreamText, type LanguageModel, type ModelMessage } from "ai";
import { openai } from "@ai-sdk/openai";
import { google } from "@ai-sdk/google";
import { anthropic, FALLBACK_BETA, FALLBACK_MODEL } from "@/lib/anthropic";
import { modelFor, type AgentRole, type ModelSpec } from "@/lib/ai/models";

export type Effort = "low" | "medium" | "high";

export class AgentRefusal extends Error {}

/** A chat turn in a provider-neutral shape. */
export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
  image?: { mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; data: string };
};

type CallOpts = {
  /** Agent role; picks the model from env. */
  role: AgentRole;
  /** Explicit model, overriding the role's env setting (used by the eval). */
  model?: ModelSpec;
  system: string;
  effort?: Effort;
  maxTokens?: number;
  /** Claude only: use the server-side refusal fallback model. Default true. */
  fallback?: boolean;
};

function aiSdkModel(spec: ModelSpec): LanguageModel {
  switch (spec.provider) {
    case "openai":
      return openai(spec.model);
    case "google":
      return google(spec.model);
    case "gateway":
      return spec.model; // plain "vendor/model" strings resolve through the AI Gateway
    default:
      throw new Error(`${spec.provider} is not served by the AI SDK path.`);
  }
}

function toAnthropicMessages(turns: ChatTurn[]): Anthropic.Beta.BetaMessageParam[] {
  return turns.map((t) =>
    t.role === "user" && t.image
      ? {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: t.image.mediaType, data: t.image.data } },
            { type: "text", text: t.content || "Please solve this problem." },
          ],
        }
      : { role: t.role, content: t.content }
  );
}

function toModelMessages(turns: ChatTurn[]): ModelMessage[] {
  return turns.map((t): ModelMessage =>
    t.role === "user" && t.image
      ? {
          role: "user",
          content: [
            { type: "file", data: t.image.data, mediaType: t.image.mediaType },
            { type: "text", text: t.content || "Please solve this problem." },
          ],
        }
      : t.role === "user"
        ? { role: "user", content: t.content }
        : { role: "assistant", content: t.content }
  );
}

/**
 * One structured-output call. The LLM handles language; callers validate the
 * result and do any scoring/scheduling in application code.
 */
export async function jsonCall<T>(opts: CallOpts & { user: string; schema: Record<string, unknown> }): Promise<T> {
  const spec = opts.model ?? modelFor(opts.role);
  const effort = opts.effort ?? "medium";
  const maxTokens = opts.maxTokens ?? 16000;

  if (spec.provider === "anthropic") {
    const useFallback = opts.fallback ?? true;
    const stream = anthropic().beta.messages.stream({
      model: spec.model,
      max_tokens: maxTokens,
      ...(useFallback ? { betas: [FALLBACK_BETA], fallbacks: [{ model: FALLBACK_MODEL }] } : {}),
      output_config: { effort, format: { type: "json_schema", schema: opts.schema } },
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
    });
    const res = await stream.finalMessage();
    if (res.stop_reason === "refusal") throw new AgentRefusal("Request declined.");
    const text = res.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return JSON.parse(text) as T;
  }

  const res = await generateText({
    model: aiSdkModel(spec),
    instructions: opts.system,
    prompt: opts.user,
    output: Output.object({ schema: jsonSchema<T>(opts.schema as Parameters<typeof jsonSchema>[0]) }),
    reasoning: effort,
    maxOutputTokens: maxTokens,
  });
  if (res.finishReason === "content-filter") throw new AgentRefusal("Request declined.");
  return res.output as T;
}

/** Streams plain text to the browser; calls onDone with the full text. */
export function streamText(
  opts: CallOpts & {
    messages: ChatTurn[];
    /** Claude only: adaptive extended thinking. */
    thinking?: boolean;
    refusalText?: string;
    onDone?: (full: string) => Promise<void> | void;
    headers?: Record<string, string>;
  }
): Response {
  const spec = opts.model ?? modelFor(opts.role);
  const effort = opts.effort ?? "low";
  const maxTokens = opts.maxTokens ?? 16000;
  const refusalText = opts.refusalText ?? "I can't help with that one. Let's get back to your learning plan.";
  const encoder = new TextEncoder();

  let produce: (emit: (text: string) => void) => Promise<{ refused: boolean }>;

  if (spec.provider === "anthropic") {
    const useFallback = opts.fallback ?? true;
    produce = async (emit) => {
      const stream = anthropic().beta.messages.stream({
        model: spec.model,
        max_tokens: maxTokens,
        ...(useFallback ? { betas: [FALLBACK_BETA], fallbacks: [{ model: FALLBACK_MODEL }] } : {}),
        ...(opts.thinking ? { thinking: { type: "adaptive" as const } } : {}),
        output_config: { effort },
        system: opts.system,
        messages: toAnthropicMessages(opts.messages),
      });
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") emit(event.delta.text);
      }
      const final = await stream.finalMessage();
      return { refused: final.stop_reason === "refusal" };
    };
  } else {
    produce = async (emit) => {
      let failure: unknown = null;
      const result = aiStreamText({
        model: aiSdkModel(spec),
        instructions: opts.system,
        messages: toModelMessages(opts.messages),
        reasoning: effort,
        maxOutputTokens: maxTokens,
        onError: ({ error }) => {
          failure = error;
        },
      });
      for await (const text of result.textStream) emit(text);
      if (failure) throw failure;
      return { refused: (await result.finishReason) === "content-filter" };
    };
  }

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = "";
      try {
        const { refused } = await produce((text) => {
          full += text;
          controller.enqueue(encoder.encode(text));
        });
        if (refused && !full) {
          full = refusalText;
          controller.enqueue(encoder.encode(full));
        }
      } catch (e) {
        console.error(`LLM stream failed (${spec.provider}:${spec.model})`, e);
        controller.enqueue(encoder.encode("\n\nThe answer was cut off. Send your message again to get the rest."));
      } finally {
        controller.close();
        if (full && opts.onDone) await Promise.resolve(opts.onDone(full)).catch(() => {});
      }
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      ...(opts.headers ?? {}),
    },
  });
}
