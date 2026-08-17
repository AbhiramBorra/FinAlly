import type {
  RemittanceComparison,
  RemittanceConstraints,
  RemittanceQuote,
} from "@/lib/types";
import { findCorridor } from "./corridors";
import { fetchWiseComparison } from "./wise";

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Compare providers on the metric that actually matters: how much money the
 * recipient ends up with. Fee is only one input — the exchange-rate markup is
 * usually the larger cost and is invisible on most marketing pages.
 */
export async function compareProviders(
  constraints: RemittanceConstraints,
): Promise<RemittanceComparison> {
  const live = await fetchWiseComparison({
    sourceCurrency: "USD",
    targetCurrency: constraints.destinationCurrency,
    sendAmount: constraints.amountUsd,
  });
  const midMarketRate =
    live.mid_market_rate ?? Math.max(...live.providers.map((provider) => provider.exchange_rate));
  const source = {
    kind: "live" as const,
    label: "Current bank-transfer estimates via Wise Comparison API",
    asOf: live.fetched_at,
  };

  const quotes: RemittanceQuote[] = live.providers
    .map((provider) => {
      const recipientAmount = provider.final_payout;
      const midMarketValue = constraints.amountUsd * midMarketRate;
      const totalCostUsd = Math.max((midMarketValue - recipientAmount) / midMarketRate, 0);
      const deliveryHours = provider.estimated_delivery_hours ?? 24 * 365;

      const failures: string[] = [];
      if (constraints.maxFeeUsd !== null && provider.fee.total_fee > constraints.maxFeeUsd)
        failures.push(
          `fee $${provider.fee.total_fee.toFixed(2)} exceeds your $${constraints.maxFeeUsd} limit`,
        );
      if (
        constraints.maxDeliveryDays !== null &&
        deliveryHours > constraints.maxDeliveryDays * 24
      )
        failures.push(
          provider.estimated_delivery_hours === null
            ? "provider did not supply a delivery estimate"
            : `takes ${provider.estimated_delivery_time}, later than your deadline`,
        );
      if (constraints.minRecipientAmount !== null && recipientAmount < constraints.minRecipientAmount)
        failures.push(
          `delivers ${Math.round(recipientAmount).toLocaleString()} — below your ${Math.round(
            constraints.minRecipientAmount,
          ).toLocaleString()} target`,
        );
      if (constraints.payoutMethod !== "any" && constraints.payoutMethod !== "bank_deposit")
        failures.push("Wise comparison estimates currently cover bank deposits only");

      return {
        providerId: provider.provider_id,
        providerName: provider.provider_name,
        dataSource: "live" as const,
        feeUsd: round2(provider.fee.total_fee),
        taxAmountUsd: provider.fee.tax_amount,
        feeDisclosure: provider.fee.tax_disclosure,
        collectedAt: provider.data_collected_at,
        fxRate: provider.exchange_rate,
        fxMarkupPct: round2(provider.markup_percent),
        recipientAmount: round2(recipientAmount),
        deliveryHours,
        deliveryLabel: provider.estimated_delivery_time,
        payoutMethods: ["bank_deposit" as const],
        totalCostUsd: round2(totalCostUsd),
        meetsConstraints: failures.length === 0,
        constraintFailures: failures,
      };
    })
    .sort((a, b) => b.recipientAmount - a.recipientAmount || a.feeUsd - b.feeUsd);

  const eligible = quotes.filter((q) => q.meetsConstraints);
  const best = eligible[0] ?? null;
  const cheapestFee =
    [...quotes].sort((a, b) => a.feeUsd - b.feeUsd || b.recipientAmount - a.recipientAmount)[0] ??
    null;
  const fastest =
    [...quotes].sort((a, b) => a.deliveryHours - b.deliveryHours || b.recipientAmount - a.recipientAmount)[0] ??
    null;

  return {
    constraints,
    midMarketRate,
    rateSource: source,
    quotes,
    best,
    cheapestFee,
    fastest,
    deltaVsCheapestFee:
      best && cheapestFee ? Math.round((best.recipientAmount - cheapestFee.recipientAmount) * 100) / 100 : 0,
  };
}

/** Build a constraint object from a profile-shaped input, filling sane defaults. */
export function defaultConstraints(
  amountUsd: number,
  country: string,
): RemittanceConstraints | null {
  const corridor = findCorridor(country);
  if (!corridor) return null;
  return {
    amountUsd,
    destinationCountry: corridor.country,
    destinationCurrency: corridor.currency,
    maxFeeUsd: null,
    maxDeliveryDays: null,
    minRecipientAmount: null,
    payoutMethod: "any",
    note: null,
  };
}
