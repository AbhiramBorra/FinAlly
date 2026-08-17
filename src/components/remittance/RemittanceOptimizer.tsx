"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import type { RemittanceComparison, RemittanceConstraints } from "@/lib/types";
import { api, useApp } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { Overlay } from "@/components/ui/Overlay";
import { clsx } from "@/lib/cx";

type Corridor = {
  country: string;
  currency: string;
  symbol: string;
  flag: string;
  payouts: Array<"bank_deposit" | "cash_pickup" | "mobile_wallet">;
};

type CompareResponse = {
  comparison: RemittanceComparison;
  interpretation: string | null;
  parseEngine: "featherless" | "local" | null;
  explanation: { text: string; engine: "featherless" | "local" } | null;
};

const SPEEDS = [
  { key: "any", days: null },
  { key: "instant", days: 0 },
  { key: "oneDay", days: 1 },
  { key: "threeDays", days: 3 },
] as const;

export function RemittanceOptimizer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const { profile } = useApp();

  const [corridors, setCorridors] = useState<Corridor[]>([]);
  const [amount, setAmount] = useState<number>(profile?.remittance.monthlyAmountUsd ?? 1000);
  const [country, setCountry] = useState<string>(profile?.remittance.destinationCountry ?? "India");
  const [maxFee, setMaxFee] = useState<string>("");
  const [minReceive, setMinReceive] = useState<string>("");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]["key"]>("any");
  const [payout, setPayout] = useState<RemittanceConstraints["payoutMethod"]>("any");

  const [nl, setNl] = useState("");
  const [result, setResult] = useState<CompareResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    api<{ corridors: Corridor[] }>("/api/remittance")
      .then((d) => {
        setCorridors(d.corridors);
        setCountry((current) =>
          d.corridors.some((item) => item.country === current) ? current : "India",
        );
      })
      .catch(() => setCorridors([]));
  }, [open]);

  const corridor = corridors.find((c) => c.country === country);
  const symbol = corridor?.symbol ?? "";

  const selectCountry = (nextCountry: string) => {
    setCountry(nextCountry);
    setMinReceive("");
    setResult(null);
  };

  const run = useCallback(
    async (payload: Record<string, unknown>) => {
      setLoading(true);
      setError(null);
      try {
        const data = await api<CompareResponse>("/api/remittance", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setResult(data);
        if (data.comparison?.constraints) {
          setAmount(data.comparison.constraints.amountUsd);
          setCountry(data.comparison.constraints.destinationCountry);
          setMaxFee(
            data.comparison.constraints.maxFeeUsd !== null
              ? String(data.comparison.constraints.maxFeeUsd)
              : "",
          );
          setMinReceive(
            data.comparison.constraints.minRecipientAmount !== null
              ? String(data.comparison.constraints.minRecipientAmount)
              : "",
          );
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const compare = () =>
    run({
      constraints: {
        amountUsd: amount,
        destinationCountry: country,
        destinationCurrency: corridor?.currency ?? "INR",
        maxFeeUsd: maxFee ? Number(maxFee) : null,
        maxDeliveryDays: SPEEDS.find((s) => s.key === speed)?.days ?? null,
        minRecipientAmount: minReceive ? Number(minReceive) : null,
        payoutMethod: payout,
        note: null,
      },
      explain: true,
    });

  const explain = async () => {
    if (!result) return;
    setExplaining(true);
    try {
      const data = await api<CompareResponse>("/api/remittance", {
        method: "POST",
        body: JSON.stringify({ constraints: result.comparison.constraints, explain: true }),
      });
      setResult(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExplaining(false);
    }
  };

  const fmt = (n: number) => `${symbol}${Math.round(n).toLocaleString()}`;

  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={t("remit.title")}
      subtitle={t("remit.subtitle")}
      side="center"
      width="max-w-3xl"
    >
      <div className="px-6 py-6">
        {/* Natural language entry — the AI reasoning showcase */}
        <Card quiet className="p-4">
          <label htmlFor="nl" className="muted-2 mb-2 block text-[0.75rem] font-medium">
            {t("remit.naturalLanguage")}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="nl"
              className="field"
              value={nl}
              placeholder={t("remit.naturalPlaceholder")}
              onChange={(e) => setNl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && nl.trim() && run({ text: nl.trim(), explain: true })}
            />
            <Button
              onClick={() => nl.trim() && run({ text: nl.trim(), explain: true })}
              disabled={!nl.trim()}
              loading={loading}
              className="shrink-0"
            >
              {t("remit.compare")}
            </Button>
          </div>
          {result?.interpretation && (
            <p className="mt-3 flex items-start gap-2 text-[0.82rem] leading-relaxed">
              <span aria-hidden>🧠</span>
              <span>
                <span className="muted-2">
                  {result.parseEngine === "featherless" ? "Featherless Qwen" : "Rule engine"} →{" "}
                </span>
                {result.interpretation}
              </span>
            </p>
          )}
        </Card>

        {/* Structured controls */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="amt" className="muted-2 mb-1.5 block text-[0.75rem] font-medium">
              {t("remit.amount")}
            </label>
            <div className="flex items-center gap-2">
              <span className="muted text-[1.05rem]">$</span>
              <input
                id="amt"
                className="field"
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </div>
          </div>

          <div>
            <label htmlFor="dest" className="muted-2 mb-1.5 block text-[0.75rem] font-medium">
              {t("remit.destination")}
            </label>
            <DestinationPicker
              id="dest"
              label={t("remit.destination")}
              corridors={corridors}
              value={country}
              onChange={selectCountry}
            />
          </div>

          <div>
            <label htmlFor="fee" className="muted-2 mb-1.5 block text-[0.75rem] font-medium">
              {t("remit.maxFee")}
            </label>
            <div className="flex items-center gap-2">
              <span className="muted text-[1.05rem]">$</span>
              <input
                id="fee"
                className="field"
                type="number"
                min={0}
                placeholder="—"
                value={maxFee}
                onChange={(e) => setMaxFee(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="min" className="muted-2 mb-1.5 block text-[0.75rem] font-medium">
              {t("remit.minReceive")}
            </label>
            <div className="flex items-center gap-2">
              <span className="muted text-[1.05rem]">{symbol}</span>
              <input
                id="min"
                className="field"
                type="number"
                min={0}
                placeholder="—"
                value={minReceive}
                onChange={(e) => setMinReceive(e.target.value)}
              />
            </div>
          </div>

          <div>
            <span className="muted-2 mb-1.5 block text-[0.75rem] font-medium">
              {t("remit.speed")}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SPEEDS.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSpeed(s.key)}
                  className={clsx(
                    "rounded-full px-3 py-1.5 text-[0.8rem] transition-colors",
                    speed === s.key
                      ? "bg-[var(--color-accent)] text-white"
                      : "border border-[var(--color-line)] hover:bg-black/[0.04] dark:hover:bg-white/[0.07]",
                  )}
                >
                  {s.key === "any"
                    ? t("remit.noRush")
                    : s.key === "instant"
                      ? t("remit.instant")
                      : s.key === "oneDay"
                        ? t("remit.oneDay")
                        : t("remit.threeDays")}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="payout" className="muted-2 mb-1.5 block text-[0.75rem] font-medium">
              {t("remit.payout")}
            </label>
            <select
              id="payout"
              className="field"
              value={payout}
              onChange={(e) => setPayout(e.target.value as RemittanceConstraints["payoutMethod"])}
            >
              <option value="any">{t("remit.any")}</option>
              <option value="bank_deposit">Bank deposit</option>
              <option value="cash_pickup">Cash pickup</option>
              <option value="mobile_wallet">Mobile wallet</option>
            </select>
          </div>
        </div>

        <Button size="lg" className="mt-5 w-full" onClick={compare} loading={loading}>
          {loading ? t("remit.comparing") : t("remit.compare")}
        </Button>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-[var(--color-rose-soft)] px-4 py-3 text-[0.85rem] text-[var(--color-rose)] dark:bg-[#9b3d3d]/20 dark:text-[#e29a9a]"
          >
            {error}
          </p>
        )}

        {result && <Results result={result} fmt={fmt} onExplain={explain} explaining={explaining} />}
      </div>
    </Overlay>
  );
}

function DestinationPicker({
  id,
  label,
  corridors,
  value,
  onChange,
}: {
  id: string;
  label: string;
  corridors: Corridor[];
  value: string;
  onChange: (country: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const selected = corridors.find((corridor) => corridor.country === value);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeOnEscape, true);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape, true);
    };
  }, [open]);

  const options = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    if (!search) return corridors;
    return corridors.filter(
      (corridor) =>
        corridor.country.toLocaleLowerCase().includes(search) ||
        corridor.currency.toLocaleLowerCase().includes(search),
    );
  }, [corridors, query]);

  const choose = (country: string) => {
    onChange(country);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-options`}
        disabled={corridors.length === 0}
        onClick={() => setOpen((current) => !current)}
        className="field flex w-full items-center gap-2 text-start disabled:cursor-wait disabled:opacity-60"
      >
        <span aria-hidden className="text-[1.05rem]">
          {selected?.flag ?? "🌍"}
        </span>
        <span className="min-w-0 flex-1 truncate">
          {selected ? `${selected.country} (${selected.currency})` : value}
        </span>
        <ChevronDown
          aria-hidden
          className={clsx("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div
          className="surface absolute start-0 z-50 mt-2 w-full min-w-[18rem] overflow-hidden rounded-2xl p-1"
          style={{ boxShadow: "var(--shadow-lift)" }}
        >
          <div className="relative p-1.5">
            <Search
              aria-hidden
              className="muted-2 pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2"
            />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`${label}…`}
              aria-label={label}
              className="field py-2 ps-9 text-[0.85rem]"
            />
          </div>

          <ul
            id={`${id}-options`}
            role="listbox"
            aria-label={label}
            className="thin-scroll max-h-64 overflow-y-auto"
          >
            {options.map((corridor) => {
              const active = corridor.country === value;
              return (
                <li key={corridor.country}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => choose(corridor.country)}
                    className={clsx(
                      "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start text-[0.875rem] transition-colors",
                      active
                        ? "bg-[var(--color-accent-soft)] dark:bg-[#12695a]/25"
                        : "hover:bg-black/[0.04] dark:hover:bg-white/[0.07]",
                    )}
                  >
                    <span aria-hidden className="text-[1.05rem]">
                      {corridor.flag}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{corridor.country}</span>
                    <span className="muted-2 text-[0.72rem]">{corridor.currency}</span>
                    {active && (
                      <Check
                        aria-hidden
                        className="h-4 w-4 text-[var(--color-accent)] dark:text-[#8fd6c4]"
                      />
                    )}
                  </button>
                </li>
              );
            })}
            {options.length === 0 && (
              <li className="muted-2 px-3 py-5 text-center text-[0.8rem]">—</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

function Results({
  result,
  fmt,
  onExplain,
  explaining,
}: {
  result: CompareResponse;
  fmt: (n: number) => string;
  onExplain: () => void;
  explaining: boolean;
}) {
  const { t } = useI18n();
  const { comparison } = result;
  const best = comparison.best;

  return (
    <div className="mt-7">
      {/* Data provenance — always visible, never buried */}
      <div className="surface-quiet mb-5 rounded-2xl px-4 py-3.5">
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <Badge tone="accent">Wise Comparison API</Badge>
          <Badge tone={comparison.rateSource.kind === "live" ? "accent" : "neutral"}>
            {t("remit.midMarket")}: {comparison.midMarketRate.toFixed(4)} —{" "}
            {comparison.rateSource.label}
          </Badge>
        </div>
        <p className="muted-2 text-[0.72rem] leading-relaxed">
          Current estimates for bank-transfer pay-in and payout. Provider data is collected by Wise
          roughly hourly; taxes are shown only when the comparison response itemizes them.
        </p>
      </div>

      {result.explanation ? (
        <Card className="mb-5 p-5">
          <div className="mb-2 flex items-center gap-2">
            <span aria-hidden>💡</span>
            <Badge tone={result.explanation.engine === "featherless" ? "accent" : "neutral"}>
              {result.explanation.engine === "featherless"
                ? t("common.poweredByFeatherless")
                : t("common.offlineEngine")}
            </Badge>
          </div>
          <p className="text-[0.95rem] leading-relaxed">{result.explanation.text}</p>
        </Card>
      ) : (
        <Button variant="secondary" className="mb-5" onClick={onExplain} loading={explaining}>
          {explaining ? t("remit.explaining") : t("remit.explain")}
        </Button>
      )}

      <ul className="grid gap-2.5">
        {comparison.quotes.map((q) => {
          const isBest = best?.providerId === q.providerId;
          const isCheapest = comparison.cheapestFee?.providerId === q.providerId;
          const isFastest = comparison.fastest?.providerId === q.providerId;
          return (
            <li key={q.providerId}>
              <Card
                className={clsx(
                  "p-4 transition-all",
                  isBest && "ring-2 ring-[var(--color-accent)]",
                  !q.meetsConstraints && "opacity-60",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[0.975rem] font-medium">{q.providerName}</span>
                      <Badge tone="accent">current estimate</Badge>
                      {isBest && <Badge tone="accent">★ {t("remit.best")}</Badge>}
                      {isCheapest && !isBest && <Badge tone="neutral">{t("remit.cheapest")}</Badge>}
                      {isFastest && !isBest && <Badge tone="neutral">{t("remit.fastest")}</Badge>}
                    </div>
                    <div className="muted-2 mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[0.78rem] tabular-nums">
                      <span>
                        {t("remit.fee")}: ${q.feeUsd.toFixed(2)}
                      </span>
                      <span title={q.feeDisclosure}>
                        Tax: {q.taxAmountUsd === null ? "not itemized" : `$${q.taxAmountUsd.toFixed(2)}`}
                      </span>
                      <span>
                        {t("remit.rate")}: {q.fxRate.toFixed(4)}
                      </span>
                      <span
                        className={clsx(
                          q.fxMarkupPct > 1.5 && "text-[var(--color-rose)] dark:text-[#e29a9a]",
                        )}
                      >
                        −{q.fxMarkupPct}% {t("remit.markup")}
                      </span>
                      <span>
                        {t("remit.delivery")}: {q.deliveryLabel}
                      </span>
                      {q.collectedAt && (
                        <span>
                          Collected {new Date(q.collectedAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                    {!q.meetsConstraints && q.constraintFailures.length > 0 && (
                      <p className="mt-1.5 text-[0.75rem] text-[var(--color-rose)] dark:text-[#e29a9a]">
                        {t("remit.constraintFail")}: {q.constraintFailures.join("; ")}
                      </p>
                    )}
                  </div>

                  <div className="text-end">
                    <p className="muted-2 text-[0.7rem]">{t("remit.recipientGets")}</p>
                    <p
                      className={clsx(
                        "font-display text-[1.5rem] leading-tight tabular-nums",
                        isBest && "text-[var(--color-accent)] dark:text-[#8fd6c4]",
                      )}
                    >
                      {fmt(q.recipientAmount)}
                    </p>
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
