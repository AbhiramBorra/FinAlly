import { pick, type Localized } from "@/lib/types";
import type { FinancialProfile, Locale, Recommendation } from "@/lib/types";
import { monthsInUS, tenureStage } from "@/lib/profile";

/**
 * Candidate action library.
 *
 * These are *candidates*, not a hardcoded plan: each rule declares when it is
 * relevant and how urgent it is given the user's state. Featherless Qwen then selects,
 * ranks, rewrites and translates them against the live profile. Without an API
 * key the ranked candidates render directly, which keeps the product coherent
 * offline while still being state-driven rather than static.
 *
 * Every rule points at real source documents in the corpus.
 */

type L10n = Localized<string>;

export type RuleCandidate = {
  id: string;
  category: Recommendation["category"];
  title: L10n;
  why: L10n;
  action: L10n;
  sourceIds: string[];
  cta: Recommendation["cta"];
  /** Higher wins. Returns null when the rule does not apply. */
  score: (p: FinancialProfile) => number | null;
};

const S = (en: string, hi: string, es: string): L10n => ({ en, hi, es });

export const RULES: RuleCandidate[] = [
  /* ---------------- Identification ---------------- */
  {
    id: "id-options",
    category: "identification",
    title: S(
      "Understand your identification options",
      "अपने पहचान विकल्प समझें",
      "Entiende tus opciones de identificación",
    ),
    why: S(
      "You don't have an SSN yet. That does not block you from everything — banks set their own identification rules, and an ITIN or passport is accepted by some institutions.",
      "आपके पास अभी SSN नहीं है। इससे सब कुछ रुकता नहीं — बैंक अपने पहचान नियम खुद तय करते हैं, और कुछ संस्थान ITIN या पासपोर्ट स्वीकार करते हैं।",
      "Aún no tienes un SSN. Eso no te bloquea todo: cada banco fija sus propias reglas de identificación, y algunas instituciones aceptan un ITIN o un pasaporte.",
    ),
    action: S(
      "Learn what an ITIN is and which documents institutions commonly accept.",
      "जानें कि ITIN क्या है और संस्थान आम तौर पर कौन से दस्तावेज़ स्वीकार करते हैं।",
      "Aprende qué es un ITIN y qué documentos suelen aceptar las instituciones.",
    ),
    sourceIds: ["irs-itin", "ssa-number-card", "cfpb-bank-accounts"],
    cta: { kind: "ask", payload: "What is an ITIN and would it help me?" },
    score: (p) =>
      p.identification.hasSSN === false && p.identification.hasITIN !== true ? 95 : null,
  },
  {
    id: "id-update-records",
    category: "identification",
    title: S(
      "Review your identification details with your financial institutions",
      "अपने वित्तीय संस्थानों में पहचान जानकारी की समीक्षा करें",
      "Revisa tus datos de identificación con tus instituciones financieras",
    ),
    why: S(
      "You now have an SSN and already hold accounts. Institutions commonly ask customers to update their records after an identification change, and doing so can affect how your activity is reported.",
      "अब आपके पास SSN है और खाते भी हैं। संस्थान आम तौर पर पहचान बदलने के बाद रिकॉर्ड अपडेट करने को कहते हैं, और इससे आपकी गतिविधि की रिपोर्टिंग प्रभावित हो सकती है।",
      "Ya tienes un SSN y cuentas abiertas. Las instituciones suelen pedir actualizar los registros tras un cambio de identificación, y hacerlo puede afectar cómo se reporta tu actividad.",
    ),
    action: S(
      "Contact each bank or card issuer and ask what they need to update your file. Requirements vary by institution.",
      "हर बैंक या कार्ड जारीकर्ता से पूछें कि फ़ाइल अपडेट करने के लिए उन्हें क्या चाहिए। आवश्यकताएँ संस्थान के अनुसार बदलती हैं।",
      "Contacta a cada banco o emisor y pregunta qué necesitan para actualizar tu expediente. Los requisitos varían según la institución.",
    ),
    sourceIds: ["ssa-number-card", "cfpb-bank-accounts"],
    cta: { kind: "ask", payload: "I just got my SSN — what should I update?" },
    score: (p) =>
      p.identification.hasSSN === true && p.banking.hasUSBankAccount === true ? 92 : null,
  },

  /* ---------------- Banking ---------------- */
  {
    id: "bank-open-account",
    category: "banking",
    title: S(
      "Open a U.S. bank account",
      "अमेरिकी बैंक खाता खोलें",
      "Abre una cuenta bancaria en EE. UU.",
    ),
    why: S(
      "Without an account you are likely paying to cash cheques and to send money, and your deposits aren't insured. An insured account is the foundation for direct deposit, cheaper transfers and later credit.",
      "खाते के बिना आप शायद चेक भुनाने और पैसा भेजने पर शुल्क दे रहे हैं, और आपकी जमा राशि बीमित नहीं है। बीमित खाता direct deposit, सस्ते ट्रांसफ़र और आगे चलकर credit की नींव है।",
      "Sin una cuenta probablemente pagas por cambiar cheques y por enviar dinero, y tus depósitos no están asegurados. Una cuenta asegurada es la base para el depósito directo, transferencias más baratas y crédito futuro.",
    ),
    action: S(
      "Compare a credit union and a bank near you, and ask each what identification they accept.",
      "अपने पास के एक credit union और एक बैंक की तुलना करें, और दोनों से पूछें कि वे कौन सी पहचान स्वीकार करते हैं।",
      "Compara una credit union y un banco cerca de ti, y pregunta a cada uno qué identificación aceptan.",
    ),
    sourceIds: ["cfpb-bank-accounts", "ncua-credit-unions", "fdic-deposit-insurance"],
    cta: { kind: "ask", payload: "How do I choose between a bank and a credit union?" },
    score: (p) => (p.banking.hasUSBankAccount === false ? 100 : null),
  },
  {
    id: "bank-fees",
    category: "banking",
    title: S(
      "Check what your account is costing you",
      "देखें कि आपका खाता आपसे क्या ले रहा है",
      "Revisa cuánto te cuesta tu cuenta",
    ),
    why: S(
      "Monthly maintenance, overdraft and ATM fees vary a lot between institutions, and many waive the monthly fee once direct deposit is set up.",
      "मासिक शुल्क, overdraft और ATM शुल्क संस्थानों के बीच काफ़ी अलग होते हैं, और कई संस्थान direct deposit शुरू होने पर मासिक शुल्क माफ़ कर देते हैं।",
      "Las comisiones mensuales, de sobregiro y de cajero varían mucho entre instituciones, y muchas eliminan la comisión mensual cuando activas el depósito directo.",
    ),
    action: S(
      "Pull your last statement and total the fees. Ask your bank how to avoid them.",
      "अपना पिछला statement देखें और शुल्क जोड़ें। बैंक से पूछें कि इन्हें कैसे टाला जाए।",
      "Revisa tu último estado de cuenta y suma las comisiones. Pregunta a tu banco cómo evitarlas.",
    ),
    sourceIds: ["cfpb-bank-accounts", "cfpb-ask-payments"],
    cta: { kind: "ask", payload: "What is an overdraft fee and how do I avoid it?" },
    score: (p) => (p.banking.hasUSBankAccount === true ? 55 : null),
  },
  {
    id: "bank-direct-deposit",
    category: "income",
    title: S(
      "Set up direct deposit for your pay",
      "अपने वेतन के लिए direct deposit शुरू करें",
      "Activa el depósito directo de tu sueldo",
    ),
    why: S(
      "You're employed and have an account but pay isn't going in automatically. Direct deposit gets you paid faster, removes cheque-cashing costs, and often waives your monthly account fee.",
      "आप नौकरी में हैं और खाता भी है, पर वेतन अपने आप नहीं आ रहा। Direct deposit से भुगतान जल्दी मिलता है, चेक भुनाने का खर्च ख़त्म होता है, और अक्सर मासिक शुल्क माफ़ हो जाता है।",
      "Tienes empleo y cuenta, pero el sueldo no entra automáticamente. El depósito directo te paga más rápido, elimina el costo de cambiar cheques y a menudo elimina la comisión mensual.",
    ),
    action: S(
      "Ask your employer for a direct deposit form; you'll need your account and routing number from your bank.",
      "अपने नियोक्ता से direct deposit फ़ॉर्म माँगें; इसके लिए बैंक से account और routing number चाहिए होगा।",
      "Pide a tu empleador el formulario de depósito directo; necesitarás tu número de cuenta y routing de tu banco.",
    ),
    sourceIds: ["cfpb-ask-payments", "cfpb-bank-accounts"],
    cta: { kind: "ask", payload: "What is direct deposit and how does ACH work?" },
    score: (p) =>
      p.banking.hasUSBankAccount === true &&
      (p.employment.status === "employed" || p.employment.status === "self_employed") &&
      p.employment.hasDirectDeposit !== true
        ? 88
        : null,
  },

  /* ---------------- Credit ---------------- */
  {
    id: "credit-learn",
    category: "credit",
    title: S(
      "Learn how U.S. credit actually works",
      "समझें कि अमेरिकी credit असल में कैसे काम करता है",
      "Entiende cómo funciona realmente el crédito en EE. UU.",
    ),
    why: S(
      "Credit history generally doesn't transfer between countries, so you're starting from no file — which is different from bad credit. Knowing the rules before you apply protects you from unnecessary rejections.",
      "Credit history आम तौर पर देशों के बीच ट्रांसफ़र नहीं होती, इसलिए आप शून्य फ़ाइल से शुरू कर रहे हैं — यह ख़राब credit से अलग है। आवेदन से पहले नियम जानना अनावश्यक अस्वीकृति से बचाता है।",
      "El historial crediticio normalmente no se transfiere entre países, así que empiezas sin expediente — lo cual no es lo mismo que mal crédito. Conocer las reglas antes de solicitar te protege de rechazos innecesarios.",
    ),
    action: S(
      "Start with what a credit report contains and what credit utilization means.",
      "पहले जानें कि credit report में क्या होता है और credit utilization का क्या मतलब है।",
      "Empieza por qué contiene un reporte de crédito y qué significa el credit utilization.",
    ),
    sourceIds: ["cfpb-credit-reports"],
    cta: { kind: "ask", payload: "What is credit utilization?" },
    score: (p) =>
      p.credit.hasUSCreditHistory === false && p.credit.knowsCreditBasics !== true ? 82 : null,
  },
  {
    id: "credit-secured-card",
    category: "credit",
    title: S(
      "Look into a secured credit card",
      "Secured credit card पर विचार करें",
      "Considera una tarjeta de crédito asegurada",
    ),
    why: S(
      "You have a bank account and steady income but no credit file. A secured card uses a refundable deposit as its limit, which is why it's often available with no U.S. history, and it can start building your record.",
      "आपके पास बैंक खाता और नियमित आय है पर credit फ़ाइल नहीं। Secured card एक refundable जमा को सीमा बनाता है, इसलिए यह बिना अमेरिकी history के भी मिल जाता है और आपका रिकॉर्ड बनाना शुरू कर सकता है।",
      "Tienes cuenta bancaria e ingresos estables pero ningún expediente crediticio. Una tarjeta asegurada usa un depósito reembolsable como límite, por eso suele estar disponible sin historial en EE. UU., y puede empezar a construir tu registro.",
    ),
    action: S(
      "Ask your bank or credit union whether they offer one, and confirm it reports to the consumer reporting companies.",
      "अपने बैंक या credit union से पूछें कि क्या वे यह देते हैं, और पुष्टि करें कि वे consumer reporting कंपनियों को रिपोर्ट करते हैं।",
      "Pregunta a tu banco o credit union si la ofrecen, y confirma que reporta a las compañías de informes crediticios.",
    ),
    sourceIds: ["cfpb-credit-cards", "cfpb-credit-reports"],
    cta: { kind: "ask", payload: "What is a secured credit card?" },
    score: (p) =>
      p.banking.hasUSBankAccount === true &&
      p.credit.hasUSCreditHistory === false &&
      p.credit.hasCreditCard !== true &&
      (p.employment.status === "employed" || p.employment.status === "self_employed")
        ? 86
        : null,
  },
  {
    id: "credit-utilization-habit",
    category: "credit",
    title: S(
      "Keep your card balance low and pay in full",
      "कार्ड बकाया कम रखें और पूरा भुगतान करें",
      "Mantén bajo el saldo de tu tarjeta y paga completo",
    ),
    why: S(
      "You have a card now, so the habits matter more than the limit. Amounts owed relative to your limit — credit utilization — is one of the biggest factors in a score, and paying the full statement balance generally avoids interest.",
      "अब आपके पास कार्ड है, इसलिए सीमा से ज़्यादा आदतें मायने रखती हैं। सीमा के मुक़ाबले बकाया — credit utilization — स्कोर का सबसे बड़ा कारक है, और पूरा statement balance चुकाने से आम तौर पर ब्याज नहीं लगता।",
      "Ahora tienes tarjeta, así que los hábitos importan más que el límite. Lo que debes en relación con tu límite — el credit utilization — es uno de los mayores factores del puntaje, y pagar el saldo completo normalmente evita intereses.",
    ),
    action: S(
      "Set up an automatic full payment each month and keep the balance well under the limit.",
      "हर महीने पूरा भुगतान स्वतः सेट करें और बकाया सीमा से काफ़ी नीचे रखें।",
      "Programa un pago automático total cada mes y mantén el saldo muy por debajo del límite.",
    ),
    sourceIds: ["cfpb-credit-cards", "cfpb-credit-reports"],
    cta: { kind: "ask", payload: "What is credit utilization?" },
    score: (p) => (p.credit.hasCreditCard === true ? 78 : null),
  },
  {
    id: "credit-check-report",
    category: "credit",
    title: S(
      "Check your credit report for free",
      "अपनी credit report मुफ़्त में देखें",
      "Revisa tu reporte de crédito gratis",
    ),
    why: S(
      "You've been building history for a while. Reviewing the report catches errors and identity problems early, and it is free.",
      "आप कुछ समय से history बना रहे हैं। Report देखने से ग़लतियाँ और पहचान संबंधी समस्याएँ जल्दी पकड़ में आती हैं, और यह मुफ़्त है।",
      "Llevas un tiempo construyendo historial. Revisar el reporte detecta errores y problemas de identidad a tiempo, y es gratis.",
    ),
    action: S(
      "Request your reports from the nationwide consumer reporting companies and read them for accuracy.",
      "राष्ट्रीय consumer reporting कंपनियों से अपनी reports माँगें और सटीकता जाँचें।",
      "Solicita tus reportes a las compañías nacionales de informes crediticios y verifica su exactitud.",
    ),
    sourceIds: ["cfpb-credit-reports"],
    cta: { kind: "ask", payload: "How do I read my credit report?" },
    score: (p) => (p.credit.hasUSCreditHistory === true ? 70 : null),
  },

  /* ---------------- Remittance ---------------- */
  {
    id: "remit-optimize",
    category: "remittance",
    title: S(
      "Optimize the money you send home",
      "घर भेजे जाने वाले पैसे को बेहतर बनाएँ",
      "Optimiza el dinero que envías a casa",
    ),
    why: S(
      "You send money regularly, so the exchange-rate markup matters more than the advertised fee. A 'no fee' transfer with a poor rate can quietly cost more than one with a visible fee.",
      "आप नियमित रूप से पैसा भेजते हैं, इसलिए विज्ञापित शुल्क से ज़्यादा exchange-rate markup मायने रखता है। ख़राब दर वाला 'बिना शुल्क' ट्रांसफ़र चुपचाप ज़्यादा महँगा पड़ सकता है।",
      "Envías dinero con regularidad, así que el margen del tipo de cambio importa más que la comisión anunciada. Una transferencia 'sin comisión' con mal tipo puede costar más que una con comisión visible.",
    ),
    action: S(
      "Compare providers on what your family actually receives, not on the fee.",
      "प्रदाताओं की तुलना इस पर करें कि आपके परिवार को असल में कितना मिलता है, शुल्क पर नहीं।",
      "Compara proveedores por lo que tu familia realmente recibe, no por la comisión.",
    ),
    sourceIds: ["cfpb-sending-money"],
    cta: { kind: "remittance", payload: "" },
    score: (p) => (p.remittance.sendsMoneyHome === true ? 90 : null),
  },

  /* ---------------- Safety + knowledge ---------------- */
  {
    id: "safety-scams",
    category: "safety",
    title: S(
      "Know the scams that target newcomers",
      "नए लोगों को निशाना बनाने वाले घोटाले पहचानें",
      "Conoce las estafas dirigidas a recién llegados",
    ),
    why: S(
      "You arrived recently, which is when scam attempts are most common — callers impersonating government agencies, or offers to 'fix' your status or credit for a fee.",
      "आप हाल ही में आए हैं, और यही समय है जब घोटाले सबसे आम होते हैं — सरकारी एजेंसी बनकर कॉल, या शुल्क लेकर स्थिति या credit 'ठीक' करने की पेशकश।",
      "Llegaste hace poco, que es cuando más ocurren los intentos de estafa — llamadas que se hacen pasar por agencias del gobierno u ofertas de 'arreglar' tu estatus o crédito por una tarifa.",
    ),
    action: S(
      "Remember: agencies don't call demanding instant payment, and money sent by gift card or wire is rarely recoverable.",
      "याद रखें: एजेंसियाँ फ़ोन कर के तुरंत भुगतान नहीं माँगतीं, और gift card या wire से भेजा पैसा शायद ही वापस मिलता है।",
      "Recuerda: las agencias no llaman exigiendo pago inmediato, y el dinero enviado por tarjeta de regalo o giro rara vez se recupera.",
    ),
    sourceIds: ["cfpb-fraud"],
    cta: { kind: "ask", payload: "What financial scams should I watch out for?" },
    score: (p) => {
      const m = monthsInUS(p);
      if (m === null) return 60;
      return m <= 3 ? 84 : m <= 9 ? 45 : null;
    },
  },
  {
    id: "safety-deposit-insurance",
    category: "safety",
    title: S(
      "Confirm your money is insured",
      "पुष्टि करें कि आपका पैसा बीमित है",
      "Confirma que tu dinero está asegurado",
    ),
    why: S(
      "Deposit insurance is automatic and free at an insured bank or credit union, but money held in some payment apps is not necessarily protected the same way.",
      "बीमित बैंक या credit union में जमा बीमा अपने आप और मुफ़्त मिलता है, पर कुछ payment ऐप में रखा पैसा ज़रूरी नहीं कि उसी तरह सुरक्षित हो।",
      "El seguro de depósitos es automático y gratuito en un banco o credit union asegurado, pero el dinero en algunas apps de pago no necesariamente está protegido igual.",
    ),
    action: S(
      "Check that your institution is FDIC- or NCUA-insured.",
      "जाँचें कि आपका संस्थान FDIC या NCUA से बीमित है।",
      "Verifica que tu institución esté asegurada por la FDIC o la NCUA.",
    ),
    sourceIds: ["fdic-deposit-insurance", "ncua-credit-unions"],
    cta: { kind: "ask", payload: "What is FDIC insurance?" },
    score: (p) => (p.banking.hasUSBankAccount === true ? 48 : null),
  },
  {
    id: "money-budget",
    category: "knowledge",
    title: S(
      "Build a simple monthly plan around what you send home",
      "घर भेजी जाने वाली राशि के आसपास एक सरल मासिक योजना बनाएँ",
      "Arma un plan mensual sencillo en torno a lo que envías a casa",
    ),
    why: S(
      "Remittances are a fixed commitment. Planning around them — rather than after them — makes a small emergency cushion possible without cutting what you send.",
      "घर भेजी जाने वाली राशि एक तय ज़िम्मेदारी है। इसके बाद नहीं, बल्कि इसके आसपास योजना बनाने से भेजी जाने वाली राशि घटाए बिना छोटी आपात बचत बन सकती है।",
      "Las remesas son un compromiso fijo. Planear alrededor de ellas — y no después — permite crear un pequeño colchón de emergencia sin reducir lo que envías.",
    ),
    action: S(
      "Automate a small transfer to savings on payday, before other spending.",
      "वेतन के दिन, अन्य खर्च से पहले, बचत में एक छोटी राशि स्वतः भेजें।",
      "Automatiza una pequeña transferencia a ahorros el día de pago, antes de otros gastos.",
    ),
    sourceIds: ["cfpb-budgeting"],
    cta: { kind: "ask", payload: "How much should I keep as an emergency fund?" },
    score: (p) =>
      p.remittance.sendsMoneyHome === true && p.employment.monthlyIncomeUsd !== null ? 62 : null,
  },
  {
    id: "know-basics",
    category: "knowledge",
    title: S(
      "Get comfortable with the vocabulary",
      "शब्दावली से परिचित हों",
      "Familiarízate con el vocabulario",
    ),
    why: S(
      "APR, APY, ACH, overdraft, utilization — these words decide what things cost, and they're rarely explained to newcomers in plain language.",
      "APR, APY, ACH, overdraft, utilization — ये शब्द तय करते हैं कि चीज़ें कितनी महँगी हैं, और नए लोगों को इन्हें आसान भाषा में शायद ही समझाया जाता है।",
      "APR, APY, ACH, sobregiro, utilization — estas palabras deciden cuánto cuestan las cosas, y rara vez se le explican a un recién llegado en lenguaje sencillo.",
    ),
    action: S(
      "Ask the assistant about any term you see — it will explain it using your own numbers.",
      "कोई भी शब्द दिखे तो सहायक से पूछें — वह आपके अपने आँकड़ों से समझाएगा।",
      "Pregunta al asistente por cualquier término que veas — lo explicará con tus propios números.",
    ),
    sourceIds: ["cfpb-ask-payments", "cfpb-credit-reports"],
    cta: { kind: "ask", payload: "Explain APR and APY with my numbers" },
    score: (p) => (p.credit.knowsCreditBasics === true ? null : 40),
  },
];

export type ScoredCandidate = { rule: RuleCandidate; score: number };

export function scoreCandidates(profile: FinancialProfile): ScoredCandidate[] {
  const stage = tenureStage(profile);
  return RULES.map((rule) => {
    const base = rule.score(profile);
    if (base === null) return null;
    // Tenure nudges: safety and access early, credit and optimisation later.
    let adj = 0;
    if (stage === "arriving" || stage === "settling") {
      if (rule.category === "safety" || rule.category === "banking" || rule.category === "identification") adj += 8;
      if (rule.category === "credit") adj -= 6;
    }
    if (stage === "building" || stage === "established") {
      if (rule.category === "credit") adj += 8;
      if (rule.category === "remittance") adj += 4;
      if (rule.category === "safety") adj -= 6;
    }
    return { rule, score: base + adj };
  })
    .filter((c): c is ScoredCandidate => c !== null)
    .sort((a, b) => b.score - a.score);
}

export const priorityFor = (score: number): Recommendation["priority"] =>
  score >= 85 ? "high" : score >= 60 ? "medium" : "low";

/**
 * Displayed priority is a function of rank as well as score. Relevance scores
 * cluster tightly once several rules fire at once, and a list where every item
 * says "do this first" tells the user nothing about where to start.
 */
export const priorityByRank = (index: number, score: number): Recommendation["priority"] => {
  if (score < 55) return "low";
  if (index <= 1) return "high";
  if (index <= 3) return "medium";
  return "low";
};

export function candidateToRecommendation(
  c: ScoredCandidate,
  locale: Locale,
  index = 0,
): Recommendation {
  return {
    id: c.rule.id,
    title: pick(c.rule.title, locale),
    priority: priorityByRank(index, c.score),
    why: pick(c.rule.why, locale),
    action: pick(c.rule.action, locale),
    category: c.rule.category,
    sourceIds: c.rule.sourceIds,
    cta: c.rule.cta,
  };
}
