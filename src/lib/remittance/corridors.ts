/**
 * Destination corridors available to the remittance optimizer.
 *
 * Wise comparisons are currency-based, so euro-area countries intentionally
 * share EUR while remaining separate, searchable destinations in the UI.
 */
export type Corridor = {
  country: string;
  currency: string;
  symbol: string;
  flag: string;
  /** Optional pinned fallback. Live Wise/Currencylayer data is preferred. */
  snapshotRate?: number;
  payouts: Array<"bank_deposit" | "cash_pickup" | "mobile_wallet">;
};

type CorridorSeed = Omit<Corridor, "payouts"> & {
  payouts?: Corridor["payouts"];
};

const BANK_DEPOSIT: Corridor["payouts"] = ["bank_deposit"];

const seed = ({ payouts = BANK_DEPOSIT, ...corridor }: CorridorSeed): Corridor => ({
  ...corridor,
  payouts,
});

export const CORRIDORS: Corridor[] = [
  seed({ country: "Argentina", currency: "ARS", symbol: "$", flag: "🇦🇷" }),
  seed({ country: "Australia", currency: "AUD", symbol: "A$", flag: "🇦🇺" }),
  seed({ country: "Austria", currency: "EUR", symbol: "€", flag: "🇦🇹" }),
  seed({ country: "Bangladesh", currency: "BDT", symbol: "৳", flag: "🇧🇩" }),
  seed({ country: "Belgium", currency: "EUR", symbol: "€", flag: "🇧🇪" }),
  seed({ country: "Brazil", currency: "BRL", symbol: "R$", flag: "🇧🇷", snapshotRate: 5.1 }),
  seed({ country: "Bulgaria", currency: "EUR", symbol: "€", flag: "🇧🇬" }),
  seed({ country: "Canada", currency: "CAD", symbol: "C$", flag: "🇨🇦" }),
  seed({ country: "Chile", currency: "CLP", symbol: "CLP$", flag: "🇨🇱" }),
  seed({ country: "China", currency: "CNY", symbol: "¥", flag: "🇨🇳" }),
  seed({ country: "Colombia", currency: "COP", symbol: "COL$", flag: "🇨🇴", snapshotRate: 3950, payouts: ["bank_deposit", "cash_pickup"] }),
  seed({ country: "Costa Rica", currency: "CRC", symbol: "₡", flag: "🇨🇷" }),
  seed({ country: "Croatia", currency: "EUR", symbol: "€", flag: "🇭🇷" }),
  seed({ country: "Cyprus", currency: "EUR", symbol: "€", flag: "🇨🇾" }),
  seed({ country: "Czechia", currency: "CZK", symbol: "Kč", flag: "🇨🇿" }),
  seed({ country: "Denmark", currency: "DKK", symbol: "kr", flag: "🇩🇰" }),
  seed({ country: "Egypt", currency: "EGP", symbol: "E£", flag: "🇪🇬" }),
  seed({ country: "Estonia", currency: "EUR", symbol: "€", flag: "🇪🇪" }),
  seed({ country: "Finland", currency: "EUR", symbol: "€", flag: "🇫🇮" }),
  seed({ country: "France", currency: "EUR", symbol: "€", flag: "🇫🇷" }),
  seed({ country: "Georgia", currency: "GEL", symbol: "₾", flag: "🇬🇪" }),
  seed({ country: "Germany", currency: "EUR", symbol: "€", flag: "🇩🇪" }),
  seed({ country: "Ghana", currency: "GHS", symbol: "₵", flag: "🇬🇭" }),
  seed({ country: "Greece", currency: "EUR", symbol: "€", flag: "🇬🇷" }),
  seed({ country: "Hong Kong", currency: "HKD", symbol: "HK$", flag: "🇭🇰" }),
  seed({ country: "Hungary", currency: "HUF", symbol: "Ft", flag: "🇭🇺" }),
  seed({ country: "India", currency: "INR", symbol: "₹", flag: "🇮🇳", snapshotRate: 83.2, payouts: ["bank_deposit", "cash_pickup", "mobile_wallet"] }),
  seed({ country: "Indonesia", currency: "IDR", symbol: "Rp", flag: "🇮🇩" }),
  seed({ country: "Ireland", currency: "EUR", symbol: "€", flag: "🇮🇪" }),
  seed({ country: "Israel", currency: "ILS", symbol: "₪", flag: "🇮🇱" }),
  seed({ country: "Italy", currency: "EUR", symbol: "€", flag: "🇮🇹" }),
  seed({ country: "Japan", currency: "JPY", symbol: "¥", flag: "🇯🇵" }),
  seed({ country: "Kenya", currency: "KES", symbol: "KSh", flag: "🇰🇪", snapshotRate: 129, payouts: ["bank_deposit", "mobile_wallet"] }),
  seed({ country: "Latvia", currency: "EUR", symbol: "€", flag: "🇱🇻" }),
  seed({ country: "Liechtenstein", currency: "CHF", symbol: "CHF", flag: "🇱🇮" }),
  seed({ country: "Lithuania", currency: "EUR", symbol: "€", flag: "🇱🇹" }),
  seed({ country: "Luxembourg", currency: "EUR", symbol: "€", flag: "🇱🇺" }),
  seed({ country: "Malaysia", currency: "MYR", symbol: "RM", flag: "🇲🇾" }),
  seed({ country: "Malta", currency: "EUR", symbol: "€", flag: "🇲🇹" }),
  seed({ country: "Mexico", currency: "MXN", symbol: "MX$", flag: "🇲🇽", snapshotRate: 17.1, payouts: ["bank_deposit", "cash_pickup"] }),
  seed({ country: "Morocco", currency: "MAD", symbol: "DH", flag: "🇲🇦" }),
  seed({ country: "Nepal", currency: "NPR", symbol: "रू", flag: "🇳🇵" }),
  seed({ country: "Netherlands", currency: "EUR", symbol: "€", flag: "🇳🇱" }),
  seed({ country: "New Zealand", currency: "NZD", symbol: "NZ$", flag: "🇳🇿" }),
  seed({ country: "Nigeria", currency: "NGN", symbol: "₦", flag: "🇳🇬", snapshotRate: 1480, payouts: ["bank_deposit", "mobile_wallet"] }),
  seed({ country: "Norway", currency: "NOK", symbol: "kr", flag: "🇳🇴" }),
  seed({ country: "Pakistan", currency: "PKR", symbol: "₨", flag: "🇵🇰" }),
  seed({ country: "Philippines", currency: "PHP", symbol: "₱", flag: "🇵🇭", snapshotRate: 56.4, payouts: ["bank_deposit", "cash_pickup", "mobile_wallet"] }),
  seed({ country: "Poland", currency: "PLN", symbol: "zł", flag: "🇵🇱" }),
  seed({ country: "Portugal", currency: "EUR", symbol: "€", flag: "🇵🇹" }),
  seed({ country: "Romania", currency: "RON", symbol: "lei", flag: "🇷🇴" }),
  seed({ country: "Singapore", currency: "SGD", symbol: "S$", flag: "🇸🇬" }),
  seed({ country: "Slovakia", currency: "EUR", symbol: "€", flag: "🇸🇰" }),
  seed({ country: "Slovenia", currency: "EUR", symbol: "€", flag: "🇸🇮" }),
  seed({ country: "South Africa", currency: "ZAR", symbol: "R", flag: "🇿🇦" }),
  seed({ country: "South Korea", currency: "KRW", symbol: "₩", flag: "🇰🇷" }),
  seed({ country: "Spain", currency: "EUR", symbol: "€", flag: "🇪🇸" }),
  seed({ country: "Sri Lanka", currency: "LKR", symbol: "Rs", flag: "🇱🇰" }),
  seed({ country: "Sweden", currency: "SEK", symbol: "kr", flag: "🇸🇪" }),
  seed({ country: "Switzerland", currency: "CHF", symbol: "CHF", flag: "🇨🇭" }),
  seed({ country: "Tanzania", currency: "TZS", symbol: "TSh", flag: "🇹🇿" }),
  seed({ country: "Thailand", currency: "THB", symbol: "฿", flag: "🇹🇭" }),
  seed({ country: "Türkiye", currency: "TRY", symbol: "₺", flag: "🇹🇷" }),
  seed({ country: "Uganda", currency: "UGX", symbol: "USh", flag: "🇺🇬" }),
  seed({ country: "Ukraine", currency: "UAH", symbol: "₴", flag: "🇺🇦" }),
  seed({ country: "United Arab Emirates", currency: "AED", symbol: "د.إ", flag: "🇦🇪" }),
  seed({ country: "United Kingdom", currency: "GBP", symbol: "£", flag: "🇬🇧" }),
  seed({ country: "Uruguay", currency: "UYU", symbol: "$U", flag: "🇺🇾" }),
  seed({ country: "Vietnam", currency: "VND", symbol: "₫", flag: "🇻🇳", snapshotRate: 24600, payouts: ["bank_deposit", "cash_pickup"] }),
];

const norm = (value: string) => value.trim().toLocaleLowerCase();

const ALIASES: Record<string, string> = {
  bharat: "India",
  hindustan: "India",
  méxico: "Mexico",
  mexico: "Mexico",
  filipinas: "Philippines",
  pilipinas: "Philippines",
  brasil: "Brazil",
  "czech republic": "Czechia",
  korea: "South Korea",
  "republic of korea": "South Korea",
  turkey: "Türkiye",
  "viet nam": "Vietnam",
  uae: "United Arab Emirates",
  uk: "United Kingdom",
};

export const findCorridor = (country: string | null | undefined): Corridor | null => {
  if (!country) return null;
  const canonical = ALIASES[norm(country)] ?? country;
  return CORRIDORS.find((corridor) => norm(corridor.country) === norm(canonical)) ?? null;
};

export const findCorridorByCurrency = (currency: string): Corridor | null =>
  CORRIDORS.find((corridor) => corridor.currency.toUpperCase() === currency.toUpperCase()) ?? null;
