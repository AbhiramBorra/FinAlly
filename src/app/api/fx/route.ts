import { ensureUser } from "@/lib/db/repo";
import { findHomeCurrency } from "@/lib/currency/countries";
import { getMidMarketRate } from "@/lib/remittance/fx";
import { safeHandler, userIdFrom } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return safeHandler(async () => {
    const user = ensureUser(userIdFrom(req));
    const country = user.profile.countryOfOrigin ?? user.profile.remittance.destinationCountry;
    const home = findHomeCurrency(country);

    if (!country) {
      return {
        available: false,
        reason: "home_country_missing",
        message: "Add your home country to see its exchange rate against the U.S. dollar.",
      };
    }
    if (!home) {
      return {
        available: false,
        reason: "currency_not_supported",
        country,
        message: `A USD exchange rate is not available for ${country} yet.`,
      };
    }

    const amountParam = Number(new URL(req.url).searchParams.get("amount") ?? 1);
    const amountUsd = Number.isFinite(amountParam)
      ? Math.min(Math.max(amountParam, 0.01), 1_000_000)
      : 1;
    const result = await getMidMarketRate(home.currency);

    // The dashboard is intentionally live-only. The remittance comparison flow
    // can still use its clearly-labelled pinned fallback, but the primary rate
    // card must never make a demo number look current.
    if (home.currency !== "USD" && result.source.kind !== "live") {
      const configured = Boolean(process.env.CURRENCYLAYER_API_KEY?.trim());
      return {
        available: false,
        reason: configured ? "currencylayer_unavailable" : "currencylayer_not_configured",
        configured,
        country: home.country,
        currency: home.currency,
        symbol: home.symbol,
        flag: home.flag,
        message: configured
          ? "Currencylayer did not return a current rate. Try again shortly."
          : "Add CURRENCYLAYER_API_KEY to .env.local and restart the app to show live rates.",
      };
    }

    return {
      available: true,
      country: home.country,
      currency: home.currency,
      symbol: home.symbol,
      flag: home.flag,
      amountUsd,
      convertedAmount: amountUsd * result.rate,
      rate: result.rate,
      source: result.source,
    };
  }, "fx.home");
}
