import { FinancialProfileSchema, type FinancialProfile } from "@/lib/types";

/**
 * Demo mode.
 *
 * A single, reproducible persona so a judge sees the same thing every time, and
 * a reset that returns the app to the exact pre-onboarding state. Everything
 * here is synthetic.
 */

export const DEMO_NARRATIVE = {
  en: "I came to the US from India three months ago. I work as a software engineer and make $5,500 a month. I don't have an SSN yet. I don't have a US bank account or credit history. I want to send $1,000 to my parents in India every month.",
  hi: "मैं तीन महीने पहले भारत से अमेरिका आया हूँ। मैं software engineer के तौर पर काम करता हूँ और महीने के $5,500 कमाता हूँ। मेरे पास अभी SSN नहीं है। मेरे पास अमेरिकी बैंक खाता या credit history भी नहीं है। मैं हर महीने भारत में अपने माता-पिता को $1,000 भेजना चाहता हूँ।",
  es: "Llegué a EE. UU. desde India hace tres meses. Trabajo como ingeniero de software y gano $5,500 al mes. Todavía no tengo SSN. No tengo cuenta bancaria ni historial crediticio en EE. UU. Quiero enviar $1,000 a mis padres en India cada mes.",
} as const;

export const DEMO_EVENT_NARRATIVE = {
  en: "I received my SSN yesterday and I also opened a checking account last week.",
  hi: "मुझे कल मेरा SSN मिल गया, और पिछले हफ़्ते मैंने एक checking खाता भी खोला।",
  es: "Recibí mi SSN ayer y también abrí una cuenta de cheques la semana pasada.",
} as const;

/** Three months before today, on the 1st — keeps the demo evergreen. */
function threeMonthsAgo(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 3);
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

export function demoProfile(): FinancialProfile {
  return FinancialProfileSchema.parse({
    countryOfOrigin: "India",
    arrivalDate: threeMonthsAgo(),
    preferredLanguage: "en",
    identification: { hasSSN: false, hasITIN: false, hasPassport: true, workAuthorizationNote: null },
    employment: {
      status: "employed",
      occupation: "Software Engineer",
      monthlyIncomeUsd: 5500,
      hasDirectDeposit: null,
    },
    banking: { hasUSBankAccount: false, accountTypes: [], usesCheckCashing: null },
    credit: {
      hasUSCreditHistory: false,
      hasCreditCard: false,
      hasSecuredCard: null,
      knowsCreditBasics: null,
    },
    remittance: {
      sendsMoneyHome: true,
      destinationCountry: "India",
      monthlyAmountUsd: 1000,
      currentProvider: null,
    },
    housing: { stateOrCity: null, monthlyRentUsd: null },
    goals: ["Open a U.S. bank account", "Build U.S. credit history", "Send money home efficiently"],
    notes: [],
  });
}

export const DEMO_LABEL = "Demo User: Recently Arrived — India → U.S.";

/**
 * Sample document for the document helper.
 *
 * Lives here rather than in lib/ai/document.ts because that module reaches the
 * source registry and, through it, SQLite — importing a constant from it into a
 * client component drags the native driver into the browser bundle.
 */
export const SAMPLE_DOCUMENT = `U.S. CITIZENSHIP AND IMMIGRATION SERVICES
EMPLOYMENT AUTHORIZATION DOCUMENT
Category: C09
Card Expires: 03/14/2028
Terms and Conditions Apply
This card is evidence of the holder's authorization to work in the United States.
Not valid for reentry to the U.S.`;
