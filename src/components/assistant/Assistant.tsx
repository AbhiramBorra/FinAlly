"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AgentReply,
  FinancialProfile,
  JourneyStage,
  Locale,
  Plan,
  ReadinessDimension,
} from "@/lib/types";
import { api, useApp } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { Badge, Button } from "@/components/ui/primitives";
import { Overlay } from "@/components/ui/Overlay";
import { Sources } from "@/components/Sources";
import { clsx } from "@/lib/cx";

type Bubble = {
  id: string;
  role: "user" | "assistant";
  content: string;
  meta?: Partial<AgentReply> | null;
};

/**
 * Starter prompts per language. Missing locales fall back to English rather
 * than showing a translated shell with untranslated example questions.
 */
const SUGGESTIONS: Partial<Record<Locale, string[]>> & { en: string[] } = {
  en: [
    "What is credit utilization?",
    "How do I open a bank account without an SSN?",
    "I received my SSN yesterday",
    "What is a secured credit card?",
  ],
  zh: [
    "什么是 credit utilization？",
    "没有 SSN 怎么开银行账户？",
    "我昨天拿到了 SSN",
    "什么是 secured credit card？",
  ],
  hi: [
    "Credit utilization क्या है?",
    "SSN के बिना बैंक खाता कैसे खोलें?",
    "मुझे कल मेरा SSN मिल गया",
    "Secured credit card क्या है?",
  ],
  es: [
    "¿Qué es el credit utilization?",
    "¿Cómo abro una cuenta bancaria sin SSN?",
    "Recibí mi SSN ayer",
    "¿Qué es una tarjeta de crédito asegurada?",
  ],
  ar: [
    "ما هو credit utilization؟",
    "كيف أفتح حسابًا بنكيًا بدون SSN؟",
    "استلمتُ رقم SSN أمس",
    "ما هي secured credit card؟",
  ],
  fr: [
    "Qu'est-ce que le credit utilization ?",
    "Comment ouvrir un compte bancaire sans SSN ?",
    "J'ai reçu mon SSN hier",
    "Qu'est-ce qu'une secured credit card ?",
  ],
  bn: [
    "Credit utilization কী?",
    "SSN ছাড়া ব্যাংক অ্যাকাউন্ট কীভাবে খুলব?",
    "আমি গতকাল আমার SSN পেয়েছি",
    "Secured credit card কী?",
  ],
  pt: [
    "O que é credit utilization?",
    "Como abro uma conta bancária sem SSN?",
    "Recebi meu SSN ontem",
    "O que é um secured credit card?",
  ],
  ru: [
    "Что такое credit utilization?",
    "Как открыть банковский счёт без SSN?",
    "Я вчера получил SSN",
    "Что такое secured credit card?",
  ],
  ur: [
    "‏Credit utilization کیا ہے؟",
    "‏SSN کے بغیر بینک اکاؤنٹ کیسے کھولیں؟",
    "مجھے کل میرا SSN مل گیا",
    "‏Secured credit card کیا ہے؟",
  ],
};

export function Assistant({
  open,
  onClose,
  seedPrompt,
  onSeedConsumed,
}: {
  open: boolean;
  onClose: () => void;
  seedPrompt: string | null;
  onSeedConsumed: () => void;
}) {
  const { t, locale } = useI18n();
  const { patch, profile } = useApp();

  const [messages, setMessages] = useState<Bubble[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || historyLoaded) return;
    api<{ messages: Array<{ id: string; role: "user" | "assistant"; content: string; meta: Partial<AgentReply> | null }> }>(
      "/api/agent",
    )
      .then((d) => setMessages(d.messages))
      .catch(() => undefined)
      .finally(() => setHistoryLoaded(true));
  }, [open, historyLoaded]);

  useEffect(() => {
    if (!open) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, open]);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || sending) return;
      setInput("");
      setError(null);
      setSending(true);
      setMessages((m) => [...m, { id: `local-${Date.now()}`, role: "user", content: trimmed }]);

      try {
        const data = await api<{
          reply: AgentReply;
          profile: FinancialProfile;
          plan: Plan | null;
          readiness: ReadinessDimension[];
          overall: number;
          journey: JourneyStage[];
        }>("/api/agent", { method: "POST", body: JSON.stringify({ message: trimmed }) });

        setMessages((m) => [
          ...m,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: data.reply.text,
            meta: data.reply,
          },
        ]);

        // The plan moves when the state moves — reflect it immediately.
        patch({
          profile: data.profile,
          plan: data.plan,
          readiness: data.readiness,
          overall: data.overall,
          journey: data.journey,
          ...(data.reply.events.length
            ? { events: [...data.reply.events] }
            : {}),
        });
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setSending(false);
      }
    },
    [patch, sending],
  );

  // A recommendation's "Ask about this" seeds the first question. The send is
  // an async network action, so it is dispatched off the render/effect path.
  useEffect(() => {
    if (!open || !seedPrompt) return;
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      onSeedConsumed();
      await send(seedPrompt);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, seedPrompt, send, onSeedConsumed]);

  const suggestions = SUGGESTIONS[locale] ?? SUGGESTIONS.en;

  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={t("chat.title")}
      subtitle={
        profile?.countryOfOrigin
          ? `${profile.countryOfOrigin} → U.S.${
              profile.employment.occupation ? ` · ${profile.employment.occupation}` : ""
            }`
          : undefined
      }
      side="right"
      width="max-w-lg"
    >
      <div className="flex h-full min-h-0 flex-col">
        <div ref={scrollRef} className="thin-scroll flex-1 overflow-y-auto px-5 py-5">
          {messages.length === 0 && (
            <div className="muted-2 py-8 text-center text-[0.85rem]">
              <p className="mb-5">{t("chat.suggestions")}</p>
              <div className="grid gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="surface-quiet rounded-xl px-4 py-2.5 text-start text-[0.85rem] text-[var(--fg)] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.07]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4">
            {messages.map((m) => (
              <MessageBubble key={m.id} bubble={m} />
            ))}
            {sending && (
              <div className="muted-2 flex items-center gap-2 text-[0.85rem]">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                {t("chat.thinking")}
              </div>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-[var(--color-rose-soft)] px-4 py-3 text-[0.85rem] text-[var(--color-rose)] dark:bg-[#9b3d3d]/20 dark:text-[#e29a9a]"
            >
              {error}
            </p>
          )}
        </div>

        <div className="border-t px-4 py-3.5">
          <div className="flex items-end gap-2">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("chat.placeholder")}
              className="field max-h-32 resize-none py-2.5"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
            />
            <Button onClick={() => send(input)} disabled={!input.trim() || sending} className="shrink-0">
              {t("chat.send")}
            </Button>
          </div>
          <p className="muted-2 mt-2 text-[0.68rem] leading-relaxed">{t("common.disclaimer")}</p>
        </div>
      </div>
    </Overlay>
  );
}

function MessageBubble({ bubble }: { bubble: Bubble }) {
  const { t } = useI18n();

  if (bubble.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-[var(--color-accent)] px-4 py-2.5 text-[0.9rem] leading-relaxed text-white">
          {bubble.content}
        </p>
      </div>
    );
  }

  const meta = bubble.meta ?? null;

  return (
    <div className="max-w-full">
      {meta?.events && meta.events.length > 0 && (
        <div className="mb-2.5 grid gap-2">
          {meta.events.map((e) => (
            <div
              key={e.id}
              className="rounded-2xl border border-[var(--color-accent)]/35 bg-[var(--color-accent-soft)] px-4 py-3 dark:bg-[#12695a]/20"
            >
              <p className="text-[0.875rem] font-medium">✓ {e.title}</p>
              <ul className="mt-1.5 grid gap-0.5">
                {e.detectedChanges.map((c, i) => (
                  <li key={i} className="muted text-[0.78rem] tabular-nums">
                    {c.label}: <span className="line-through opacity-60">{c.from}</span> → {c.to}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <div className="surface-quiet rounded-2xl rounded-bl-md px-4 py-3">
        <p className="text-[0.9rem] leading-relaxed whitespace-pre-wrap">{bubble.content}</p>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {meta?.engine && (
            <Badge tone={meta.engine === "featherless" ? "accent" : "neutral"}>
              {meta.engine === "featherless" ? t("common.poweredByFeatherless") : t("common.offlineEngine")}
            </Badge>
          )}
          {meta?.profileUpdated && <Badge tone="amber">{t("chat.profileUpdated")}</Badge>}
        </div>

        {meta?.steps && meta.steps.length > 0 && (
          <details className="mt-2.5">
            <summary className="muted-2 cursor-pointer text-[0.72rem] underline decoration-dotted underline-offset-4">
              {t("chat.reasoning")}
            </summary>
            <ol className="mt-2 grid gap-1.5 border-s border-[var(--color-line)] ps-3">
              {meta.steps.map((s, i) => (
                <li key={i} className="muted-2 text-[0.72rem] leading-relaxed">
                  <span
                    className={clsx(
                      "mr-1.5 font-medium",
                      s.kind === "tool_call" && "text-[var(--color-accent)] dark:text-[#8fd6c4]",
                    )}
                  >
                    {s.kind === "tool_call"
                      ? "→"
                      : s.kind === "tool_result"
                        ? "←"
                        : s.kind === "thought"
                          ? "…"
                          : "✓"}
                  </span>
                  {s.label}
                  {s.detail && <span className="ml-1 opacity-60">({s.detail})</span>}
                  {typeof s.ms === "number" && <span className="ml-1 opacity-50">{s.ms}ms</span>}
                </li>
              ))}
            </ol>
          </details>
        )}

        {meta?.sources && meta.sources.length > 0 && <Sources sources={meta.sources} compact />}
      </div>
    </div>
  );
}
