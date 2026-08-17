import { findCorridor } from "@/lib/remittance/corridors";

export type HomeCurrency = {
  country: string;
  currency: string;
  symbol: string;
  flag: string;
  /** Optional fallback. Live Currencylayer data is always preferred. */
  snapshotRate?: number;
};

const HOME_CURRENCIES: HomeCurrency[] = [
  { country: "India", currency: "INR", symbol: "₹", flag: "🇮🇳", snapshotRate: 83.2 },
  { country: "Mexico", currency: "MXN", symbol: "$", flag: "🇲🇽", snapshotRate: 17.1 },
  { country: "Philippines", currency: "PHP", symbol: "₱", flag: "🇵🇭", snapshotRate: 56.4 },
  { country: "Nigeria", currency: "NGN", symbol: "₦", flag: "🇳🇬", snapshotRate: 1480 },
  { country: "Brazil", currency: "BRL", symbol: "R$", flag: "🇧🇷", snapshotRate: 5.1 },
  { country: "Vietnam", currency: "VND", symbol: "₫", flag: "🇻🇳", snapshotRate: 24600 },
  { country: "Colombia", currency: "COP", symbol: "$", flag: "🇨🇴", snapshotRate: 3950 },
  { country: "Kenya", currency: "KES", symbol: "KSh", flag: "🇰🇪", snapshotRate: 129 },
  { country: "China", currency: "CNY", symbol: "¥", flag: "🇨🇳" },
  { country: "Pakistan", currency: "PKR", symbol: "₨", flag: "🇵🇰" },
  { country: "Bangladesh", currency: "BDT", symbol: "৳", flag: "🇧🇩" },
  { country: "Ukraine", currency: "UAH", symbol: "₴", flag: "🇺🇦" },
  { country: "Venezuela", currency: "VES", symbol: "Bs.", flag: "🇻🇪" },
  { country: "Guatemala", currency: "GTQ", symbol: "Q", flag: "🇬🇹" },
  { country: "Honduras", currency: "HNL", symbol: "L", flag: "🇭🇳" },
  { country: "El Salvador", currency: "USD", symbol: "$", flag: "🇸🇻", snapshotRate: 1 },
  { country: "Peru", currency: "PEN", symbol: "S/", flag: "🇵🇪" },
  { country: "Ecuador", currency: "USD", symbol: "$", flag: "🇪🇨", snapshotRate: 1 },
  { country: "Ghana", currency: "GHS", symbol: "₵", flag: "🇬🇭" },
  { country: "Ethiopia", currency: "ETB", symbol: "Br", flag: "🇪🇹" },
  { country: "Egypt", currency: "EGP", symbol: "E£", flag: "🇪🇬" },
  { country: "Nepal", currency: "NPR", symbol: "रू", flag: "🇳🇵" },
  { country: "Sri Lanka", currency: "LKR", symbol: "Rs", flag: "🇱🇰" },
  { country: "Indonesia", currency: "IDR", symbol: "Rp", flag: "🇮🇩" },
  { country: "Thailand", currency: "THB", symbol: "฿", flag: "🇹🇭" },
  { country: "Korea", currency: "KRW", symbol: "₩", flag: "🇰🇷" },
  { country: "Japan", currency: "JPY", symbol: "¥", flag: "🇯🇵" },
  { country: "Poland", currency: "PLN", symbol: "zł", flag: "🇵🇱" },
  { country: "Romania", currency: "RON", symbol: "lei", flag: "🇷🇴" },
  { country: "Haiti", currency: "HTG", symbol: "G", flag: "🇭🇹" },
  { country: "Jamaica", currency: "JMD", symbol: "J$", flag: "🇯🇲" },
  { country: "Dominican Republic", currency: "DOP", symbol: "RD$", flag: "🇩🇴" },
  { country: "Morocco", currency: "MAD", symbol: "DH", flag: "🇲🇦" },
  { country: "Turkey", currency: "TRY", symbol: "₺", flag: "🇹🇷" },
  { country: "Iran", currency: "IRR", symbol: "﷼", flag: "🇮🇷" },
  { country: "Iraq", currency: "IQD", symbol: "ع.د", flag: "🇮🇶" },
  { country: "Afghanistan", currency: "AFN", symbol: "؋", flag: "🇦🇫" },
  { country: "Somalia", currency: "SOS", symbol: "Sh", flag: "🇸🇴" },
];

const normalise = (value: string) => value.trim().toLocaleLowerCase();

const ALIASES: Record<string, string> = {
  bharat: "India",
  hindustan: "India",
  méxico: "Mexico",
  mexico: "Mexico",
  filipinas: "Philippines",
  pilipinas: "Philippines",
  brasil: "Brazil",
  "viet nam": "Vietnam",
  "south korea": "Korea",
  "republic of korea": "Korea",
  türkiye: "Turkey",
};

export function findHomeCurrency(country: string | null | undefined): HomeCurrency | null {
  if (!country) return null;
  const canonical = ALIASES[normalise(country)] ?? country;
  const match = HOME_CURRENCIES.find((item) => normalise(item.country) === normalise(canonical));
  if (match) return match;

  const corridor = findCorridor(country);
  return corridor
    ? {
        country: corridor.country,
        currency: corridor.currency,
        symbol: corridor.symbol,
        flag: corridor.flag,
        snapshotRate: corridor.snapshotRate,
      }
    : null;
}

export const supportedHomeCurrencies = (): HomeCurrency[] => [...HOME_CURRENCIES];

export const supportedHomeCurrencyCodes = (): string[] => [
  ...new Set(HOME_CURRENCIES.map((item) => item.currency.toUpperCase())),
];
