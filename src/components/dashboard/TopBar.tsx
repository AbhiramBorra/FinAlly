"use client";

import { useState } from "react";
import type { Locale } from "@/lib/types";
import { LanguagePicker } from "@/components/LanguagePicker";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { Badge, Button } from "@/components/ui/primitives";
import { Brand } from "@/components/Brand";

export function TopBar({
  onOpenDocs,
  onResetDemo,
}: {
  onOpenDocs: () => void;
  onResetDemo: () => Promise<void>;
}) {
  const { t, setLocale } = useI18n();
  const { engine, setLocaleRemote, regeneratePlan } = useApp();
  const [busy, setBusy] = useState<null | "plan" | "reset">(null);

  const changeLocale = async (l: Locale) => {
    setLocale(l);
    try {
      await setLocaleRemote(l);
      await regeneratePlan();
    } catch {
      /* the UI language still switched; plan will refresh on next action */
    }
  };

  return (
    <header className="fin-topbar sticky top-0 z-30 bg-white text-[#080808]">
      <div className="flex min-h-[3.85rem] items-center gap-3 px-4 sm:px-6">
        <div className="flex shrink-0 items-center gap-3 pe-2">
          <Brand className="text-[1.7rem]" />
          {/* Wrapper, not a utility on Badge: the badge sets its own display,
              which would win over a `hidden` class regardless of order. */}
          <span className="hidden sm:block">
            <Badge tone={engine === "featherless" ? "accent" : "neutral"} className="rounded-none">
              {engine === "featherless" ? t("common.poweredByFeatherless") : t("common.offlineEngine")}
            </Badge>
          </span>
        </div>

        {/* Actions stay on one line and scroll horizontally on narrow screens
            rather than stacking the header three rows deep. */}
        <div className="no-scrollbar ms-auto flex items-center gap-1 overflow-x-auto sm:gap-2">
          <Button variant="ghost" size="sm" className="hidden shrink-0 whitespace-nowrap md:inline-flex" onClick={onOpenDocs}>
            {t("doc.title")}
          </Button>

          <LanguagePicker onChange={changeLocale} />

          <Button
            variant="ghost"
            size="sm"
            className="hidden shrink-0 whitespace-nowrap lg:inline-flex"
            loading={busy === "plan"}
            onClick={async () => {
              setBusy("plan");
              try {
                await regeneratePlan();
              } finally {
                setBusy(null);
              }
            }}
          >
            {t("dash.regenerate")}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 whitespace-nowrap border-2 border-[#111] px-4"
            loading={busy === "reset"}
            onClick={async () => {
              setBusy("reset");
              try {
                await onResetDemo();
              } finally {
                setBusy(null);
              }
            }}
          >
            {busy === "reset" ? t("common.resetting") : t("common.resetDemo")}
          </Button>
        </div>
      </div>
    </header>
  );
}
