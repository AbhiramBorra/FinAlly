import type { AgentStep } from "@/lib/types";

/**
 * Thin OpenAI-compatible boundary for Featherless. The rest of Landing keeps
 * using the same `structured` and `toolLoop` primitives, so changing inference
 * providers does not disturb extraction, planning, retrieval, or agent tools.
 */

export const MODEL = process.env.FEATHERLESS_MODEL ?? "Qwen/Qwen3.8-27B";
const BASE_URL = (process.env.FEATHERLESS_BASE_URL ?? "https://api.featherless.ai/v1").replace(
  /\/$/,
  "",
);
const REQUEST_TIMEOUT_MS = 90_000;
const MAX_RETRIES = 2;
const STRUCTURED_TIMEOUT_MS = 20_000;

type CompletionOptions = {
  timeoutMs?: number;
  maxRetries?: number;
};

export function featherlessEnabled(): boolean {
  return Boolean(process.env.FEATHERLESS_API_KEY?.trim());
}

export class LLMUnavailable extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "LLMUnavailable";
  }
}

type ChatRole = "system" | "user" | "assistant" | "tool";

type ChatMessage = {
  role: ChatRole;
  content: string | null;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
};

type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

type ChatCompletion = {
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string | null;
      reasoning_content?: string | null;
      tool_calls?: ToolCall[];
    };
  }>;
  error?: { message?: string; type?: string; code?: string | number };
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function retryDelay(response: Response | null, attempt: number): number {
  const retryAfter = response?.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) return Math.min(seconds * 1000, 10_000);
  }
  return 500 * 2 ** attempt;
}

async function createChatCompletion(
  body: Record<string, unknown>,
  options: CompletionOptions = {},
): Promise<ChatCompletion> {
  const apiKey = process.env.FEATHERLESS_API_KEY?.trim();
  if (!apiKey) throw new LLMUnavailable("FEATHERLESS_API_KEY is not set");

  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? MAX_RETRIES;
  let lastError = "Featherless request failed";
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response | null = null;
    try {
      response = await fetch(`${BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model: MODEL, ...body }),
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => null)) as ChatCompletion | null;
      if (response.ok && payload) return payload;

      lastError = payload?.error?.message ?? `Featherless returned HTTP ${response.status}`;
      if (![429, 500, 502, 503, 504].includes(response.status) || attempt === maxRetries) {
        throw new LLMUnavailable(lastError);
      }
    } catch (error) {
      if (error instanceof LLMUnavailable) throw error;
      lastError =
        (error as Error).name === "AbortError"
          ? "Featherless request timed out"
          : (error as Error).message;
      if (attempt === maxRetries) throw new LLMUnavailable(lastError);
    } finally {
      clearTimeout(timer);
    }
    await delay(retryDelay(response, attempt));
  }

  throw new LLMUnavailable(lastError);
}

function firstMessage(response: ChatCompletion) {
  const message = response.choices?.[0]?.message;
  if (!message) throw new LLMUnavailable("Featherless returned no assistant message");
  return message;
}

/** Salvage a JSON object from a response that was not schema-constrained. */
function looseJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced?.[1] ?? text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) throw new Error("no JSON object in response");
  return JSON.parse(candidate.slice(start, end + 1));
}

/**
 * Structured generation through Featherless's OpenAI-compatible JSON mode.
 * Callers always validate the result and own a deterministic local fallback.
 */
export async function structured<T>(args: {
  system: string;
  prompt: string;
  jsonSchema: Record<string, unknown>;
  parse: (value: unknown) => T;
  maxTokens?: number;
  timeoutMs?: number;
  maxRetries?: number;
}): Promise<T> {
  if (!featherlessEnabled()) throw new LLMUnavailable("FEATHERLESS_API_KEY is not set");
  const maxTokens = args.maxTokens ?? 8000;

  const attempt = async (): Promise<T> => {
    const response = await createChatCompletion(
      {
        max_tokens: maxTokens,
        messages: [
          { role: "system", content: args.system },
          {
            role: "user",
            content: `${args.prompt}\n\nRespond with ONLY a JSON object matching this schema:\n${JSON.stringify(
              args.jsonSchema,
            )}`,
          },
        ],
        // Featherless documents json_object as the compatible structured-output
        // mode for its hosted open models. Qwen reasoning is unnecessary for
        // these schema-bound tasks and can consume the interactive timeout.
        chat_template_kwargs: { enable_thinking: false },
        response_format: { type: "json_object" },
      },
      {
        timeoutMs: args.timeoutMs ?? STRUCTURED_TIMEOUT_MS,
        maxRetries: args.maxRetries ?? 0,
      },
    );
    return args.parse(looseJson(firstMessage(response).content ?? ""));
  };

  return attempt();
}

/* ------------------------------------------------------------------ *
 * Agentic tool loop
 * ------------------------------------------------------------------ */

export type AgentToolDef = {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  run: (input: Record<string, unknown>) => Promise<unknown>;
  /** Human-readable label for the reasoning trace shown in the UI. */
  label: (input: Record<string, unknown>) => string;
};

export type ToolLoopResult = {
  text: string;
  steps: AgentStep[];
  toolsUsed: string[];
  results: Array<{ tool: string; input: Record<string, unknown>; output: unknown }>;
};

export async function toolLoop(args: {
  system: string;
  userMessage: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  tools: AgentToolDef[];
  maxTurns?: number;
}): Promise<ToolLoopResult> {
  if (!featherlessEnabled()) throw new LLMUnavailable("FEATHERLESS_API_KEY is not set");
  const maxTurns = args.maxTurns ?? 6;
  const byName = new Map(args.tools.map((tool) => [tool.name, tool]));
  const messages: ChatMessage[] = [
    { role: "system", content: args.system },
    ...(args.history ?? []).map((message) => ({ ...message })),
    { role: "user", content: args.userMessage },
  ];

  const steps: AgentStep[] = [];
  const toolsUsed: string[] = [];
  const results: ToolLoopResult["results"] = [];

  for (let turn = 0; turn < maxTurns; turn++) {
    const response = await createChatCompletion({
      max_tokens: 16000,
      messages,
      tools: args.tools.map((tool) => ({
        type: "function",
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.input_schema,
        },
      })),
      tool_choice: "auto",
    });
    const assistant = firstMessage(response);
    const toolCalls = assistant.tool_calls ?? [];
    const narration = (assistant.content ?? "").trim();

    if (narration && toolCalls.length > 0) {
      steps.push({ kind: "thought", label: narration.slice(0, 220) });
    }
    if (toolCalls.length === 0) {
      if (!narration) throw new LLMUnavailable("Featherless returned an empty answer");
      steps.push({ kind: "answer", label: "Composed the answer" });
      return { text: narration, steps, toolsUsed, results };
    }

    messages.push({ role: "assistant", content: assistant.content ?? null, tool_calls: toolCalls });

    for (const call of toolCalls) {
      const tool = byName.get(call.function.name);
      let input: Record<string, unknown> = {};
      try {
        input = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
      } catch {
        messages.push({ role: "tool", tool_call_id: call.id, content: "Tool error: invalid JSON arguments" });
        continue;
      }

      if (!tool) {
        messages.push({ role: "tool", tool_call_id: call.id, content: `Unknown tool: ${call.function.name}` });
        continue;
      }

      const started = Date.now();
      steps.push({ kind: "tool_call", label: tool.label(input), detail: tool.name });
      try {
        const output = await tool.run(input);
        results.push({ tool: tool.name, input, output });
        toolsUsed.push(tool.name);
        steps.push({ kind: "tool_result", label: `${tool.name} returned`, ms: Date.now() - started });
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(output).slice(0, 12000) });
      } catch (error) {
        steps.push({ kind: "tool_result", label: `${tool.name} failed`, ms: Date.now() - started });
        messages.push({ role: "tool", tool_call_id: call.id, content: `Tool error: ${(error as Error).message}` });
      }
    }
  }

  return {
    text: "",
    steps: [...steps, { kind: "answer", label: "Reached the tool-call limit" }],
    toolsUsed,
    results,
  };
}
