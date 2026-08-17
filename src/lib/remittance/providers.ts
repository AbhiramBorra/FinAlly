import type { RemittanceQuote } from "@/lib/types";

/**
 * Provider abstraction.
 *
 * IMPORTANT: the demo layer below returns clearly-labelled SYNTHETIC pricing.
 * These are fictional providers ("Demo Provider A"…) precisely so that no real
 * company's fees or rates are ever misrepresented. Every quote carries
 * `dataSource: "demo"`, and the UI renders that badge next to every number.
 *
 * To plug in a real API, implement RemittanceProvider and register it in
 * PROVIDERS; return `dataSource: "live"` and the rest of the app works
 * unchanged.
 */

export type QuoteRequest = {
  amountUsd: number;
  destinationCurrency: string;
  midMarketRate: number;
};

export type RawQuote = Omit<
  RemittanceQuote,
  "recipientAmount" | "fxMarkupPct" | "totalCostUsd" | "meetsConstraints" | "constraintFailures"
>;

export interface RemittanceProvider {
  id: string;
  name: string;
  quote(req: QuoteRequest): Promise<RawQuote | null>;
}

type DemoSpec = {
  id: string;
  name: string;
  /** Flat fee, or a percentage of the send amount, or both. */
  flatFeeUsd: number;
  pctFee: number;
  /** How far below mid-market the provider's FX rate sits, as a fraction. */
  markup: number;
  deliveryHours: number;
  deliveryLabel: string;
  payoutMethods: Array<"bank_deposit" | "cash_pickup" | "mobile_wallet">;
  /** Fee waived above this amount, if set. */
  freeAbove?: number;
};

/**
 * The spreads below are designed to teach the core lesson of the feature:
 * the lowest advertised fee is frequently NOT the best deal, because the
 * exchange-rate markup dwarfs the fee.
 */
const DEMO_SPECS: DemoSpec[] = [
  {
    id: "demo-a",
    name: "Demo Provider A",
    flatFeeUsd: 4.99,
    pctFee: 0,
    markup: 0.0035,
    deliveryHours: 24,
    deliveryLabel: "next day",
    payoutMethods: ["bank_deposit", "cash_pickup"],
  },
  {
    id: "demo-b",
    name: "Demo Provider B",
    flatFeeUsd: 0,
    pctFee: 0,
    markup: 0.022,
    deliveryHours: 72,
    deliveryLabel: "2–3 business days",
    payoutMethods: ["bank_deposit"],
  },
  {
    id: "demo-c",
    name: "Demo Provider C",
    flatFeeUsd: 7.99,
    pctFee: 0,
    markup: 0.0015,
    deliveryHours: 1,
    deliveryLabel: "minutes",
    payoutMethods: ["bank_deposit", "cash_pickup", "mobile_wallet"],
  },
  {
    id: "demo-d",
    name: "Demo Provider D",
    flatFeeUsd: 0,
    pctFee: 0.009,
    markup: 0.0009,
    deliveryHours: 48,
    deliveryLabel: "1–2 business days",
    payoutMethods: ["bank_deposit", "mobile_wallet"],
    freeAbove: 5000,
  },
  {
    id: "demo-e",
    name: "Demo Bank Wire",
    flatFeeUsd: 35,
    pctFee: 0,
    markup: 0.031,
    deliveryHours: 96,
    deliveryLabel: "3–5 business days",
    payoutMethods: ["bank_deposit"],
  },
];

class DemoProvider implements RemittanceProvider {
  constructor(private spec: DemoSpec) {}
  get id() {
    return this.spec.id;
  }
  get name() {
    return this.spec.name;
  }
  async quote({ amountUsd, midMarketRate }: QuoteRequest): Promise<RawQuote | null> {
    const s = this.spec;
    const waived = s.freeAbove !== undefined && amountUsd >= s.freeAbove;
    const fee = waived ? 0 : round2(s.flatFeeUsd + amountUsd * s.pctFee);
    return {
      providerId: s.id,
      providerName: s.name,
      dataSource: "demo",
      feeUsd: fee,
      taxAmountUsd: null,
      feeDisclosure: "Synthetic demo quote; taxes are not represented.",
      collectedAt: null,
      fxRate: midMarketRate * (1 - s.markup),
      deliveryHours: s.deliveryHours,
      deliveryLabel: s.deliveryLabel,
      payoutMethods: s.payoutMethods,
    };
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export const PROVIDERS: RemittanceProvider[] = DEMO_SPECS.map((s) => new DemoProvider(s));

export const usingLiveProviderData = () => PROVIDERS.some((p) => p.id.startsWith("live-"));
