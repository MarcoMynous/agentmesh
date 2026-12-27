import { generateObject, type LanguageModel } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createAnthropic } from "@ai-sdk/anthropic";
import { z } from "zod";

export const AIProviderNameSchema = z.enum(["openai", "google", "anthropic"]);
export type AIProviderName = z.infer<typeof AIProviderNameSchema>;

export interface AIProviderConfig {
  provider: AIProviderName;
  model: string;
  apiKey?: string;
}

export interface AIConfigurationStatus {
  available: boolean;
  provider: AIProviderName | null;
  model: string | null;
  reason?: string;
}

export interface StructuredProposalRequest<TSchema extends z.ZodTypeAny> {
  sessionId?: string;
  system: string;
  prompt: string;
  schema: TSchema;
  timeoutMs?: number;
  maxRetries?: number;
  signal?: AbortSignal;
}

export interface StructuredProposalResult<T> {
  ok: boolean;
  status:
    | "succeeded"
    | "configuration_unavailable"
    | "budget_exceeded"
    | "cancelled"
    | "timed_out"
    | "error";
  executionMode: "live_llm" | "unconfigured";
  data?: T;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  attempts?: number;
  error?: string;
}

export interface SessionBudgetState {
  callsUsed: number;
  maxCalls: number;
  tokensUsed: number;
  maxTokens: number;
}

/**
 * Per-session execution budget guard to prevent runaway LLM costs in public sandboxes.
 */
export class SessionExecutionBudgetTracker {
  private readonly usage = new Map<string, { calls: number; tokens: number }>();

  constructor(
    private readonly maxCallsPerSession: number = 25,
    private readonly maxTokensPerSession: number = 100_000
  ) {}

  getBudget(sessionId: string): SessionBudgetState {
    const current = this.usage.get(sessionId) ?? { calls: 0, tokens: 0 };
    return {
      callsUsed: current.calls,
      maxCalls: this.maxCallsPerSession,
      tokensUsed: current.tokens,
      maxTokens: this.maxTokensPerSession,
    };
  }

  canExecute(sessionId: string): boolean {
    const b = this.getBudget(sessionId);
    return b.callsUsed < b.maxCalls && b.tokensUsed < b.maxTokens;
  }

  record(sessionId: string, totalTokens: number): void {
    const current = this.usage.get(sessionId) ?? { calls: 0, tokens: 0 };
    this.usage.set(sessionId, {
      calls: current.calls + 1,
      tokens: current.tokens + Math.max(0, totalTokens),
    });
  }
}

/**
 * Resolves AI provider configuration from server-side environment variables.
 * Only the credential for the selected AI_PROVIDER is required.
 */
export function resolveAIProviderConfig(
  env: NodeJS.ProcessEnv = process.env
): AIConfigurationStatus & { apiKey?: string } {
  const rawProvider = (env.AI_PROVIDER ?? "").trim().toLowerCase();
  const parsed = AIProviderNameSchema.safeParse(rawProvider);
  if (!parsed.success) {
    return {
      available: false,
      provider: null,
      model: env.AI_MODEL ?? null,
      reason: "AI_PROVIDER is not configured (expected one of: openai, google, anthropic).",
    };
  }

  const provider = parsed.data;
  const model = (env.AI_MODEL ?? "").trim();
  if (!model) {
    return {
      available: false,
      provider,
      model: null,
      reason: `AI_MODEL is not configured for provider "${provider}".`,
    };
  }

  const keyVarMap: Record<AIProviderName, string> = {
    openai: "OPENAI_API_KEY",
    google: "GOOGLE_GENERATIVE_AI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
  };
  const keyVar = keyVarMap[provider];
  const apiKey = (env[keyVar] ?? "").trim();

  if (!apiKey) {
    return {
      available: false,
      provider,
      model,
      reason: `Missing server-side credential ${keyVar} for configured provider "${provider}".`,
    };
  }

  return { available: true, provider, model, apiKey };
}

function buildLanguageModel(config: Required<AIProviderConfig>): LanguageModel {
  switch (config.provider) {
    case "openai": {
      const openai = createOpenAI({ apiKey: config.apiKey });
      return openai(config.model);
    }
    case "google": {
      const google = createGoogleGenerativeAI({ apiKey: config.apiKey });
      return google(config.model);
    }
    case "anthropic": {
      const anthropic = createAnthropic({ apiKey: config.apiKey });
      return anthropic(config.model);
    }
  }
}

/**
 * Provider-independent adapter using Vercel AI SDK.
 * LLM outputs are always treated as untrusted action proposals validated against a Zod schema.
 * Supports timeouts, AbortSignal cancellation, bounded retries, and per-session execution budgets.
 * Never fabricates a successful LLM response when credentials are missing.
 */
export class AgentMeshAIAdapter {
  private readonly status: AIConfigurationStatus & { apiKey?: string };
  private readonly budgetTracker: SessionExecutionBudgetTracker;

  constructor(
    env: NodeJS.ProcessEnv = process.env,
    budgetTracker: SessionExecutionBudgetTracker = new SessionExecutionBudgetTracker()
  ) {
    this.status = resolveAIProviderConfig(env);
    this.budgetTracker = budgetTracker;
  }

  getStatus(): AIConfigurationStatus {
    return {
      available: this.status.available,
      provider: this.status.provider,
      model: this.status.model,
      reason: this.status.reason,
    };
  }

  getSessionBudget(sessionId: string): SessionBudgetState {
    return this.budgetTracker.getBudget(sessionId);
  }

  async generateStructuredProposal<TSchema extends z.ZodTypeAny>(
    req: StructuredProposalRequest<TSchema>
  ): Promise<StructuredProposalResult<z.infer<TSchema>>> {
    if (!this.status.available || !this.status.provider || !this.status.model || !this.status.apiKey) {
      return {
        ok: false,
        status: "configuration_unavailable",
        executionMode: "unconfigured",
        error: this.status.reason ?? "AI provider credentials are not configured.",
      };
    }

    if (req.sessionId && !this.budgetTracker.canExecute(req.sessionId)) {
      return {
        ok: false,
        status: "budget_exceeded",
        executionMode: "live_llm",
        error: "Per-session AI execution budget exhausted.",
      };
    }

    const maxRetries = Math.min(Math.max(req.maxRetries ?? 1, 0), 3);
    const timeoutMs = req.timeoutMs ?? 20_000;
    let lastError = "Unexpected AI provider error.";

    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      const controller = new AbortController();
      let timedOut = false;

      const onExternalAbort = () => controller.abort();
      if (req.signal) {
        if (req.signal.aborted) {
          return {
            ok: false,
            status: "cancelled",
            executionMode: "live_llm",
            attempts: attempt,
            error: "Request cancelled before execution.",
          };
        }
        req.signal.addEventListener("abort", onExternalAbort, { once: true });
      }

      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      try {
        const model = buildLanguageModel({
          provider: this.status.provider,
          model: this.status.model,
          apiKey: this.status.apiKey,
        });

        const result = await generateObject({
          model,
          system: req.system,
          prompt: req.prompt,
          schema: req.schema,
          abortSignal: controller.signal,
        });

        if (req.sessionId) {
          this.budgetTracker.record(req.sessionId, result.usage?.totalTokens ?? 0);
        }

        return {
          ok: true,
          status: "succeeded",
          executionMode: "live_llm",
          data: result.object,
          usage: result.usage,
          attempts: attempt,
        };
      } catch (err) {
        if (timedOut) {
          return {
            ok: false,
            status: "timed_out",
            executionMode: "live_llm",
            attempts: attempt,
            error: `AI request timed out after ${timeoutMs}ms.`,
          };
        }
        if (controller.signal.aborted) {
          return {
            ok: false,
            status: "cancelled",
            executionMode: "live_llm",
            attempts: attempt,
            error: "AI request was cancelled.",
          };
        }
        lastError = err instanceof Error ? err.message : "Unexpected AI provider error.";
      } finally {
        clearTimeout(timer);
        req.signal?.removeEventListener("abort", onExternalAbort);
      }
    }

    return {
      ok: false,
      status: "error",
      executionMode: "live_llm",
      attempts: maxRetries + 1,
      error: lastError,
    };
  }
}
