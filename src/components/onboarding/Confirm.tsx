"use client";

import { useMemo, useState } from "react";
import type { ExtractedFact, FinancialProfile } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { getPath, setPath } from "@/lib/profile";
import { fieldDisplay, fieldLabel } from "@/lib/i18n/fields";
import { clsx } from "@/lib/cx";

/**
 * The extracted profile is shown back as editable cards. Nothing is persisted
 * until the user confirms — misreading someone's situation is the fastest way
 * to lose their trust, so correction is a first-class action, not a settings page.
 */
export function Confirm({
  profile,
  facts,
  engine,
  onConfirm,
  onBack,
  loading,
}: {
  profile: FinancialProfile;
  facts: ExtractedFact[];
  engine: "featherless" | "local";
  onConfirm: (profile: FinancialProfile) => void;
  onBack: () => void;
  loading: boolean;
}) {
  const { t, locale } = useI18n();
  const [draft, setDraft] = useState<FinancialProfile>(profile);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);

  const visible = useMemo(() => facts.filter((f) => !removed.has(f.path)), [facts, removed]);

  const update = (path: string, value: unknown) => setDraft((d) => setPath(d, path, value));

  const remove = (path: string) => {
    setRemoved((s) => new Set(s).add(path));
    setDraft((d) => setPath(d, path, null));
    setEditing(null);
  };

  return (
    <div className="mx-auto flex min-h-[100svh] w-full max-w-2xl flex-col justify-center px-6 py-16">
      <div className="rise">
        <button
          type="button"
          onClick={onBack}
          className="muted-2 mb-8 text-[0.8rem] transition-colors hover:text-[var(--fg)]"
        >
          ← {t("common.back")}
        </button>

        <div className="mb-6 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[2.35rem] leading-tight">{t("extract.title")}</h1>
          <Badge tone={engine === "featherless" ? "accent" : "neutral"}>
            {engine === "featherless" ? t("common.poweredByFeatherless") : t("common.offlineEngine")}
          </Badge>
        </div>
        <p className="muted text-[0.95rem] leading-relaxed">{t("extract.subtitle")}</p>

        {visible.length === 0 ? (
          <Card className="mt-7 p-6">
            <p className="muted text-[0.95rem]">{t("extract.nothing")}</p>
          </Card>
        ) : (
          <ul className="mt-7 grid gap-2.5">
            {visible.map((fact, i) => {
              const current = getPath(draft, fact.path);
              const isEditing = editing === fact.path;
              const currentDisplay =
                current === null ||
                current === undefined ||
                current === "" ||
                (fact.path === "employment.status" && current === "unknown")
                  ? `${fieldLabel(fact.path, locale)}: —`
                  : fieldDisplay(fact.path, current, draft, locale);
              return (
                <li
                  key={fact.path}
                  className="rise"
                  style={{ animationDelay: `${60 + i * 45}ms` }}
                >
                  <Card className="px-4 py-3.5">
                    <div className="flex items-center gap-3.5">
                      <span aria-hidden className="text-[1.35rem] leading-none">
                        {fact.emoji}
                      </span>

                      <div className="min-w-0 flex-1">
                        {!isEditing ? (
                          <>
                            <p className="text-[0.975rem] leading-snug">{currentDisplay}</p>
                            <p className="muted-2 mt-0.5 text-[0.72rem]">
                              {fieldLabel(fact.path, locale)}
                            </p>
                          </>
                        ) : (
                          <FactEditor
                            path={fact.path}
                            value={current}
                            profile={draft}
                            onChange={(v) => update(fact.path, v)}
                            onDone={() => setEditing(null)}
                          />
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditing(isEditing ? null : fact.path)}
                        >
                          {isEditing ? t("common.save") : t("extract.edit")}
                        </Button>
                        <button
                          type="button"
                          aria-label={`${t("extract.remove")} — ${fact.label}`}
                          onClick={() => remove(fact.path)}
                          className="muted-2 rounded-full px-2 py-1 text-[0.8rem] transition-colors hover:bg-black/[0.05] hover:text-[var(--color-rose)] dark:hover:bg-white/[0.08]"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}

        <Button
          size="lg"
          className="mt-8 w-full sm:w-auto"
          loading={loading}
          onClick={() => onConfirm(draft)}
        >
          {t("extract.confirm")}
        </Button>
      </div>
    </div>
  );
}

function FactEditor({
  path,
  value,
  profile,
  onChange,
  onDone,
}: {
  path: string;
  value: unknown;
  profile: FinancialProfile;
  onChange: (v: unknown) => void;
  onDone: () => void;
}) {
  const { t, locale } = useI18n();

  if (typeof value === "boolean") {
    return (
      <div className="flex items-center gap-2">
        <span className="muted-2 text-[0.78rem]">{fieldLabel(path, locale)}</span>
        <div className="ms-auto flex gap-1.5">
          {[true, false].map((option) => (
            <button
              key={String(option)}
              type="button"
              onClick={() => {
                onChange(option);
                onDone();
              }}
              className={clsx(
                "rounded-full px-3 py-1 text-[0.8rem] transition-colors",
                value === option
                  ? "bg-[var(--color-accent)] text-white"
                  : "border border-[var(--color-line)] hover:bg-black/[0.04] dark:hover:bg-white/[0.07]",
              )}
            >
              {option ? t("extract.yes") : t("extract.no")}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (path === "employment.status") {
    const statuses = [
      "employed",
      "self_employed",
      "student",
      "seeking",
      "not_working",
      "unknown",
    ] as const;

    return (
      <div>
        <label className="muted-2 mb-1 block text-[0.72rem]" htmlFor={`edit-${path}`}>
          {fieldLabel(path, locale)}
        </label>
        <select
          id={`edit-${path}`}
          autoFocus
          className="field py-1.5 text-[0.9rem]"
          value={typeof value === "string" ? value : "unknown"}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && onDone()}
        >
          {statuses.map((status) => (
            <option key={status} value={status}>
              {status === "unknown"
                ? `${fieldLabel(path, locale)}: —`
                : fieldDisplay(path, status, profile, locale)}
            </option>
          ))}
        </select>
      </div>
    );
  }

  const isNumber = typeof value === "number" || path.endsWith("Usd");
  const isDate = path === "arrivalDate";

  return (
    <div>
      <label className="muted-2 mb-1 block text-[0.72rem]" htmlFor={`edit-${path}`}>
        {fieldLabel(path, locale)}
      </label>
      <input
        id={`edit-${path}`}
        autoFocus
        className="field py-1.5 text-[0.9rem]"
        type={isNumber ? "number" : isDate ? "date" : "text"}
        inputMode={isNumber ? "decimal" : undefined}
        min={isNumber ? 0 : undefined}
        step={isNumber ? "any" : undefined}
        value={value === null || value === undefined ? "" : String(value)}
        onChange={(e) =>
          onChange(
            isNumber
              ? e.target.value === ""
                ? null
                : Number(e.target.value)
              : e.target.value || null,
          )
        }
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === "Escape") onDone();
        }}
      />
    </div>
  );
}
