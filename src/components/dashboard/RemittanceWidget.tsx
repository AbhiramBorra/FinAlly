"use client";

import { useEffect, useState } from "react";
import type { FinancialProfile, RemittanceComparison } from "@/lib/types";
import { api } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Skeleton } from "@/components/ui/primitives";

/** Compact "best today" summary. Full comparison lives in the optimizer. */
export function RemittanceWidget({
  profile,
  onOpen,
}: {
  profile: FinancialProfile;
  onOpen: () => void;
}) {
  const { t } = useI18n();
  const [comparison, setComparison] = useState<RemittanceComparison | null>(null);
  const [failed, setFailed] = useState(false);

  const amount = profile.remittance.monthlyAmountUsd;
  const country = profile.remittance.destinationCountry;

  useEffect(() => {
    if (!amount || !country) return;
    let cancelled = false;
    api<{ comparison: RemittanceComparison }>("/api/remittance", {
      method: "POST",
      body: JSON.stringify({
        constraints: {
          amountUsd: amount,
          destinationCountry: country,
          destinationCurrency: "USD",
          maxFeeUsd: null,
          maxDeliveryDays: null,
          minRecipientAmount: null,
          payoutMethod: "any",
          note: null,
        },
      }),
    })
      .then((d) => !cancelled && setComparison(d.comparison))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [amount, country]);

  if (!amount || !country) return null;

  const best = comparison?.best ?? comparison?.quotes[0] ?? null;

  return (
    <div>
      <div className="mb-4 flex items-baseline gap-2">
        <span className="font-display text-[1.6rem] tabular-nums">
          ${amount.toLocaleString()}
        </span>
        <span className="muted-2 text-[0.85rem]">→ {country}</span>
      </div>

      {failed ? (
        <p className="muted-2 text-[0.82rem] leading-relaxed">
          Live provider comparison unavailable right now.
        </p>
      ) : !best ? (
        <div className="grid gap-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-40" />
        </div>
      ) : (
        <>
          <p className="muted-2 text-[0.72rem]">{t("dash.bestToday")}</p>
          <p className="mt-0.5 text-[0.9rem] font-medium">{best.providerName}</p>
          <p className="muted-2 mt-3 text-[0.72rem]">{t("dash.recipientReceives")}</p>
          <p className="font-display text-[2rem] leading-tight tabular-nums text-[var(--color-accent)] dark:text-[#8fd6c4]">
            {Math.round(best.recipientAmount).toLocaleString()}
          </p>
          <div className="muted-2 mt-1 flex flex-wrap gap-x-3 text-[0.72rem] tabular-nums">
            <span>fee ${best.feeUsd.toFixed(2)}</span>
            <span>−{best.fxMarkupPct}% vs mid-market</span>
            <span>{best.deliveryLabel}</span>
          </div>
          <Badge tone="amber" className="mt-3">
            {t("remit.demoData")}
          </Badge>
        </>
      )}

      <Button variant="secondary" size="sm" className="mt-4 w-full" onClick={onOpen}>
        {t("dash.compare")}
      </Button>
    </div>
  );
}
