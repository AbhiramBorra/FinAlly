import type { CorpusChunk } from "./types";
import { isApprovedSource } from "./sources";

/**
 * The retrievable content.
 *
 * HONESTY CONTRACT
 * ----------------
 * Every `body` below is an EDITORIAL SUMMARY written for this application from
 * the official page identified by `sourceId`. It is not a verbatim quote and
 * must never be presented as one. The UI labels every citation accordingly and
 * always links out to the authoritative page.
 *
 * Nothing here invents a policy, a fee, a rate, or a legal requirement. Where
 * requirements vary by institution, the text says so. Figures appear only where
 * they were read directly from the cited page.
 *
 * WHY CHUNKS RATHER THAN PAGES
 * ----------------------------
 * A landing page covers several topics; a claim is supported by one paragraph
 * of it. Chunking means a citation points at the passage that actually backs
 * the sentence, and it stops one broad page from dominating every query.
 */

export const CORPUS: CorpusChunk[] = [
  /* ------------------------- CFPB · bank accounts ------------------------ */
  {
    id: "cfpb-bank-accounts#identification",
    sourceId: "cfpb-bank-accounts",
    heading: "What identification banks accept",
    body: "Banks and credit unions must verify the identity of new customers, but the documents each institution accepts vary. Some accept a foreign passport, a consular identification card, or an ITIN rather than a Social Security number. Because the requirement is set institution by institution rather than nationally, the practical step is to ask a specific bank or credit union what they accept before applying.",
    topics: ["banking", "identification"],
    concepts: ["bank_account_opening", "itin", "ssn"],
  },
  {
    id: "cfpb-bank-accounts#fees",
    sourceId: "cfpb-bank-accounts",
    heading: "Account fees and how to avoid them",
    body: "Account costs differ widely between institutions: monthly maintenance fees, overdraft fees, ATM fees and minimum balance requirements are all set by the provider. Many institutions waive the monthly maintenance fee when wages arrive by direct deposit. Comparing the fee schedule of two or three institutions before opening is usually worth more than any single feature.",
    topics: ["banking", "fees", "direct-deposit"],
    concepts: ["account_fees", "overdraft", "ach_direct_deposit", "bank_account_opening"],
  },

  /* ---------------------- CFPB · credit reports -------------------------- */
  {
    id: "cfpb-credit-reports#what-it-is",
    sourceId: "cfpb-credit-reports",
    heading: "What a credit report is",
    body: "A credit report is a record of how you have borrowed and repaid money in the United States. Credit history generally does not transfer from another country, so most people who have recently arrived start with no U.S. credit file at all. Having no file is a different situation from having a poor record, and the steps that follow from it are different.",
    topics: ["credit", "credit-report"],
    concepts: ["credit_history"],
  },
  {
    id: "cfpb-credit-reports#scores-and-utilization",
    sourceId: "cfpb-credit-reports",
    heading: "How scores are calculated",
    body: "Scores are calculated from the information in the report, and payment history and amounts owed carry the most weight. Credit utilization — the share of your available revolving credit that you are using — is one of the largest single factors, and keeping it low is generally viewed favourably. You are entitled to free copies of your reports from the nationwide consumer reporting companies, and checking them catches errors early.",
    topics: ["credit", "credit-report"],
    concepts: ["credit_utilization", "credit_history"],
  },

  /* ------------------------- CFPB · credit cards ------------------------- */
  {
    id: "cfpb-credit-cards#secured",
    sourceId: "cfpb-credit-cards",
    heading: "Secured credit cards",
    body: "A secured credit card requires a refundable security deposit that typically sets the credit limit. Because the deposit lowers the lender's risk, secured cards are often available to people with no credit history. Used carefully — small purchases, paid in full each month — a card that reports to the consumer reporting companies can help establish a credit file. Deposits, terms and eligibility differ by issuer.",
    topics: ["credit", "secured-credit"],
    concepts: ["secured_credit_card", "credit_history"],
  },
  {
    id: "cfpb-credit-cards#apr",
    sourceId: "cfpb-credit-cards",
    heading: "APR and paying in full",
    body: "APR is the annual percentage rate charged on balances carried past the due date. Paying the full statement balance each month generally avoids interest on purchases entirely. Card agreements set out the APR, any annual fee, and the penalty terms, and these vary substantially between issuers.",
    topics: ["credit", "fees"],
    concepts: ["apr"],
  },

  /* ----------------------- CFPB · money transfers ------------------------ */
  {
    id: "cfpb-money-transfers#disclosures",
    sourceId: "cfpb-money-transfers",
    heading: "What a provider must disclose",
    body: "Providers of international money transfers are required to give consumers specific information before payment, including the fees and taxes that apply to the transfer. The disclosure exists so the total cost is visible up front rather than only after the money has moved.",
    topics: ["remittance", "fees", "consumer-protection"],
    concepts: ["remittance_rights", "exchange_rate_markup"],
  },
  {
    id: "cfpb-money-transfers#errors",
    sourceId: "cfpb-money-transfers",
    heading: "When a transfer goes wrong",
    body: "If an error occurs, a remittance transfer provider must investigate it within 90 days and notify you of the result. Consumers have federal protections on international transfers and can submit a complaint to the CFPB if a provider does not resolve the problem.",
    topics: ["remittance", "consumer-protection"],
    concepts: ["remittance_rights"],
  },
  {
    id: "cfpb-sending-money#compare-on-received",
    sourceId: "cfpb-sending-money",
    heading: "Comparing the real cost of a transfer",
    body: "Comparing only the advertised transfer fee can be misleading. A transfer marketed as 'no fee' may apply an exchange rate well below the mid-market rate, so the recipient ends up with less than they would from a provider charging a visible fee. The comparison that matters is the amount the recipient actually receives. Consumers also generally have the right to cancel a transfer within a short window.",
    topics: ["remittance", "fees", "consumer-protection"],
    concepts: ["exchange_rate_markup", "remittance_rights"],
  },

  /* ---------------------------- CFPB · fraud ----------------------------- */
  {
    id: "cfpb-fraud#impersonation",
    sourceId: "cfpb-fraud",
    heading: "Agency-impersonation scams",
    body: "People who have recently arrived are frequently targeted by scams, including callers impersonating government agencies and demanding immediate payment by gift card or wire transfer, and people offering to 'fix' immigration or credit status for a fee. Government agencies do not call to demand instant payment or threaten arrest over the phone.",
    topics: ["fraud", "consumer-protection"],
    concepts: ["scams"],
  },
  {
    id: "cfpb-fraud#protecting-credentials",
    sourceId: "cfpb-fraud",
    heading: "Protecting your accounts",
    body: "Never share account credentials, one-time passcodes, or full account numbers with someone who contacted you, however plausible the reason sounds. Money sent by wire transfer or gift card is very difficult to recover once it has moved. Identity theft is easier to contain when reports and account statements are reviewed regularly.",
    topics: ["fraud", "consumer-protection"],
    concepts: ["scams"],
  },

  /* -------------------------- CFPB · prepaid ----------------------------- */
  {
    id: "cfpb-prepaid-cards#terms-vary",
    sourceId: "cfpb-prepaid-cards",
    heading: "Prepaid accounts differ from each other",
    body: "Not all prepaid cards are the same: each card has its own set of terms and fees, and most charge for some combination of account maintenance, purchases and withdrawals. Reading the fee disclosure before choosing is the only reliable way to compare them.",
    topics: ["banking", "fees"],
    concepts: ["account_fees", "bank_account_opening"],
  },
  {
    id: "cfpb-prepaid-cards#protections",
    sourceId: "cfpb-prepaid-cards",
    heading: "Protections on prepaid accounts",
    body: "Federal protections apply to prepaid accounts: if a card is lost or stolen there is a route to recovering the funds, and an employer cannot require you to receive wages on a particular payroll card. Fee-disclosure rules exist so the costs can be compared before you commit.",
    topics: ["banking", "consumer-protection", "fees"],
    concepts: ["scams"],
  },

  /* ------------------------ CFPB · debt collection ----------------------- */
  {
    id: "cfpb-debt-collection#rights",
    sourceId: "cfpb-debt-collection",
    heading: "Your rights with debt collectors",
    body: "Laws limit what debt collectors may say and do. You can ask a collector to stop contacting you, and if you dispute owing the debt you should tell the collector so. Certain benefits, including Social Security and VA benefits, are protected from seizure in most circumstances. Complaints about collection practices can be submitted to the CFPB.",
    topics: ["consumer-protection", "credit"],
    concepts: ["scams"],
  },

  /* ---------------------------- CFPB · Ask ------------------------------- */
  {
    id: "cfpb-ask#ach-direct-deposit",
    sourceId: "cfpb-ask",
    heading: "Direct deposit and ACH",
    body: "Direct deposit is an electronic payment of wages straight into a bank account, usually over the ACH network — the system U.S. banks use to move money between accounts in batches. ACH transfers are typically free or low cost but take one to a few business days to settle.",
    topics: ["direct-deposit", "banking"],
    concepts: ["ach_direct_deposit"],
  },
  {
    id: "cfpb-ask#overdraft-apy",
    sourceId: "cfpb-ask",
    heading: "Overdraft, APR and APY",
    body: "An overdraft happens when a transaction exceeds your available balance; whether the transaction is allowed and what fee applies depend on the account and on choices made when opening it. APY (annual percentage yield) is the yearly return on a savings balance including compounding, whereas APR is the yearly cost of borrowing.",
    topics: ["banking", "fees"],
    concepts: ["account_fees", "overdraft", "apy", "apr"],
  },

  /* --------------------------------- IRS --------------------------------- */
  {
    id: "irs-itin#what-it-is",
    sourceId: "irs-itin",
    heading: "What an ITIN is",
    body: "An ITIN is a nine-digit tax processing number issued by the IRS to people who need a U.S. taxpayer identification number for federal tax purposes but are not eligible for a Social Security number. It exists for tax administration: it does not authorise work in the United States and does not by itself change immigration status.",
    topics: ["itin", "identification"],
    concepts: ["itin"],
  },
  {
    id: "irs-itin#acceptance",
    sourceId: "irs-itin",
    heading: "Where an ITIN is accepted",
    body: "The IRS page covers eligibility, how to apply, processing timelines and renewal. Separately, some financial institutions accept an ITIN as an identification number when opening an account, but that acceptance is set by each institution rather than by the IRS.",
    topics: ["itin", "identification", "banking"],
    concepts: ["itin", "bank_account_opening"],
  },
  {
    id: "irs-international-taxpayers#overview",
    sourceId: "irs-international-taxpayers",
    heading: "Entering the U.S. tax system",
    body: "The IRS publishes a dedicated entry point for people who are new to U.S. tax obligations, covering foreign individuals with U.S. income and U.S. taxpayers with income abroad, along with tax treaties and ITIN applications. It is the starting point for working out which filing obligations apply.",
    topics: ["itin", "identification"],
    concepts: ["itin"],
  },

  /* --------------------------------- SSA --------------------------------- */
  {
    id: "ssa-number-card#what-it-is",
    sourceId: "ssa-number-card",
    heading: "Social Security numbers",
    body: "The Social Security Administration issues Social Security numbers and cards. Whether and when a person can obtain an SSN depends on their immigration and work-authorisation status, which the SSA determines. An SSN is used for wage reporting and is requested by many financial institutions, though it is not universally required to open an account.",
    topics: ["ssn", "identification"],
    concepts: ["ssn"],
  },
  {
    id: "ssa-number-card#after-you-get-one",
    sourceId: "ssa-number-card",
    heading: "After you receive an SSN",
    body: "If you obtain an SSN after opening financial accounts, institutions commonly ask you to update your records with them. The process for doing so is set by each institution, so the reliable step is to contact each bank or card issuer and ask what they need.",
    topics: ["ssn", "identification", "banking"],
    concepts: ["ssn", "credit_history"],
  },

  /* --------------------------------- FDIC -------------------------------- */
  {
    id: "fdic-deposit-insurance#coverage",
    sourceId: "fdic-deposit-insurance",
    heading: "What deposit insurance covers",
    body: "FDIC deposit insurance protects money at an insured bank if the bank fails. Deposits are automatically insured to at least $250,000 per depositor, per insured bank, for each account ownership category. Coverage is automatic when you open a deposit account at an insured bank — there is nothing to buy and no form to file.",
    topics: ["banking", "consumer-protection"],
    concepts: ["fdic_insurance"],
  },
  {
    id: "fdic-deposit-insurance#not-covered",
    sourceId: "fdic-deposit-insurance",
    heading: "What deposit insurance does not cover",
    body: "Deposit insurance applies to deposit products such as checking accounts, savings accounts, money market deposit accounts and certificates of deposit. It does not cover mutual funds, stocks or crypto assets. Money held with a non-bank payment app is not necessarily protected in the same way, which is worth checking before keeping a balance there.",
    topics: ["banking", "consumer-protection"],
    concepts: ["fdic_insurance"],
  },
  {
    id: "fdic-consumer-resources#hub",
    sourceId: "fdic-consumer-resources",
    heading: "FDIC consumer resources",
    body: "The FDIC publishes a consumer resource centre covering opening and using deposit accounts, understanding fees, and how to raise a complaint about an insured institution. It is the authoritative starting point for questions about how a U.S. bank is supposed to treat you.",
    topics: ["banking", "consumer-protection", "fees"],
    concepts: ["account_fees", "bank_account_opening", "fdic_insurance"],
  },

  /* --------------------------------- NCUA -------------------------------- */
  {
    id: "ncua-about-credit-unions#what-they-are",
    sourceId: "ncua-about-credit-unions",
    heading: "What a credit union is",
    body: "A credit union is a not-for-profit financial institution that accepts deposits, makes loans and provides other financial services. Membership is based on a common bond, which may be an employer, a family connection, a geographic area or membership of a particular group. Because members are the owners, credit unions often offer lower fees and more flexible account-opening requirements than large banks.",
    topics: ["banking", "consumer-protection"],
    concepts: ["bank_account_opening", "fdic_insurance"],
  },
  {
    id: "ncua-mycreditunion#share-insurance",
    sourceId: "ncua-mycreditunion",
    heading: "Share insurance at credit unions",
    body: "Deposits at federally insured credit unions are protected by share insurance administered by the National Credit Union Administration, the credit-union equivalent of FDIC deposit insurance. The NCUA also publishes financial-education material and a share insurance estimator for working out coverage.",
    topics: ["banking", "consumer-protection"],
    concepts: ["fdic_insurance"],
  },

  /* -------------------------------- USCIS -------------------------------- */
  {
    id: "uscis-i9-central#employment-verification",
    sourceId: "uscis-i9-central",
    heading: "Documents for employment verification",
    body: "USCIS publishes the lists of documents an employer may accept to verify identity and employment authorisation on Form I-9. This is an employment-verification framework and nothing more: it does not determine what a bank will accept to open an account, and it is not a statement about anyone's immigration status or eligibility. Financial institutions set their own identification requirements independently.",
    topics: ["identification"],
    concepts: ["bank_account_opening", "ssn"],
  },
];

/** Fail fast if a chunk ever references a source that is not on the allowlist. */
const orphaned = CORPUS.filter((c) => !isApprovedSource(c.sourceId));
if (orphaned.length > 0) {
  throw new Error(
    `Corpus chunks reference unapproved sources: ${orphaned.map((c) => c.id).join(", ")}`,
  );
}

export const chunkById = (id: string): CorpusChunk | null =>
  CORPUS.find((c) => c.id === id) ?? null;

export const chunksForSource = (sourceId: string): CorpusChunk[] =>
  CORPUS.filter((c) => c.sourceId === sourceId);
