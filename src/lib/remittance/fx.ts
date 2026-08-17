import { supportedHomeCurrencies, supportedHomeCurrencyCodes } from "@/lib/currency/countries";
import { CORRIDORS, findCorridorByCurrency } from "./corridors";

export type FxResult = {
  rate: number;
  source: { kind: "live" | "snapshot"; label: string; asOf: string };
};

type CacheEntry = { rates: Record<string, number>; asOf: string; fetchedAt: number };
let cache: CacheEntry | null = null;

// Currencylayer's free tier updates daily and has a small monthly allowance.
// One batched request every 12 hours keeps every supported home currency warm
// while using at most two requests per running server per day.
const DEFAULT_TTL_MS = 12 * 60 * 60 * 1000;

const allSupportedCurrencyCodes = () => [
  ...new Set([...CORRIDORS.map((corridor) => corridor.currency), ...supportedHomeCurrencyCodes()]),
];

function cacheTtlMs(): number {
  const configured = Number(process.env.CURRENCYLAYER_CACHE_TTL_MS);
  return Number.isFinite(configured) && configured >= 60_000 ? configured : DEFAULT_TTL_MS;
}

function snapshotFor(currency: string): FxResult {
  const code = currency.toUpperCase();
  const corridor = findCorridorByCurrency(code);
  const home = supportedHomeCurrencies().find((item) => item.currency === code);
  const rate = corridor?.snapshotRate ?? home?.snapshotRate ?? 1;
  return {
    rate,
    source: {
      kind: "snapshot",
      label:
        code === "USD"
          ? "Home currency is USD"
          : "Pinned demo snapshot — add CURRENCYLAYER_API_KEY for a live rate",
      asOf: code === "USD" ? new Date().toISOString() : "2026-01-01",
    },
  };
}

type CurrencylayerPayload = {
  success?: boolean;
  timestamp?: number;
  source?: string;
  quotes?: Record<string, number>;
  error?: { code?: number; info?: string };
};

async function refreshCurrencylayerRates(): Promise<CacheEntry | null> {
  const key = process.env.CURRENCYLAYER_API_KEY?.trim();
  if (!key) return null;

  const baseUrl = (process.env.CURRENCYLAYER_BASE_URL ?? "https://api.currencylayer.com").replace(
    /\/$/,
    "",
  );
  const url = new URL(`${baseUrl}/live`);
  url.searchParams.set("access_key", key);
  url.searchParams.set(
    "currencies",
    allSupportedCurrencyCodes()
      .filter((currency) => currency !== "USD")
      .join(","),
  );
  // USD is Currencylayer's default source currency, including on the free
  // tier; omitting `source` avoids requiring the paid source-switching feature.
  url.searchParams.set("format", "1");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as CurrencylayerPayload;
    if (payload.success !== true || payload.source !== "USD" || !payload.quotes) return null;

    const rates: Record<string, number> = { USD: 1 };
    for (const currency of allSupportedCurrencyCodes()) {
      if (currency === "USD") continue;
      const quote = payload.quotes[`USD${currency}`];
      if (typeof quote === "number" && Number.isFinite(quote) && quote > 0) {
        rates[currency] = quote;
      }
    }
    if (Object.keys(rates).length <= 1) return null;

    return {
      rates,
      asOf: payload.timestamp
        ? new Date(payload.timestamp * 1000).toISOString()
        : new Date().toISOString(),
      fetchedAt: Date.now(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * USD -> destination mid-market reference rate.
 *
 * Currencylayer is the single live source for both the dashboard currency card
 * and remittance calculations. If the key is missing, the request fails, or a
 * quote is unavailable, Landing returns a clearly labelled pinned snapshot.
 */
export async function getMidMarketRate(currency: string): Promise<FxResult> {
  const code = currency.toUpperCase();
  const snapshot = snapshotFor(code);

  if (code === "USD") return snapshot;
  if (!process.env.CURRENCYLAYER_API_KEY?.trim()) return snapshot;

  if (!cache || Date.now() - cache.fetchedAt > cacheTtlMs()) {
    const refreshed = await refreshCurrencylayerRates();
    if (!refreshed) return snapshot;
    cache = refreshed;
  }

  const rate = cache?.rates[code];
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) return snapshot;

  return {
    rate,
    source: {
      kind: "live",
      label: "Live USD reference rate via Currencylayer",
      asOf: cache?.asOf ?? new Date().toISOString(),
    },
  };
}

export const supportedCurrencies = () => allSupportedCurrencyCodes();
