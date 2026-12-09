/**
 * Model selection for the agents. Every agent role picks its model from env:
 *
 *   AI_MODEL_<ROLE>   per-role override, e.g. AI_MODEL_QUIZ=google:gemini-3.8-flash
 *   AI_MODEL          default for every role
 *   ANTHROPIC_MODEL   used when neither is set (Claude stays the default)
 *
 * A model spec is "<provider>:<model id>":
 *   anthropic:claude-opus-5-5     Anthropic SDK (ANTHROPIC_API_KEY)
 *   openai:gpt-5.4                Vercel AI SDK + @ai-sdk/openai (OPENAI_API_KEY)
 *   google:gemini-3.8-flash       Vercel AI SDK + @ai-sdk/google (GOOGLE_GENERATIVE_AI_API_KEY)
 *   gateway:openai/gpt-5.4        Vercel AI Gateway (AI_GATEWAY_API_KEY, or OIDC on Vercel)
 * A bare "claude-..." id means anthropic; a bare "vendor/model" id means gateway.
 */

export type Provider = "anthropic" | "openai" | "google" | "gateway";

export type AgentRole =
  | "planner" // Learning Planner agent
  | "teaching" // Teaching agent (lessons, re-explanations, follow-ups)
  | "assessment" // Assessment agent (topic quizzes)
  | "tutor" // /tutor chat
  | "solve" // /solve photo problems
  | "quiz" // /quiz standalone quizzes
  | "flashcards"; // /flashcards decks

export const AGENT_ROLES: AgentRole[] = ["planner", "teaching", "assessment", "tutor", "solve", "quiz", "flashcards"];

export type ModelSpec = { provider: Provider; model: string };

const PROVIDERS: Provider[] = ["anthropic", "openai", "google", "gateway"];

export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

/** Parse "provider:model", a bare Claude id, or a bare gateway id ("vendor/model"). */
export function parseModelSpec(raw: string): ModelSpec {
  const value = raw.trim();
  const colon = value.indexOf(":");
  if (colon > 0) {
    const provider = value.slice(0, colon).toLowerCase() as Provider;
    const model = value.slice(colon + 1).trim();
    if (!PROVIDERS.includes(provider)) {
      throw new Error(`Unknown model provider "${provider}" in "${raw}". Use one of: ${PROVIDERS.join(", ")}.`);
    }
    if (!model) throw new Error(`Model spec "${raw}" has no model id.`);
    return { provider, model };
  }
  if (value.includes("/")) return { provider: "gateway", model: value };
  if (value.startsWith("claude")) return { provider: "anthropic", model: value };
  throw new Error(`Cannot tell the provider of "${raw}". Write it as provider:model, e.g. openai:${value}.`);
}

export function formatModelSpec(spec: ModelSpec): string {
  return `${spec.provider}:${spec.model}`;
}

/** The model a role uses right now (read at call time, so env changes apply). */
export function modelFor(role: AgentRole): ModelSpec {
  const raw = process.env[`AI_MODEL_${role.toUpperCase()}`] || process.env.AI_MODEL;
  if (raw) return parseModelSpec(raw);
  return { provider: "anthropic", model: process.env.ANTHROPIC_MODEL || DEFAULT_CLAUDE_MODEL };
}

/** Env var a provider needs, or null when it is set. */
export function missingKey(spec: ModelSpec): string | null {
  switch (spec.provider) {
    case "anthropic":
      return process.env.ANTHROPIC_API_KEY ? null : "ANTHROPIC_API_KEY";
    case "openai":
      return process.env.OPENAI_API_KEY ? null : "OPENAI_API_KEY";
    case "google":
      return process.env.GOOGLE_GENERATIVE_AI_API_KEY ? null : "GOOGLE_GENERATIVE_AI_API_KEY";
    case "gateway":
      return process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN ? null : "AI_GATEWAY_API_KEY";
  }
}

/** For API routes: a 500 response when the role's provider has no key, else null. */
export function missingKeyResponse(...roles: AgentRole[]): Response | null {
  for (const role of roles) {
    const key = missingKey(modelFor(role));
    if (key) return Response.json({ error: `Server is missing ${key}.` }, { status: 500 });
  }
  return null;
}
