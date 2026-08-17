import { z } from "zod";

const FeeSchema = z.object({
  service_fee: z.number().nonnegative(),
  tax_amount: z.number().nonnegative().nullable(),
  total_fee: z.number().nonnegative(),
  tax_disclosure: z.string(),
});

const ProviderSchema = z.object({
  rank: z.number().int().positive(),
  provider_id: z.string(),
  provider_name: z.string(),
  provider_type: z.string(),
  exchange_rate: z.number().positive(),
  markup_percent: z.number().nonnegative(),
  fee: FeeSchema,
  final_payout: z.number().nonnegative(),
  estimated_delivery_time: z.string(),
  estimated_delivery_hours: z.number().int().positive().nullable(),
  data_collected_at: z.string().datetime(),
  source_country: z.string().nullable(),
  target_country: z.string().nullable(),
  is_mid_market_rate: z.boolean(),
});

const ComparisonSchema = z.object({
  source_currency: z.string(),
  target_currency: z.string(),
  send_amount: z.number().positive(),
  mid_market_rate: z.number().positive().nullable(),
  fetched_at: z.string().datetime(),
  source: z.literal("wise_comparison_v4"),
  providers: z.array(ProviderSchema),
});

export type WiseComparison = z.infer<typeof ComparisonSchema>;

export class WiseComparisonUnavailable extends Error {
  constructor(message = "Live money-transfer estimates are temporarily unavailable.") {
    super(message);
    this.name = "WiseComparisonUnavailable";
  }
}

export async function fetchWiseComparison({
  sourceCurrency,
  targetCurrency,
  sendAmount,
}: {
  sourceCurrency: string;
  targetCurrency: string;
  sendAmount: number;
}): Promise<WiseComparison> {
  const baseUrl = (
    process.env.WISE_COMPARISON_SERVICE_URL ??
    "http://127.0.0.1:8001/api/v1/remittance/comparison"
  ).replace(/\/$/, "");
  const url = new URL(baseUrl);
  url.searchParams.set("source_currency", sourceCurrency.toUpperCase());
  url.searchParams.set("target_currency", targetCurrency.toUpperCase());
  url.searchParams.set("send_amount", String(sendAmount));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => null)) as { detail?: string } | null;
    if (!response.ok) {
      throw new WiseComparisonUnavailable(
        payload?.detail ?? "Live money-transfer estimates are temporarily unavailable.",
      );
    }

    const parsed = ComparisonSchema.safeParse(payload);
    if (!parsed.success) {
      throw new WiseComparisonUnavailable("The comparison service returned an unexpected response.");
    }
    return parsed.data;
  } catch (error) {
    if (error instanceof WiseComparisonUnavailable) throw error;
    throw new WiseComparisonUnavailable();
  } finally {
    clearTimeout(timeout);
  }
}
