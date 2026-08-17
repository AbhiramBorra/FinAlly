import { pick, type Localized } from "@/lib/types";
import type { FinancialProfile, Locale } from "@/lib/types";

/**
 * Localised field labels and value phrasing.
 *
 * "The entire experience operates in the selected language" has to include the
 * extracted-profile cards — showing someone a Hindi UI with English field
 * labels is exactly the half-translated experience this product exists to avoid.
 */

type L = Localized<string>;
const S = (en: string, hi: string, es: string): L => ({ en, hi, es });

export const FIELD_LABELS: Record<string, L> = {
  countryOfOrigin: S("Country of origin", "मूल देश", "País de origen"),
  arrivalDate: S("Arrival in the U.S.", "अमेरिका आगमन", "Llegada a EE. UU."),
  preferredLanguage: S("Preferred language", "पसंदीदा भाषा", "Idioma preferido"),
  "identification.hasSSN": S("Social Security number (SSN)", "Social Security number (SSN)", "Número de Seguro Social (SSN)"),
  "identification.hasITIN": S("ITIN", "ITIN", "ITIN"),
  "identification.hasPassport": S("Passport", "पासपोर्ट", "Pasaporte"),
  "identification.workAuthorizationNote": S("Work authorization", "कार्य प्राधिकरण", "Autorización de trabajo"),
  "employment.status": S("Employment status", "रोज़गार स्थिति", "Situación laboral"),
  "employment.occupation": S("Occupation", "पेशा", "Ocupación"),
  "employment.monthlyIncomeUsd": S("Monthly income", "मासिक आय", "Ingreso mensual"),
  "employment.hasDirectDeposit": S("Direct deposit", "Direct deposit", "Depósito directo"),
  "banking.hasUSBankAccount": S("U.S. bank account", "अमेरिकी बैंक खाता", "Cuenta bancaria en EE. UU."),
  "banking.usesCheckCashing": S("Uses check cashing", "चेक कैशिंग का उपयोग", "Usa cambio de cheques"),
  "credit.hasUSCreditHistory": S("U.S. credit history", "अमेरिकी credit history", "Historial crediticio en EE. UU."),
  "credit.hasCreditCard": S("Credit card", "क्रेडिट कार्ड", "Tarjeta de crédito"),
  "credit.hasSecuredCard": S("Secured credit card", "Secured credit card", "Tarjeta asegurada"),
  "credit.knowsCreditBasics": S("Understands credit basics", "credit की बुनियादी समझ", "Conoce lo básico del crédito"),
  "remittance.sendsMoneyHome": S("Sends money home", "घर पैसे भेजते हैं", "Envía dinero a casa"),
  "remittance.destinationCountry": S("Sends money to", "पैसे भेजते हैं", "Envía dinero a"),
  "remittance.monthlyAmountUsd": S("Monthly amount sent", "हर महीने भेजी राशि", "Monto mensual enviado"),
  "remittance.currentProvider": S("Current transfer provider", "मौजूदा ट्रांसफ़र प्रदाता", "Proveedor actual"),
  "housing.stateOrCity": S("State / city", "राज्य / शहर", "Estado / ciudad"),
  "housing.monthlyRentUsd": S("Monthly rent", "मासिक किराया", "Renta mensual"),
  goals: S("Goals", "लक्ष्य", "Objetivos"),
};

export const fieldLabel = (path: string, locale: Locale): string =>
  FIELD_LABELS[path] ? pick(FIELD_LABELS[path], locale) : path;

const EMPLOYMENT_STATUS: Record<string, L> = {
  employed: S("Employed", "नौकरी में", "Con empleo"),
  self_employed: S("Self-employed", "स्व-रोज़गार", "Trabaja por su cuenta"),
  student: S("Student", "छात्र", "Estudiante"),
  seeking: S("Looking for work", "काम की तलाश में", "Buscando trabajo"),
  not_working: S("Not working", "काम नहीं कर रहे", "Sin trabajar"),
  unknown: S("", "", ""),
};

const BOOLEAN_PHRASE: Record<string, { yes: L; no: L }> = {
  "identification.hasSSN": {
    yes: S("Has an SSN", "SSN है", "Tiene un SSN"),
    no: S("No SSN yet", "अभी SSN नहीं", "Aún sin SSN"),
  },
  "identification.hasITIN": {
    yes: S("Has an ITIN", "ITIN है", "Tiene un ITIN"),
    no: S("No ITIN", "ITIN नहीं", "Sin ITIN"),
  },
  "identification.hasPassport": {
    yes: S("Has a passport", "पासपोर्ट है", "Tiene pasaporte"),
    no: S("No passport recorded", "पासपोर्ट दर्ज नहीं", "Sin pasaporte registrado"),
  },
  "banking.hasUSBankAccount": {
    yes: S("Has a U.S. bank account", "अमेरिकी बैंक खाता है", "Tiene cuenta bancaria en EE. UU."),
    no: S("No U.S. bank account", "अमेरिकी बैंक खाता नहीं", "Sin cuenta bancaria en EE. UU."),
  },
  "credit.hasUSCreditHistory": {
    yes: S("Has U.S. credit history", "अमेरिकी credit history है", "Tiene historial crediticio"),
    no: S("No U.S. credit history", "अमेरिकी credit history नहीं", "Sin historial crediticio"),
  },
  "credit.hasCreditCard": {
    yes: S("Has a credit card", "क्रेडिट कार्ड है", "Tiene tarjeta de crédito"),
    no: S("No credit card", "क्रेडिट कार्ड नहीं", "Sin tarjeta de crédito"),
  },
  "employment.hasDirectDeposit": {
    yes: S("Pay arrives by direct deposit", "वेतन direct deposit से आता है", "Sueldo por depósito directo"),
    no: S("No direct deposit yet", "अभी direct deposit नहीं", "Aún sin depósito directo"),
  },
  "remittance.sendsMoneyHome": {
    yes: S("Sends money home", "घर पैसे भेजते हैं", "Envía dinero a casa"),
    no: S("Doesn't send money home", "घर पैसे नहीं भेजते", "No envía dinero a casa"),
  },
};

const monthsSince = (iso: string): number | null => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  return Math.max(0, (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth()));
};

/** A card that reads as a statement in the user's own language. */
export function fieldDisplay(
  path: string,
  value: unknown,
  profile: FinancialProfile,
  locale: Locale,
): string {
  const label = fieldLabel(path, locale);

  if (typeof value === "boolean") {
    const phrase = BOOLEAN_PHRASE[path];
    if (phrase) return pick(value ? phrase.yes : phrase.no, locale);
    const yesNo = pick({ en: value ? "yes" : "no", hi: value ? "हाँ" : "नहीं", es: value ? "sí" : "no" }, locale);
    return `${label}: ${yesNo}`;
  }

  if (path === "arrivalDate" && typeof value === "string") {
    const m = monthsSince(value);
    if (m !== null) {
      if (m < 1) return pick({ en: "Arrived this month", hi: "इसी महीने आए", es: "Llegó este mes" }, locale);
      return pick({
        en: `In the U.S. for ${m} month${m === 1 ? "" : "s"}`,
        hi: `${m} महीने से अमेरिका में`,
        es: `${m} ${m === 1 ? "mes" : "meses"} en EE. UU.`,
      }, locale);
    }
  }

  if (path === "employment.status" && typeof value === "string")
    return EMPLOYMENT_STATUS[value] ? pick(EMPLOYMENT_STATUS[value], locale) : "";

  if (path === "employment.monthlyIncomeUsd" && typeof value === "number") {
    const amount = `$${value.toLocaleString()}`;
    return pick({ en: `${amount}/month`, hi: `${amount} प्रति माह`, es: `${amount}/mes` }, locale);
  }

  if (path === "remittance.monthlyAmountUsd" && typeof value === "number") {
    const amount = `$${value.toLocaleString()}`;
    const dest = profile.remittance.destinationCountry;
    return pick({
      en: `Sends ${amount}/month${dest ? ` to ${dest}` : ""}`,
      hi: `${dest ? `${dest} ` : ""}हर महीने ${amount} भेजते हैं`,
      es: `Envía ${amount}/mes${dest ? ` a ${dest}` : ""}`,
    }, locale);
  }

  if (path === "remittance.destinationCountry" && typeof value === "string")
    return pick({
      en: `Sends money to ${value}`,
      hi: `${value} पैसे भेजते हैं`,
      es: `Envía dinero a ${value}`,
    }, locale);

  if (path === "countryOfOrigin")
    return pick({ en: `From ${value}`, hi: `${value} से`, es: `De ${value}` }, locale);

  if (path === "employment.occupation") return String(value);

  return `${label}: ${String(value)}`;
}
