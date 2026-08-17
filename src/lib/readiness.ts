import { pick, type Localized } from "@/lib/types";
import type { FinancialProfile, JourneyStage, Locale, ReadinessDimension } from "@/lib/types";
import { monthsInUS } from "@/lib/profile";

/**
 * Financial Readiness — an explainable progress meter, NOT a credit score.
 *
 * It measures how far along the user is on steps they control. It never
 * predicts creditworthiness, is never used to approve or deny anything, and
 * every point is traceable to a specific reason string shown in the UI.
 */

type Copy = Localized<string>;
const C = (en: string, hi: string, es: string): Copy => ({ en, hi, es });

const LABELS: Record<ReadinessDimension["key"], Copy> = {
  identification: C("Identification", "पहचान", "Identificación"),
  banking: C("Banking access", "बैंकिंग पहुँच", "Acceso bancario"),
  credit: C("Credit readiness", "क्रेडिट तैयारी", "Preparación crediticia"),
  knowledge: C("Financial knowledge", "वित्तीय जानकारी", "Conocimiento financiero"),
  remittance: C("Remittance efficiency", "रेमिटेंस दक्षता", "Eficiencia de remesas"),
};

type Check = { pts: number; when: boolean | null; reason: Copy; lever?: Copy };

const evaluate = (
  key: ReadinessDimension["key"],
  checks: Check[],
  locale: Locale,
): ReadinessDimension => {
  const total = checks.reduce((s, c) => s + c.pts, 0);
  let earned = 0;
  const reasons: string[] = [];
  let lever: string | null = null;
  for (const c of checks) {
    if (c.when === true) earned += c.pts;
    else {
      reasons.push(pick(c.reason, locale));
      if (!lever && c.lever) lever = pick(c.lever, locale);
    }
  }
  const score = total === 0 ? 0 : Math.round((earned / total) * 100);
  return { key, label: pick(LABELS[key], locale), score, reasons, nextLever: lever };
};

export function computeReadiness(
  profile: FinancialProfile,
  locale: Locale = profile.preferredLanguage,
): ReadinessDimension[] {
  const p = profile;

  const identification = evaluate(
    "identification",
    [
      {
        pts: 2,
        when: p.identification.hasPassport,
        reason: C(
          "no passport or primary ID recorded",
          "कोई पासपोर्ट या मुख्य पहचान दर्ज नहीं",
          "no hay pasaporte o identificación principal registrada",
        ),
      },
      {
        pts: 3,
        when: p.identification.hasSSN === true || p.identification.hasITIN === true,
        reason: C(
          "you have neither an SSN nor an ITIN yet",
          "आपके पास अभी न SSN है न ITIN",
          "aún no tienes ni SSN ni ITIN",
        ),
        lever: C(
          "Find out whether an ITIN applies to you",
          "पता करें कि क्या ITIN आप पर लागू होता है",
          "Averigua si un ITIN aplica en tu caso",
        ),
      },
      {
        pts: 2,
        when: p.identification.hasSSN,
        reason: C(
          "you don't have an SSN yet",
          "आपके पास अभी SSN नहीं है",
          "aún no tienes un SSN",
        ),
      },
    ],
    locale,
  );

  const banking = evaluate(
    "banking",
    [
      {
        pts: 5,
        when: p.banking.hasUSBankAccount,
        reason: C(
          "you don't have a U.S. bank account yet",
          "आपके पास अभी अमेरिकी बैंक खाता नहीं है",
          "aún no tienes una cuenta bancaria en EE. UU.",
        ),
        lever: C(
          "Open an insured checking account",
          "एक बीमित checking खाता खोलें",
          "Abre una cuenta de cheques asegurada",
        ),
      },
      {
        pts: 3,
        when: p.employment.hasDirectDeposit,
        reason: C(
          "your pay isn't arriving by direct deposit",
          "आपका वेतन direct deposit से नहीं आ रहा",
          "tu sueldo no llega por depósito directo",
        ),
        lever: C("Set up direct deposit", "Direct deposit शुरू करें", "Activa el depósito directo"),
      },
      {
        pts: 2,
        when: p.banking.usesCheckCashing === false,
        reason: C(
          "paid cheque-cashing services are still in the picture",
          "शुल्क वाली check-cashing सेवाएँ अब भी इस्तेमाल में हैं",
          "todavía usas servicios de cambio de cheques con comisión",
        ),
      },
    ],
    locale,
  );

  const credit = evaluate(
    "credit",
    [
      {
        pts: 4,
        when: p.credit.hasUSCreditHistory,
        reason: C(
          "you have no U.S. credit history on file",
          "आपकी कोई अमेरिकी credit history दर्ज नहीं है",
          "no tienes historial crediticio en EE. UU.",
        ),
        lever: C(
          "Explore a secured credit card",
          "Secured credit card पर विचार करें",
          "Explora una tarjeta de crédito asegurada",
        ),
      },
      {
        pts: 3,
        when: p.credit.hasCreditCard || p.credit.hasSecuredCard,
        reason: C(
          "you don't yet hold a card that reports to the credit bureaus",
          "आपके पास अभी ऐसा कार्ड नहीं है जो credit bureaus को रिपोर्ट करे",
          "aún no tienes una tarjeta que reporte a los burós de crédito",
        ),
      },
      {
        pts: 2,
        when: p.credit.knowsCreditBasics,
        reason: C(
          "the credit-building steps haven't been covered yet",
          "credit बनाने के चरण अभी पूरे नहीं हुए",
          "aún no se han cubierto los pasos para construir crédito",
        ),
      },
      {
        pts: 1,
        when: p.banking.hasUSBankAccount,
        reason: C(
          "a bank account is usually the prerequisite",
          "बैंक खाता आम तौर पर पहली ज़रूरत है",
          "una cuenta bancaria suele ser el requisito previo",
        ),
      },
    ],
    locale,
  );

  const knowledge = evaluate(
    "knowledge",
    [
      {
        pts: 3,
        when: p.credit.knowsCreditBasics,
        reason: C(
          "credit basics not yet reviewed",
          "credit की बुनियादी बातें अभी नहीं देखी गईं",
          "aún no revisas los conceptos básicos del crédito",
        ),
        lever: C(
          "Ask the assistant what credit utilization means",
          "सहायक से पूछें कि credit utilization क्या है",
          "Pregunta al asistente qué significa credit utilization",
        ),
      },
      {
        pts: 2,
        when: p.notes.length > 0 || p.goals.length > 0,
        reason: C(
          "you haven't set any goals yet",
          "आपने अभी कोई लक्ष्य तय नहीं किया",
          "aún no has definido objetivos",
        ),
      },
      {
        pts: 2,
        when: p.banking.hasUSBankAccount !== null,
        reason: C(
          "your banking situation is still unknown",
          "आपकी बैंकिंग स्थिति अभी अज्ञात है",
          "tu situación bancaria aún es desconocida",
        ),
      },
    ],
    locale,
  );

  const sends = p.remittance.sendsMoneyHome === true;
  const remittance = evaluate(
    "remittance",
    [
      {
        pts: 3,
        when: sends ? p.remittance.destinationCountry !== null : true,
        reason: C(
          "the destination country isn't recorded",
          "गंतव्य देश दर्ज नहीं है",
          "no está registrado el país de destino",
        ),
      },
      {
        pts: 4,
        when: sends ? p.banking.hasUSBankAccount : true,
        reason: C(
          "sending without a bank account usually costs more",
          "बैंक खाते के बिना भेजना आम तौर पर महँगा पड़ता है",
          "enviar sin cuenta bancaria suele costar más",
        ),
        lever: C(
          "Compare providers on the recipient amount",
          "प्रदाताओं की तुलना प्राप्त राशि पर करें",
          "Compara proveedores por el monto que se recibe",
        ),
      },
      {
        pts: 3,
        when: sends ? p.remittance.currentProvider !== null : true,
        reason: C(
          "we don't know which provider you use, so we can't benchmark it",
          "हमें नहीं पता आप कौन सा प्रदाता इस्तेमाल करते हैं, इसलिए तुलना नहीं हो सकती",
          "no sabemos qué proveedor usas, así que no podemos compararlo",
        ),
      },
    ],
    locale,
  );

  return [identification, banking, credit, knowledge, remittance];
}

export const overallReadiness = (dims: ReadinessDimension[]): number =>
  Math.round(dims.reduce((s, d) => s + d.score, 0) / Math.max(dims.length, 1));

/* ------------------------------------------------------------------ *
 * Journey timeline
 * ------------------------------------------------------------------ */

const STAGE_COPY: Record<string, { label: Copy; detail: Copy }> = {
  arrival: {
    label: C("Arrival", "आगमन", "Llegada"),
    detail: C("Getting oriented in a new financial system", "नई वित्तीय व्यवस्था को समझना", "Orientarse en un sistema financiero nuevo"),
  },
  identification: {
    label: C("Identification", "पहचान", "Identificación"),
    detail: C("SSN, ITIN or accepted alternatives", "SSN, ITIN या स्वीकृत विकल्प", "SSN, ITIN o alternativas aceptadas"),
  },
  banking: {
    label: C("Banking", "बैंकिंग", "Banca"),
    detail: C("An insured account and direct deposit", "बीमित खाता और direct deposit", "Una cuenta asegurada y depósito directo"),
  },
  credit: {
    label: C("Credit", "क्रेडिट", "Crédito"),
    detail: C("Starting and growing a U.S. credit file", "अमेरिकी credit फ़ाइल शुरू करना और बढ़ाना", "Iniciar y hacer crecer un expediente crediticio"),
  },
  stability: {
    label: C("Financial stability", "वित्तीय स्थिरता", "Estabilidad financiera"),
    detail: C("Savings, efficient transfers, informed choices", "बचत, किफ़ायती ट्रांसफ़र, समझदार फ़ैसले", "Ahorros, transferencias eficientes, decisiones informadas"),
  },
};

export function computeJourney(
  profile: FinancialProfile,
  locale: Locale = profile.preferredLanguage,
): JourneyStage[] {
  const p = profile;
  const complete: Record<string, boolean> = {
    arrival: Boolean(p.arrivalDate) || Boolean(p.countryOfOrigin),
    identification: p.identification.hasSSN === true || p.identification.hasITIN === true,
    banking: p.banking.hasUSBankAccount === true,
    credit: p.credit.hasUSCreditHistory === true || p.credit.hasCreditCard === true,
    stability:
      p.credit.hasUSCreditHistory === true &&
      p.banking.hasUSBankAccount === true &&
      (p.employment.hasDirectDeposit === true || (monthsInUS(p) ?? 0) >= 12),
  };

  const order = ["arrival", "identification", "banking", "credit", "stability"];
  const firstIncomplete = order.find((k) => !complete[k]);

  return order.map((key) => ({
    key,
    label: pick(STAGE_COPY[key].label, locale),
    detail: pick(STAGE_COPY[key].detail, locale),
    status: complete[key] ? "complete" : key === firstIncomplete ? "current" : "upcoming",
  }));
}
