import { pick, type Localized } from "@/lib/types";
import {
  FinancialProfileSchema,
  type FinancialProfile,
  type Locale,
} from "@/lib/types";
import { fieldDisplay, fieldLabel } from "@/lib/i18n/fields";

/* ------------------------------------------------------------------ *
 * Dot-path access — the agent addresses the profile by path so that
 * updates are structured rather than free-text overwrites.
 * ------------------------------------------------------------------ */

export function getPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in (acc as Record<string, unknown>))
      return (acc as Record<string, unknown>)[key];
    return undefined;
  }, obj);
}

export function setPath<T extends object>(obj: T, path: string, value: unknown): T {
  const keys = path.split(".");
  const clone = structuredClone(obj) as Record<string, unknown>;
  let cursor: Record<string, unknown> = clone;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    if (typeof cursor[k] !== "object" || cursor[k] === null) cursor[k] = {};
    cursor = cursor[k] as Record<string, unknown>;
  }
  cursor[keys[keys.length - 1]] = value;
  return clone as T;
}

/** Paths the agent is allowed to write. Anything else is rejected. */
export const WRITABLE_PATHS = [
  "countryOfOrigin",
  "arrivalDate",
  "preferredLanguage",
  "identification.hasSSN",
  "identification.hasITIN",
  "identification.hasPassport",
  "identification.workAuthorizationNote",
  "employment.status",
  "employment.occupation",
  "employment.monthlyIncomeUsd",
  "employment.hasDirectDeposit",
  "banking.hasUSBankAccount",
  "banking.usesCheckCashing",
  "credit.hasUSCreditHistory",
  "credit.hasCreditCard",
  "credit.hasSecuredCard",
  "credit.knowsCreditBasics",
  "remittance.sendsMoneyHome",
  "remittance.destinationCountry",
  "remittance.monthlyAmountUsd",
  "remittance.currentProvider",
  "housing.stateOrCity",
  "housing.monthlyRentUsd",
] as const;

export const isWritablePath = (p: string) =>
  (WRITABLE_PATHS as readonly string[]).includes(p);

export const PATH_EMOJI: Record<string, string> = {
  countryOfOrigin: "🌍",
  arrivalDate: "🛬",
  preferredLanguage: "🗣️",
  "identification.hasSSN": "🪪",
  "identification.hasITIN": "🧾",
  "identification.hasPassport": "📘",
  "identification.workAuthorizationNote": "📄",
  "employment.status": "💼",
  "employment.occupation": "💼",
  "employment.monthlyIncomeUsd": "💵",
  "employment.hasDirectDeposit": "🏧",
  "banking.hasUSBankAccount": "🏦",
  "banking.usesCheckCashing": "💱",
  "credit.hasUSCreditHistory": "💳",
  "credit.hasCreditCard": "💳",
  "credit.hasSecuredCard": "🔒",
  "credit.knowsCreditBasics": "📚",
  "remittance.sendsMoneyHome": "💸",
  "remittance.destinationCountry": "📍",
  "remittance.monthlyAmountUsd": "💸",
  "remittance.currentProvider": "🏪",
  "housing.stateOrCity": "🏠",
  "housing.monthlyRentUsd": "🏠",
};

/* ------------------------------------------------------------------ *
 * Formatting + diffing
 * ------------------------------------------------------------------ */

export type ProfileDiff = { path: string; label: string; from: string; to: string };

const UNSET: Localized<string> = {
  en: "not known yet",
  hi: "अभी ज्ञात नहीं",
  es: "aún sin definir",
};

export function diffProfiles(
  a: FinancialProfile,
  b: FinancialProfile,
  locale: Locale = b.preferredLanguage,
): ProfileDiff[] {
  const diffs: ProfileDiff[] = [];
  const show = (path: string, value: unknown, profile: FinancialProfile) =>
    value === null || value === undefined || value === "" || value === "unknown"
      ? pick(UNSET, locale)
      : fieldDisplay(path, value, profile, locale);

  for (const path of WRITABLE_PATHS) {
    const before = getPath(a, path);
    const after = getPath(b, path);
    if (JSON.stringify(before ?? null) !== JSON.stringify(after ?? null)) {
      diffs.push({
        path,
        label: fieldLabel(path, locale),
        from: show(path, before, a),
        to: show(path, after, b),
      });
    }
  }

  const goalsBefore = JSON.stringify(a.goals ?? []);
  const goalsAfter = JSON.stringify(b.goals ?? []);
  if (goalsBefore !== goalsAfter && (b.goals ?? []).length > 0) {
    diffs.push({
      path: "goals",
      label: fieldLabel("goals", locale),
      from: (a.goals ?? []).join(", ") || pick(UNSET, locale),
      to: (b.goals ?? []).join(", "),
    });
  }
  return diffs;
}

/** Merge a partial update into a profile, ignoring nulls so the agent cannot erase known facts by omission. */
export function mergeProfile(
  base: FinancialProfile,
  patch: Partial<FinancialProfile>,
): FinancialProfile {
  const merged = structuredClone(base) as Record<string, unknown>;
  const walk = (target: Record<string, unknown>, src: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(src)) {
      if (v === null || v === undefined) continue;
      if (Array.isArray(v)) {
        if (v.length > 0) target[k] = v;
      } else if (typeof v === "object") {
        if (typeof target[k] !== "object" || target[k] === null) target[k] = {};
        walk(target[k] as Record<string, unknown>, v as Record<string, unknown>);
      } else {
        target[k] = v;
      }
    }
  };
  walk(merged, patch as Record<string, unknown>);
  return FinancialProfileSchema.parse(merged);
}

/* ------------------------------------------------------------------ *
 * Derived facts
 * ------------------------------------------------------------------ */

export function monthsInUS(profile: FinancialProfile, now = new Date()): number | null {
  if (!profile.arrivalDate) return null;
  const d = new Date(profile.arrivalDate);
  if (Number.isNaN(d.getTime())) return null;
  const months =
    (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
  return Math.max(0, months);
}

export function tenureStage(profile: FinancialProfile): "arriving" | "settling" | "building" | "established" {
  const m = monthsInUS(profile);
  if (m === null) return "settling";
  if (m < 1) return "arriving";
  if (m < 4) return "settling";
  if (m < 12) return "building";
  return "established";
}

/** Compact, token-efficient rendering of the profile for the LLM system prompt. */
export function profileForPrompt(profile: FinancialProfile): string {
  const m = monthsInUS(profile);
  const lines: string[] = [];
  const add = (k: string, v: unknown) => {
    if (v === null || v === undefined || v === "") return;
    lines.push(`- ${k}: ${typeof v === "boolean" ? (v ? "yes" : "no") : v}`);
  };
  add("country of origin", profile.countryOfOrigin);
  add("months in the U.S.", m);
  add("preferred language", profile.preferredLanguage);
  add("has SSN", profile.identification.hasSSN);
  add("has ITIN", profile.identification.hasITIN);
  add("has passport", profile.identification.hasPassport);
  add("work authorization note", profile.identification.workAuthorizationNote);
  add("employment status", profile.employment.status === "unknown" ? null : profile.employment.status);
  add("occupation", profile.employment.occupation);
  add("monthly income (USD)", profile.employment.monthlyIncomeUsd);
  add("direct deposit set up", profile.employment.hasDirectDeposit);
  add("has U.S. bank account", profile.banking.hasUSBankAccount);
  add("has U.S. credit history", profile.credit.hasUSCreditHistory);
  add("has credit card", profile.credit.hasCreditCard);
  add("sends money home", profile.remittance.sendsMoneyHome);
  add("remittance destination", profile.remittance.destinationCountry);
  add("monthly remittance (USD)", profile.remittance.monthlyAmountUsd);
  add("state or city", profile.housing.stateOrCity);
  if (profile.goals.length) lines.push(`- goals: ${profile.goals.join("; ")}`);
  if (profile.notes.length) lines.push(`- notes: ${profile.notes.slice(-5).join("; ")}`);
  return lines.length ? lines.join("\n") : "- (nothing known yet)";
}

/** Material unknowns, ranked by how much they change the plan. */
export function materialUnknowns(profile: FinancialProfile): string[] {
  const gaps: string[] = [];
  if (profile.identification.hasSSN === null && profile.identification.hasITIN === null)
    gaps.push("identification.hasSSN");
  // Knowing there's no SSN is not enough: an ITIN opens a different set of
  // options, so it is worth one question.
  if (profile.identification.hasSSN === false && profile.identification.hasITIN === null)
    gaps.push("identification.hasITIN");
  if (profile.banking.hasUSBankAccount === null) gaps.push("banking.hasUSBankAccount");
  if (profile.employment.status === "unknown") gaps.push("employment.status");
  if (profile.credit.hasUSCreditHistory === null) gaps.push("credit.hasUSCreditHistory");
  if (profile.remittance.sendsMoneyHome === null) gaps.push("remittance.sendsMoneyHome");
  if (
    profile.remittance.sendsMoneyHome === true &&
    profile.remittance.destinationCountry === null
  )
    gaps.push("remittance.destinationCountry");
  if (
    profile.banking.hasUSBankAccount === true &&
    profile.employment.status === "employed" &&
    profile.employment.hasDirectDeposit === null
  )
    gaps.push("employment.hasDirectDeposit");
  if (!profile.arrivalDate) gaps.push("arrivalDate");
  return gaps;
}

export const defaultLocaleFor = (p: FinancialProfile): Locale => p.preferredLanguage;
