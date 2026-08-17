import type { Recommendation } from "@/lib/types";

export type LessonBlueprint = {
  title: string;
  summary: string;
  objectives: string[];
  sections: Array<{
    title: string;
    introduction: string;
    subsections: Array<{
      title: string;
      explanation: string;
      example: string | null;
      keyPoints: string[];
    }>;
  }>;
  quiz: Array<{
    id: string;
    question: string;
    options: string[];
    correctOption: number;
    explanation: string;
  }>;
};

const BLUEPRINTS: Record<Recommendation["category"], LessonBlueprint> = {
  identification: {
    title: "Identification in the U.S. financial system",
    summary:
      "Learn what SSNs, ITINs, passports, and institution-specific identity checks do—and what they do not do.",
    objectives: [
      "Tell the difference between an SSN and an ITIN",
      "Understand why acceptable bank documents vary",
      "Know how to protect identity information",
    ],
    sections: [
      {
        title: "The identifiers you may encounter",
        introduction:
          "An identifier can serve a narrow purpose. It does not automatically prove every other kind of eligibility.",
        subsections: [
          {
            title: "SSN and ITIN are not interchangeable",
            explanation:
              "The Social Security Administration issues SSNs. The IRS issues ITINs for federal tax processing to people who need a taxpayer identification number but are not eligible for an SSN. An ITIN does not authorize work or change immigration status.",
            example:
              "A person may use an ITIN for a tax return while separately asking a bank which identity documents it accepts.",
            keyPoints: [
              "SSA decides SSN issuance",
              "The IRS issues ITINs for tax processing",
              "Neither number should be shared casually",
            ],
          },
          {
            title: "A passport can identify you without replacing a tax ID",
            explanation:
              "Some banks and credit unions accept a foreign passport, consular ID, or ITIN during account opening. Each institution sets its own accepted-document list, so a rule at one bank may not apply at another.",
            example:
              "Before applying, call two institutions and ask for their exact identification checklist.",
            keyPoints: [
              "Ask before applying",
              "Requirements vary by institution",
              "Bring only the documents requested",
            ],
          },
        ],
      },
      {
        title: "Using identifiers safely",
        introduction:
          "Financial institutions may need to verify you, but scammers also ask for the same information.",
        subsections: [
          {
            title: "Verify who is asking",
            explanation:
              "Do not give a full SSN, ITIN, account number, password, or one-time passcode to someone who contacted you unexpectedly. Navigate to the institution's official site or call the number on your card or statement.",
            example:
              "If a caller says your SSN is suspended and demands payment, hang up and contact the agency through its official website.",
            keyPoints: ["Pause before sharing", "Use an independently verified contact method"],
          },
        ],
      },
    ],
    quiz: [
      {
        id: "identification-1",
        question: "What is an ITIN mainly used for?",
        options: ["Federal tax processing", "Work authorization", "A credit score"],
        correctOption: 0,
        explanation:
          "The IRS issues an ITIN for federal tax processing. It does not itself authorize work or create credit history.",
      },
      {
        id: "identification-2",
        question: "Who decides which identity documents a bank accepts?",
        options: ["Every employer", "The specific financial institution", "A money-transfer provider"],
        correctOption: 1,
        explanation:
          "Banks and credit unions verify identity, but their accepted-document lists can differ.",
      },
      {
        id: "identification-3",
        question: "What should you do when an unexpected caller asks for your full SSN?",
        options: ["Share it quickly", "Send a photo instead", "End the call and verify independently"],
        correctOption: 2,
        explanation:
          "Use a trusted number or official website that you found independently before sharing sensitive information.",
      },
    ],
  },
  banking: {
    title: "Opening and using a U.S. bank account",
    summary:
      "Learn how banks and credit unions differ, how deposit insurance works, and how to compare an account's real cost.",
    objectives: [
      "Compare a bank with a credit union",
      "Recognize FDIC and NCUA insurance",
      "Read an account fee schedule",
    ],
    sections: [
      {
        title: "Choosing a safe place for your money",
        introduction:
          "A checking account is designed for everyday payments. A savings account is designed for money you do not need to spend immediately.",
        subsections: [
          {
            title: "Bank or credit union?",
            explanation:
              "Banks and credit unions can both offer checking, savings, cards, and transfers. Credit unions are member-owned and have membership rules. Compare access, fees, support, and accepted identification—not just the logo.",
            example:
              "Compare one nearby credit union with one bank using the same checklist before applying.",
            keyPoints: ["Check eligibility", "Compare fees", "Ask which identification is accepted"],
          },
          {
            title: "Deposit insurance",
            explanation:
              "FDIC insurance protects eligible deposits at insured banks if the bank fails. NCUA share insurance provides similar protection at federally insured credit unions. Insurance is automatic at an insured institution.",
            example:
              "Use the FDIC BankFind or NCUA locator rather than trusting an advertisement that only says 'bank-like.'",
            keyPoints: ["Confirm the institution is insured", "Payment-app balances may be protected differently"],
          },
        ],
      },
      {
        title: "The real cost of an account",
        introduction:
          "An account advertised as free can still have avoidable or conditional costs.",
        subsections: [
          {
            title: "Fees and balance rules",
            explanation:
              "Look for monthly maintenance, overdraft, out-of-network ATM, wire, and minimum-balance terms. Some institutions waive a monthly fee when wages arrive by direct deposit.",
            example:
              "A $0 monthly fee may require direct deposit; without it, the same account may charge each month.",
            keyPoints: ["Read the fee schedule", "Ask how to avoid each fee", "Turn on balance alerts"],
          },
        ],
      },
    ],
    quiz: [
      {
        id: "banking-1",
        question: "What protects eligible deposits at an insured U.S. bank?",
        options: ["FDIC insurance", "A credit score", "A card network"],
        correctOption: 0,
        explanation: "FDIC insurance protects eligible deposits held at FDIC-insured banks.",
      },
      {
        id: "banking-2",
        question: "What is the safest way to learn whether a bank accepts your passport or ITIN?",
        options: ["Assume every bank is the same", "Ask the specific institution", "Ask a remittance company"],
        correctOption: 1,
        explanation: "Accepted identity documents vary by institution, so ask before applying.",
      },
      {
        id: "banking-3",
        question: "Which item belongs on an account-comparison checklist?",
        options: ["Only the app color", "Only the sign-up gift", "Monthly, overdraft, and ATM fees"],
        correctOption: 2,
        explanation: "Recurring and conditional fees determine what the account really costs.",
      },
    ],
  },
  credit: {
    title: "Building U.S. credit from no file",
    summary:
      "Learn what a credit report records, why no credit is not bad credit, and how careful card use can build history.",
    objectives: [
      "Distinguish a credit report from a credit score",
      "Explain credit utilization and APR",
      "Evaluate a secured card safely",
    ],
    sections: [
      {
        title: "Your U.S. credit file",
        introduction:
          "Credit history generally does not transfer between countries, so a newcomer may begin with no U.S. file.",
        subsections: [
          {
            title: "No file is not bad credit",
            explanation:
              "A credit report records U.S. borrowing and repayment activity. A score is calculated from report information. With no file, a scoring model may not have enough information to produce a score.",
            example:
              "A lender saying it cannot find a score does not mean the report contains missed payments.",
            keyPoints: ["Report means record", "Score means calculated estimate", "No file is a starting point"],
          },
          {
            title: "The habits that matter",
            explanation:
              "Paying on time and keeping revolving balances low relative to the limit are important. Credit utilization is the share of your revolving limit currently in use.",
            example: "A $100 balance on a $1,000 limit means 10% utilization.",
            keyPoints: ["Pay on time", "Keep balances manageable", "Review reports for errors"],
          },
        ],
      },
      {
        title: "Using a card as a building tool",
        introduction:
          "A credit card is borrowed money, even when it looks like an everyday payment card.",
        subsections: [
          {
            title: "Secured cards and APR",
            explanation:
              "A secured card usually requires a refundable deposit that helps set the limit. Confirm that the issuer reports activity to the nationwide consumer reporting companies. APR is the annualized price of carrying a balance; paying the full statement balance generally avoids purchase interest.",
            example:
              "Use a secured card for one small recurring bill, then automate payment of the full statement balance.",
            keyPoints: ["Compare annual fees", "Confirm reporting", "Pay the statement balance in full"],
          },
        ],
      },
    ],
    quiz: [
      {
        id: "credit-1",
        question: "What does having no U.S. credit file mean?",
        options: ["You definitely have bad credit", "There may not be enough U.S. history to score", "You cannot open a bank account"],
        correctOption: 1,
        explanation: "No file means limited or no reportable U.S. borrowing history, not a record of bad payments.",
      },
      {
        id: "credit-2",
        question: "What is credit utilization?",
        options: ["The share of a revolving limit in use", "Your annual income", "The card's deposit"],
        correctOption: 0,
        explanation: "Utilization compares the reported revolving balance with the available revolving limit.",
      },
      {
        id: "credit-3",
        question: "Which habit generally avoids purchase interest?",
        options: ["Paying only the minimum", "Ignoring the statement", "Paying the full statement balance by the due date"],
        correctOption: 2,
        explanation: "Paying the full statement balance by the due date generally avoids purchase interest.",
      },
    ],
  },
  remittance: {
    title: "Comparing international money transfers",
    summary:
      "Learn to compare fees, exchange-rate markups, final payout, delivery, and consumer protections as one complete quote.",
    objectives: [
      "Calculate what the recipient actually receives",
      "Recognize an exchange-rate markup",
      "Know what to save if a transfer goes wrong",
    ],
    sections: [
      {
        title: "The complete cost of a transfer",
        introduction:
          "The visible service fee is only one part of the cost.",
        subsections: [
          {
            title: "Fee, rate, and final payout",
            explanation:
              "A provider can charge a fee and can also offer an exchange rate below the mid-market reference rate. Compare the final amount delivered in the target currency after every disclosed fee and tax.",
            example:
              "A no-fee quote can deliver less than a quote with a visible fee if its exchange rate is worse.",
            keyPoints: ["Compare final payout", "Check the rate", "Check fees and taxes"],
          },
          {
            title: "Speed and payout method",
            explanation:
              "Fast delivery can cost more, and bank deposit, cash pickup, and mobile wallet options can have different prices or availability. Compare quotes with the same funding and payout method.",
            example:
              "A debit-card-funded instant transfer should not be compared directly with a slower bank-funded quote without noting the difference.",
            keyPoints: ["Match funding methods", "Match payout methods", "Treat delivery estimates as estimates"],
          },
        ],
      },
      {
        title: "Before and after you send",
        introduction:
          "International remittance rules require important disclosures and provide error-resolution rights.",
        subsections: [
          {
            title: "Keep the disclosure and receipt",
            explanation:
              "Review the amount sent, exchange rate, fees, taxes, recipient amount, and estimated availability before paying. Save the receipt and report errors promptly through the provider's official support channel.",
            example: "Take a screenshot or save the receipt number until the recipient confirms delivery.",
            keyPoints: ["Review before paying", "Save the receipt", "Use official support"],
          },
        ],
      },
    ],
    quiz: [
      {
        id: "remittance-1",
        question: "Which number is best for comparing the complete value of two transfers?",
        options: ["The advertised fee alone", "The final recipient amount", "The provider's ad budget"],
        correctOption: 1,
        explanation: "The final recipient amount captures both the fee and the provider's exchange rate.",
      },
      {
        id: "remittance-2",
        question: "Can a 'no fee' transfer still cost more?",
        options: ["Yes, through a weaker exchange rate", "No, never", "Only if it is instant"],
        correctOption: 0,
        explanation: "A rate below the mid-market reference can reduce the payout even when the visible fee is zero.",
      },
      {
        id: "remittance-3",
        question: "What should you keep after sending?",
        options: ["Only the advertisement", "Nothing", "The disclosure and receipt"],
        correctOption: 2,
        explanation: "The disclosure and receipt contain the details needed to track or dispute the transfer.",
      },
    ],
  },
  income: {
    title: "Understanding pay and direct deposit",
    summary:
      "Learn how money moves from an employer to your account and how to read the difference between gross and take-home pay.",
    objectives: ["Explain direct deposit and ACH", "Read the main parts of a pay statement", "Protect routing and account details"],
    sections: [
      {
        title: "From wages to your account",
        introduction: "A pay statement explains how your employer calculated the amount that reached you.",
        subsections: [
          {
            title: "Gross pay, deductions, and net pay",
            explanation:
              "Gross pay is earnings before deductions. Deductions can include taxes and elected benefits. Net pay is the amount left after deductions. Review every pay period for unexpected changes.",
            example: "If gross pay stays the same but net pay changes, compare the deduction lines first.",
            keyPoints: ["Gross comes before deductions", "Net is take-home pay", "Keep pay statements"],
          },
          {
            title: "Direct deposit and ACH",
            explanation:
              "Direct deposit sends wages electronically to a checking or savings account, commonly through the ACH network. An employer may ask for a routing number and account number using a secure form.",
            example: "Use the numbers shown in your bank's official app or on its direct-deposit form.",
            keyPoints: ["Confirm the account details", "Use the employer's official process", "Check the first deposit"],
          },
        ],
      },
      {
        title: "Turning income into a plan",
        introduction: "A useful budget starts with the money that actually arrives and the commitments that must be paid.",
        subsections: [
          {
            title: "Plan around real obligations",
            explanation:
              "List housing, food, transportation, debt, remittances, and savings. Percentage frameworks can be a starting point, but your actual costs and family commitments should determine the final amounts.",
            example: "Treat a regular remittance as a planned obligation instead of whatever is left at month-end.",
            keyPoints: ["Use net income", "Include remittances", "Adjust the plan when income changes"],
          },
        ],
      },
    ],
    quiz: [
      { id: "income-1", question: "What is net pay?", options: ["Pay before deductions", "Pay after deductions", "Only overtime pay"], correctOption: 1, explanation: "Net pay is the amount remaining after deductions." },
      { id: "income-2", question: "What network commonly carries direct deposits?", options: ["ACH", "A credit bureau", "A gift-card network"], correctOption: 0, explanation: "Direct deposit commonly moves through the ACH network." },
      { id: "income-3", question: "Which amount is usually the safer starting point for a monthly spending plan?", options: ["A hoped-for bonus", "Gross annual pay", "Net pay that actually arrives"], correctOption: 2, explanation: "A plan should begin with the income available after deductions." },
    ],
  },
  safety: {
    title: "Protecting your money and identity",
    summary:
      "Learn how to spot impersonation scams, verify institutions, and respond without being rushed.",
    objectives: ["Recognize common pressure tactics", "Verify a financial institution", "Respond safely to suspicious contact"],
    sections: [
      {
        title: "How financial scams create pressure",
        introduction: "Scammers often use urgency, authority, or familiarity to stop you from checking their story.",
        subsections: [
          {
            title: "Impersonation and unusual payment requests",
            explanation:
              "Be suspicious of unexpected demands for immediate payment, especially by gift card, wire, crypto, or a payment app. Government agencies do not call to demand instant payment or threaten arrest over the phone.",
            example: "A caller says you must buy gift cards today to protect your immigration status. End the call.",
            keyPoints: ["Urgency is a warning sign", "Unusual payment methods are a warning sign", "Verify independently"],
          },
          {
            title: "Affinity scams",
            explanation:
              "A shared language, hometown, workplace, or community does not make an offer safe. Verify credentials and terms just as carefully as you would with a stranger.",
            example: "A community contact promises guaranteed credit approval for an upfront cash fee.",
            keyPoints: ["Trust does not replace verification", "Guaranteed outcomes are suspicious"],
          },
        ],
      },
      {
        title: "A calm response plan",
        introduction: "You do not need to decide during an unexpected call or message.",
        subsections: [
          {
            title: "Stop, verify, document",
            explanation:
              "Stop the conversation, find the official contact information yourself, and document what happened. If money or credentials were exposed, contact the relevant institution quickly through an official channel.",
            example: "Do not call the number in a suspicious text; open the official banking app instead.",
            keyPoints: ["Do not click", "Do not share one-time codes", "Contact the institution directly"],
          },
        ],
      },
    ],
    quiz: [
      { id: "safety-1", question: "Which request is a major scam warning sign?", options: ["Pay immediately by gift card", "Review a statement", "Visit an official branch"], correctOption: 0, explanation: "Immediate payment by gift card or wire is a common impersonation-scam tactic." },
      { id: "safety-2", question: "How should you contact a bank after a suspicious text?", options: ["Reply to the text", "Use independently verified official contact information", "Send your password"], correctOption: 1, explanation: "Use the official app, card, statement, or website to find contact information." },
      { id: "safety-3", question: "Does a shared language make a financial offer safe?", options: ["Always", "Only online", "No—verify it independently"], correctOption: 2, explanation: "Affinity can be used to create false trust; independently verify the person and offer." },
    ],
  },
  knowledge: {
    title: "Building a practical financial foundation",
    summary:
      "Learn how to turn income, family commitments, and short-term goals into a plan that can adjust as life changes.",
    objectives: ["Separate fixed, flexible, and future needs", "Build a starter emergency cushion", "Choose a safe savings location"],
    sections: [
      {
        title: "A budget that fits real life",
        introduction: "A budget is a decision tool, not a test you pass or fail.",
        subsections: [
          {
            title: "Three useful groups",
            explanation:
              "Group money into needs, flexible spending, and future goals. A percentage rule can help you begin, but rent, immigration-related transitions, remittances, and irregular income may require different proportions.",
            example: "Place a regular transfer to family in the plan before deciding what is available for flexible spending.",
            keyPoints: ["Start with net income", "Name real obligations", "Review monthly"],
          },
          {
            title: "Emergency savings in stages",
            explanation:
              "Begin with a reachable starter cushion, then work toward enough to cover several months of essential expenses. The right target depends on job stability, household needs, and access to support—not income alone.",
            example: "Automate a small payday transfer and increase it after a raise or a fee is eliminated.",
            keyPoints: ["Start small", "Automate when possible", "Base the long-term target on essential expenses"],
          },
        ],
      },
      {
        title: "Where savings belongs",
        introduction: "Emergency money should be accessible, low risk, and separated from everyday spending when practical.",
        subsections: [
          {
            title: "Insurance and APY",
            explanation:
              "Use an FDIC-insured bank or federally insured credit union and confirm the product is a deposit account. APY describes the annual yield including compounding; compare it together with fees, access, and minimum-balance rules.",
            example: "A higher APY is not useful if monthly fees consume the interest or access rules do not fit your needs.",
            keyPoints: ["Confirm insurance", "Compare APY and fees", "Keep emergency funds accessible"],
          },
        ],
      },
    ],
    quiz: [
      { id: "knowledge-1", question: "What should determine a long-term emergency-fund target?", options: ["Essential expenses and personal stability", "A social-media post", "Your credit-card limit"], correctOption: 0, explanation: "Essential expenses, household needs, job stability, and available support make the target personal." },
      { id: "knowledge-2", question: "What does APY describe?", options: ["A tax ID", "Annual savings yield including compounding", "A transfer fee"], correctOption: 1, explanation: "APY expresses annual yield and accounts for compounding." },
      { id: "knowledge-3", question: "What makes a budgeting percentage useful?", options: ["It can never change", "It guarantees savings", "It is a starting point that you adapt"], correctOption: 2, explanation: "A framework is useful only when adapted to actual income, costs, and obligations." },
    ],
  },
};

export function blueprintFor(recommendation: Recommendation): LessonBlueprint {
  return BLUEPRINTS[recommendation.category];
}
