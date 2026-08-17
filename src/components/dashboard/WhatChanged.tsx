"use client";

import { useState } from "react";
import { pick } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { Button, Card } from "@/components/ui/primitives";
import { DEMO_EVENT_NARRATIVE } from "@/lib/demo";

/**
 * The "what's changed?" affordance. It deliberately sits on the dashboard
 * rather than being buried in chat: telling the app your life moved is the
 * single most valuable thing a user can do here.
 */
export function WhatChanged({ onSubmit }: { onSubmit: (text: string) => void }) {
  const { t, locale } = useI18n();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);

  return (
    <Card className="p-5">
      <h3 className="font-display text-[1.15rem]">{t("dash.whatChanged")}</h3>
      <p className="muted-2 mt-1 text-[0.8rem] leading-relaxed">{t("dash.whatChangedPrompt")}</p>

      <textarea
        rows={focused || text ? 3 : 1}
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => setText(e.target.value)}
        placeholder={pick(DEMO_EVENT_NARRATIVE, locale)}
        className="field mt-3 resize-none text-[0.9rem] leading-relaxed transition-all"
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && text.trim()) {
            onSubmit(text.trim());
            setText("");
          }
        }}
      />

      <Button
        size="sm"
        className="mt-3"
        disabled={!text.trim()}
        onClick={() => {
          onSubmit(text.trim());
          setText("");
        }}
      >
        {t("chat.send")}
      </Button>
    </Card>
  );
}
