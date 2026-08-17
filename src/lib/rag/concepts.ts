import type { Locale, Localized } from "@/lib/types";
import type { FinancialTopic } from "./sources";

/**
 * The cross-lingual retrieval channel.
 *
 * WHY THIS EXISTS
 * ---------------
 * The corpus is English. BM25 over English text scores a Hindi, Arabic or
 * Bengali query at almost exactly zero — lexical retrieval simply does not
 * fire for 9 of our 10 languages. That is not a ranking problem, it is total
 * retrieval failure, and it would silently degrade every non-English answer to
 * "I don't have a source for that".
 *
 * So each concept carries aliases in every supported language. A query in any
 * language resolves to concept keys, concept keys resolve to topics, and topics
 * resolve to chunks. This is the "semantic" half of hybrid retrieval: it is
 * orthogonal to word overlap and it carries the non-English load.
 *
 * `kernel` is the offline explanation. Where a language has no reviewed kernel
 * the caller falls back to English and says so — see agent.ts CORPUS_IS_ENGLISH.
 */

export interface ConceptAnchor {
  key: string;
  /** The English term, always preserved in output — it's what a bank will say. */
  term: string;
  topics: FinancialTopic[];
  /** Source ids in the approved registry that support this concept. */
  sourceIds: string[];
  /** Match terms per language. Lowercased at match time. */
  aliases: Partial<Record<Locale, string[]>>;
  kernel: Localized<string>;
}

export const CONCEPTS: ConceptAnchor[] = [
  {
    key: "credit_utilization",
    term: "credit utilization",
    topics: ["credit", "credit-report", "secured-credit"],
    sourceIds: ["cfpb-credit-reports", "cfpb-credit-cards"],
    aliases: {
      en: ["credit utilization", "utilisation", "utilization rate", "how much of my limit"],
      zh: ["信用额度使用率", "信用卡使用率", "额度使用"],
      hi: ["क्रेडिट उपयोग", "क्रेडिट यूटिलाइज़ेशन", "सीमा का उपयोग"],
      es: ["uso del crédito", "utilización del crédito", "utilizacion de credito"],
      ar: ["نسبة استخدام الائتمان", "استخدام الائتمان"],
      fr: ["taux d'utilisation du crédit", "utilisation du credit"],
      bn: ["ক্রেডিট ব্যবহারের হার", "ক্রেডিট ইউটিলাইজেশন"],
      pt: ["uso do crédito", "utilização do crédito", "utilizacao do credito"],
      ru: ["использование кредитного лимита", "кредитная нагрузка"],
      ur: ["کریڈٹ استعمال", "کریڈٹ کی حد کا استعمال"],
    },
    kernel: {
      en: "Credit utilization is the share of your available credit limit that you are actually using. If your card limit is $500 and your balance is $150, your utilization is 30%. Lower is generally viewed more favourably.",
      zh: "Credit utilization（信用额度使用率）指的是你实际使用了多少可用额度。如果卡的额度是 $500，欠款是 $150，使用率就是 30%。一般来说，比例越低越好。",
      hi: "Credit utilization (क्रेडिट उपयोग दर) का मतलब है कि आपकी उपलब्ध क्रेडिट सीमा का कितना हिस्सा आप वास्तव में इस्तेमाल कर रहे हैं। अगर कार्ड की सीमा $500 है और बकाया $150 है, तो utilization 30% है। इसे कम रखना आम तौर पर बेहतर माना जाता है।",
      es: "El credit utilization (uso del crédito) es la parte de tu límite de crédito disponible que realmente estás usando. Si tu límite es $500 y tu saldo es $150, tu utilization es 30%. Mantenerlo bajo suele verse de forma más favorable.",
      ar: "‏credit utilization (نسبة استخدام الائتمان) هي حصة الحد الائتماني المتاح التي تستخدمها فعليًا. إذا كان حد بطاقتك 500 دولار ورصيدك المستحق 150 دولارًا، فالنسبة 30%. الأقل يُنظر إليه عادةً بشكل أفضل.",
      fr: "Le credit utilization (taux d'utilisation du crédit) est la part de votre limite de crédit disponible que vous utilisez réellement. Si votre limite est de 500 $ et votre solde de 150 $, votre taux est de 30 %. Un taux faible est généralement mieux perçu.",
      bn: "Credit utilization (ক্রেডিট ব্যবহারের হার) মানে আপনার উপলব্ধ ক্রেডিট সীমার কতটা আপনি আসলে ব্যবহার করছেন। কার্ডের সীমা $500 আর বকেয়া $150 হলে utilization ৩০%। কম রাখাই সাধারণত ভালো বিবেচিত হয়।",
      pt: "O credit utilization (uso do crédito) é a parcela do seu limite disponível que você realmente está usando. Se o limite é $500 e o saldo é $150, a utilization é 30%. Manter baixo costuma ser visto de forma mais favorável.",
      ru: "Credit utilization (использование кредитного лимита) — это доля доступного лимита, которую вы реально используете. Если лимит карты $500, а задолженность $150, показатель равен 30%. Чем ниже, тем обычно лучше.",
      ur: "‏Credit utilization (کریڈٹ استعمال کی شرح) کا مطلب ہے کہ آپ اپنی دستیاب کریڈٹ حد کا کتنا حصہ حقیقت میں استعمال کر رہے ہیں۔ اگر کارڈ کی حد $500 ہے اور واجب الادا رقم $150 ہے تو utilization 30% ہے۔ اسے کم رکھنا عموماً بہتر سمجھا جاتا ہے۔",
    },
  },
  {
    key: "secured_credit_card",
    term: "secured credit card",
    topics: ["credit", "secured-credit"],
    sourceIds: ["cfpb-credit-cards", "cfpb-credit-reports"],
    aliases: {
      en: ["secured credit card", "secured card", "deposit card"],
      zh: ["担保信用卡", "抵押信用卡", "押金信用卡"],
      hi: ["सिक्योर्ड कार्ड", "सिक्योर्ड क्रेडिट कार्ड", "जमा वाला कार्ड"],
      es: ["tarjeta asegurada", "tarjeta con garantía", "tarjeta garantizada"],
      ar: ["بطاقة ائتمان مضمونة", "بطاقة مضمونة"],
      fr: ["carte de crédit garantie", "carte garantie"],
      bn: ["সিকিওরড ক্রেডিট কার্ড", "জামানত কার্ড"],
      pt: ["cartão garantido", "cartao com garantia"],
      ru: ["обеспеченная кредитная карта", "карта с депозитом"],
      ur: ["سیکیورڈ کریڈٹ کارڈ", "ضمانتی کارڈ"],
    },
    kernel: {
      en: "A secured credit card requires a refundable deposit that usually becomes your credit limit. Because the deposit lowers the lender's risk, these cards are often available with no U.S. credit history.",
      zh: "Secured credit card（担保信用卡）需要一笔可退还的押金，这笔押金通常就是你的信用额度。押金降低了发卡机构的风险，因此即使没有美国信用记录通常也能申请。",
      hi: "Secured credit card के लिए एक refundable जमा (deposit) देनी होती है, जो आम तौर पर आपकी credit limit बन जाती है। जमा से बैंक का जोखिम कम होता है, इसलिए यह कार्ड बिना अमेरिकी credit history के भी मिल सकता है।",
      es: "Una secured credit card (tarjeta con garantía) requiere un depósito reembolsable que normalmente se convierte en tu límite de crédito. Como el depósito reduce el riesgo del emisor, suelen estar disponibles sin historial crediticio en EE. UU.",
      ar: "تتطلب ‏secured credit card (البطاقة المضمونة) وديعة قابلة للاسترداد تصبح عادةً حدّك الائتماني. ولأن الوديعة تقلّل مخاطر الجهة المُصدِرة، فهذه البطاقات متاحة غالبًا دون سجل ائتماني أمريكي.",
      fr: "Une secured credit card (carte garantie) exige un dépôt remboursable qui devient généralement votre limite de crédit. Comme le dépôt réduit le risque de l'émetteur, ces cartes sont souvent accessibles sans historique de crédit américain.",
      bn: "Secured credit card-এর জন্য একটি ফেরতযোগ্য জামানত দিতে হয়, যা সাধারণত আপনার credit limit হয়ে যায়। জামানত ঋণদাতার ঝুঁকি কমায় বলে মার্কিন credit history ছাড়াই এই কার্ড প্রায়ই পাওয়া যায়।",
      pt: "Um secured credit card (cartão com garantia) exige um depósito reembolsável que normalmente vira o seu limite de crédito. Como o depósito reduz o risco do emissor, esses cartões costumam estar disponíveis sem histórico de crédito nos EUA.",
      ru: "Secured credit card (обеспеченная карта) требует возвратного депозита, который обычно и становится вашим кредитным лимитом. Депозит снижает риск банка, поэтому такие карты часто доступны без кредитной истории в США.",
      ur: "‏Secured credit card کے لیے قابلِ واپسی ڈپازٹ درکار ہوتا ہے، جو عام طور پر آپ کی credit limit بن جاتا ہے۔ ڈپازٹ سے ادارے کا خطرہ کم ہوتا ہے، اس لیے یہ کارڈ اکثر امریکی credit history کے بغیر بھی مل جاتا ہے۔",
    },
  },
  {
    key: "exchange_rate_markup",
    term: "exchange rate markup",
    topics: ["remittance", "fees"],
    sourceIds: ["cfpb-money-transfers", "cfpb-sending-money"],
    aliases: {
      en: ["exchange rate", "fx markup", "exchange rate markup", "mid-market rate", "conversion rate"],
      zh: ["汇率", "汇率加价", "汇率差价", "中间价"],
      hi: ["विनिमय दर", "एक्सचेंज रेट", "दर का अंतर"],
      es: ["tipo de cambio", "margen cambiario", "tasa de cambio"],
      ar: ["سعر الصرف", "هامش سعر الصرف", "فرق سعر الصرف"],
      fr: ["taux de change", "marge sur le taux de change"],
      bn: ["বিনিময় হার", "এক্সচেঞ্জ রেট"],
      pt: ["taxa de câmbio", "margem cambial", "spread cambial"],
      ru: ["обменный курс", "наценка на курс", "курс обмена"],
      ur: ["شرح تبادلہ", "ایکسچینج ریٹ", "ریٹ کا فرق"],
    },
    kernel: {
      en: "The exchange rate markup is the gap between the mid-market rate (the real rate between two currencies) and the rate a provider gives you. It is a hidden cost: a 'no fee' transfer with a 2% markup on $1,000 costs about $20.",
      zh: "汇率加价指的是中间价（两种货币之间的真实汇率）与服务商给你的汇率之间的差额。这是一笔隐藏成本：一笔「免手续费」但加价 2% 的 $1,000 汇款，实际成本约为 $20。",
      hi: "Exchange rate markup वह अंतर है जो mid-market rate (दो मुद्राओं के बीच असली दर) और प्रदाता की दी गई दर के बीच होता है। यह छिपी हुई लागत है: $1,000 पर 2% markup वाला 'बिना शुल्क' ट्रांसफ़र लगभग $20 का पड़ता है।",
      es: "El exchange rate markup (margen cambiario) es la diferencia entre el tipo mid-market (el tipo real entre dos monedas) y el que te da el proveedor. Es un costo oculto: una transferencia 'sin comisión' con 2% de margen sobre $1,000 cuesta unos $20.",
      ar: "هامش سعر الصرف هو الفرق بين سعر السوق الوسطي (السعر الحقيقي بين عملتين) والسعر الذي يمنحك إياه مزوّد الخدمة. إنه تكلفة خفية: تحويل «بدون رسوم» بهامش 2% على 1000 دولار يكلّف نحو 20 دولارًا.",
      fr: "La marge sur le taux de change est l'écart entre le taux mid-market (le taux réel entre deux devises) et celui que vous propose le prestataire. C'est un coût caché : un transfert « sans frais » avec 2 % de marge sur 1 000 $ coûte environ 20 $.",
      bn: "Exchange rate markup হলো mid-market rate (দুই মুদ্রার মধ্যে প্রকৃত হার) আর প্রদানকারীর দেওয়া হারের পার্থক্য। এটি একটি লুকানো খরচ: $1,000-এ ২% markup সহ 'ফি ছাড়া' ট্রান্সফারে প্রায় $20 খরচ হয়।",
      pt: "O exchange rate markup (margem cambial) é a diferença entre a taxa mid-market (a taxa real entre duas moedas) e a que o provedor te oferece. É um custo oculto: uma transferência 'sem taxa' com 2% de margem sobre $1.000 custa cerca de $20.",
      ru: "Наценка на обменный курс — это разрыв между среднерыночным курсом (реальным курсом между валютами) и тем, который даёт вам оператор. Это скрытая стоимость: перевод «без комиссии» с наценкой 2% на $1000 обходится примерно в $20.",
      ur: "‏Exchange rate markup وہ فرق ہے جو mid-market rate (دو کرنسیوں کے درمیان اصل شرح) اور فراہم کنندہ کی دی گئی شرح کے درمیان ہوتا ہے۔ یہ ایک پوشیدہ لاگت ہے: $1,000 پر 2% markup والا 'بلا فیس' ٹرانسفر تقریباً $20 کا پڑتا ہے۔",
    },
  },
  {
    key: "credit_history",
    term: "credit history",
    topics: ["credit", "credit-report"],
    sourceIds: ["cfpb-credit-reports"],
    aliases: {
      en: ["credit history", "credit file", "credit score", "credit report", "no credit"],
      zh: ["信用记录", "信用历史", "信用报告", "信用分"],
      hi: ["क्रेडिट इतिहास", "क्रेडिट हिस्ट्री", "क्रेडिट स्कोर", "क्रेडिट रिपोर्ट"],
      es: ["historial crediticio", "historial de crédito", "puntaje de crédito", "reporte de crédito"],
      ar: ["السجل الائتماني", "التاريخ الائتماني", "تقرير الائتمان"],
      fr: ["historique de crédit", "dossier de crédit", "score de crédit"],
      bn: ["ক্রেডিট ইতিহাস", "ক্রেডিট রিপোর্ট", "ক্রেডিট স্কোর"],
      pt: ["histórico de crédito", "historico de credito", "score de crédito"],
      ru: ["кредитная история", "кредитный отчёт", "кредитный рейтинг"],
      ur: ["کریڈٹ ہسٹری", "کریڈٹ رپورٹ", "کریڈٹ اسکور"],
    },
    kernel: {
      en: "Your U.S. credit history is the record of how you have borrowed and repaid here. It generally does not transfer from another country, so most newcomers start from zero — which is different from having bad credit.",
      zh: "美国的信用记录是你在美国借款与还款情况的记录。它通常不会从其他国家转移过来，所以大多数新移民都是从零开始 — 这与信用不良是两回事。",
      hi: "अमेरिकी credit history यह रिकॉर्ड है कि आपने यहाँ कैसे उधार लिया और चुकाया। यह आम तौर पर दूसरे देश से ट्रांसफ़र नहीं होता, इसलिए ज़्यादातर नए लोग शून्य से शुरू करते हैं — यह ख़राब credit होने से अलग बात है।",
      es: "Tu historial crediticio en EE. UU. es el registro de cómo has pedido prestado y pagado aquí. Normalmente no se transfiere desde otro país, así que la mayoría de los recién llegados empieza desde cero — que no es lo mismo que tener mal crédito.",
      ar: "سجلّك الائتماني في الولايات المتحدة هو سجلّ اقتراضك وسدادك هنا. وهو لا ينتقل عادةً من بلد آخر، لذا يبدأ معظم القادمين الجدد من الصفر — وهذا يختلف عن وجود سجل ائتماني سيّئ.",
      fr: "Votre historique de crédit américain retrace vos emprunts et remboursements aux États-Unis. Il ne se transfère généralement pas depuis un autre pays : la plupart des nouveaux arrivants partent de zéro — ce qui n'est pas la même chose qu'un mauvais crédit.",
      bn: "আপনার মার্কিন credit history হলো এখানে আপনি কীভাবে ধার নিয়েছেন ও শোধ করেছেন তার রেকর্ড। এটি সাধারণত অন্য দেশ থেকে স্থানান্তরিত হয় না, তাই বেশিরভাগ নতুন আগন্তুক শূন্য থেকে শুরু করেন — যা খারাপ credit থাকার চেয়ে আলাদা।",
      pt: "Seu histórico de crédito nos EUA é o registro de como você pediu emprestado e pagou aqui. Normalmente não se transfere de outro país, então a maioria dos recém-chegados começa do zero — o que é diferente de ter crédito ruim.",
      ru: "Кредитная история в США — это запись о том, как вы брали в долг и возвращали его здесь. Она обычно не переносится из другой страны, поэтому большинство приехавших начинают с нуля — а это не то же самое, что плохая кредитная история.",
      ur: "امریکہ میں آپ کی credit history اس بات کا ریکارڈ ہے کہ آپ نے یہاں کیسے قرض لیا اور واپس کیا۔ یہ عام طور پر دوسرے ملک سے منتقل نہیں ہوتی، اس لیے زیادہ تر نئے آنے والے صفر سے شروع کرتے ہیں — یہ خراب credit ہونے سے مختلف بات ہے۔",
    },
  },
  {
    key: "itin",
    term: "ITIN",
    topics: ["itin", "identification"],
    sourceIds: ["irs-itin", "irs-international-taxpayers"],
    aliases: {
      en: ["itin", "individual taxpayer identification number", "tax id number"],
      zh: ["个人报税识别号", "ITIN", "税号"],
      hi: ["आईटीआईएन", "ITIN", "टैक्स पहचान संख्या"],
      es: ["itin", "número de identificación fiscal", "numero fiscal"],
      ar: ["رقم تعريف دافع الضرائب", "ITIN", "الرقم الضريبي"],
      fr: ["itin", "numéro d'identification fiscale"],
      bn: ["আইটিআইএন", "ITIN", "কর শনাক্তকরণ নম্বর"],
      pt: ["itin", "número de identificação fiscal"],
      ru: ["итин", "ITIN", "индивидуальный налоговый номер"],
      ur: ["آئی ٹی آئی این", "ITIN", "ٹیکس شناختی نمبر"],
    },
    kernel: {
      en: "An ITIN is a tax processing number from the IRS for people who must file U.S. taxes but cannot get a Social Security number. It is for tax purposes only — it does not authorise work and does not change immigration status.",
      zh: "ITIN 是 IRS 为需要申报美国税但无法获得 Social Security number 的人发放的报税处理号码。它仅用于税务用途 — 不授予工作许可，也不改变移民身份。",
      hi: "ITIN, IRS द्वारा जारी एक टैक्स प्रोसेसिंग नंबर है, उन लोगों के लिए जिन्हें अमेरिकी टैक्स भरना है पर Social Security number नहीं मिल सकता। यह केवल टैक्स के लिए है — इससे काम की अनुमति नहीं मिलती और न ही इमिग्रेशन स्थिति बदलती है।",
      es: "Un ITIN es un número de procesamiento fiscal del IRS para quienes deben declarar impuestos en EE. UU. pero no pueden obtener un Social Security number. Es solo para fines fiscales — no autoriza a trabajar ni cambia el estatus migratorio.",
      ar: "‏ITIN رقم لمعالجة الضرائب تصدره مصلحة الضرائب لمن يجب عليهم تقديم إقرار ضريبي أمريكي ولا يمكنهم الحصول على رقم ضمان اجتماعي. وهو لأغراض ضريبية فقط — لا يمنح إذن عمل ولا يغيّر الوضع الهجري.",
      fr: "L'ITIN est un numéro de traitement fiscal délivré par l'IRS aux personnes devant déclarer leurs impôts aux États-Unis sans pouvoir obtenir de Social Security number. Il sert uniquement à des fins fiscales — il n'autorise pas à travailler et ne modifie pas le statut migratoire.",
      bn: "ITIN হলো IRS-এর দেওয়া একটি কর প্রক্রিয়াকরণ নম্বর, তাদের জন্য যাদের মার্কিন কর দিতে হয় কিন্তু Social Security number পাওয়া সম্ভব নয়। এটি কেবল করের জন্য — এটি কাজের অনুমতি দেয় না এবং অভিবাসন অবস্থাও বদলায় না।",
      pt: "Um ITIN é um número de processamento fiscal do IRS para quem precisa declarar impostos nos EUA mas não pode obter um Social Security number. É apenas para fins fiscais — não autoriza trabalho nem muda o status migratório.",
      ru: "ITIN — это налоговый идентификационный номер IRS для тех, кто обязан подавать налоговую декларацию в США, но не может получить Social Security number. Он служит только налоговым целям — не даёт права на работу и не меняет иммиграционный статус.",
      ur: "‏ITIN، IRS کا جاری کردہ ٹیکس پروسیسنگ نمبر ہے، ان لوگوں کے لیے جنہیں امریکی ٹیکس فائل کرنا ہے مگر Social Security number نہیں مل سکتا۔ یہ صرف ٹیکس کے لیے ہے — اس سے کام کی اجازت نہیں ملتی اور نہ امیگریشن حیثیت بدلتی ہے۔",
    },
  },
  {
    key: "ssn",
    term: "SSN",
    topics: ["ssn", "identification"],
    sourceIds: ["ssa-number-card"],
    aliases: {
      en: ["ssn", "social security number", "social security card"],
      zh: ["社会安全号码", "社安号", "SSN"],
      hi: ["सोशल सिक्योरिटी नंबर", "एसएसएन", "SSN"],
      es: ["número de seguro social", "seguro social", "ssn"],
      ar: ["رقم الضمان الاجتماعي", "الضمان الاجتماعي"],
      fr: ["numéro de sécurité sociale", "ssn"],
      bn: ["সোশ্যাল সিকিউরিটি নম্বর", "এসএসএন"],
      pt: ["número de seguro social", "ssn"],
      ru: ["номер социального страхования", "SSN"],
      ur: ["سوشل سیکیورٹی نمبر", "ایس ایس این"],
    },
    kernel: {
      en: "A Social Security number is issued by the SSA and is used for wage reporting. Many financial institutions request one, though it is not universally required to open an account. Whether and when someone can obtain one is determined by the SSA.",
      zh: "Social Security number 由 SSA 签发，用于工资申报。许多金融机构会要求提供，但开户并非一律必须。能否以及何时取得由 SSA 决定。",
      hi: "Social Security number, SSA द्वारा जारी होता है और वेतन रिपोर्टिंग के लिए इस्तेमाल होता है। कई वित्तीय संस्थान इसे माँगते हैं, हालाँकि खाता खोलने के लिए यह हमेशा ज़रूरी नहीं। यह किसे और कब मिलेगा, यह SSA तय करता है।",
      es: "El Social Security number lo emite la SSA y se usa para reportar salarios. Muchas instituciones financieras lo piden, aunque no siempre es obligatorio para abrir una cuenta. Si alguien puede obtenerlo y cuándo lo determina la SSA.",
      ar: "يصدر رقم الضمان الاجتماعي عن إدارة الضمان الاجتماعي ويُستخدم للإبلاغ عن الأجور. تطلبه مؤسسات مالية كثيرة، لكنه ليس شرطًا دائمًا لفتح حساب. وتحدّد الإدارة من يمكنه الحصول عليه ومتى.",
      fr: "Le Social Security number est délivré par la SSA et sert à déclarer les salaires. De nombreuses institutions financières le demandent, sans qu'il soit toujours obligatoire pour ouvrir un compte. C'est la SSA qui détermine qui peut l'obtenir et quand.",
      bn: "Social Security number দেয় SSA এবং তা মজুরি রিপোর্টিংয়ে ব্যবহৃত হয়। অনেক আর্থিক প্রতিষ্ঠান এটি চায়, যদিও অ্যাকাউন্ট খুলতে সবসময় বাধ্যতামূলক নয়। কে এবং কখন এটি পেতে পারে তা SSA নির্ধারণ করে।",
      pt: "O Social Security number é emitido pela SSA e usado para reportar salários. Muitas instituições financeiras o pedem, embora nem sempre seja obrigatório para abrir conta. Quem pode obtê-lo e quando é determinado pela SSA.",
      ru: "Номер социального страхования выдаёт SSA, он используется для отчётности по заработной плате. Многие финансовые учреждения его запрашивают, хотя для открытия счёта он требуется не всегда. Кто и когда может его получить, определяет SSA.",
      ur: "‏Social Security number، SSA جاری کرتا ہے اور یہ اجرت کی رپورٹنگ کے لیے استعمال ہوتا ہے۔ کئی مالیاتی ادارے یہ مانگتے ہیں، اگرچہ اکاؤنٹ کھولنے کے لیے ہمیشہ ضروری نہیں۔ کون اور کب حاصل کر سکتا ہے، یہ SSA طے کرتا ہے۔",
    },
  },

  /* ---- Concepts with English/Hindi/Spanish kernels; others fall back ---- */
  {
    key: "apr",
    term: "APR",
    topics: ["credit", "fees"],
    sourceIds: ["cfpb-credit-cards"],
    aliases: {
      en: ["apr", "annual percentage rate", "interest rate on card"],
      zh: ["年利率", "APR"],
      hi: ["एपीआर", "APR", "वार्षिक ब्याज दर"],
      es: ["apr", "tasa anual", "tasa de interés anual"],
      ar: ["معدل النسبة السنوي", "APR"],
      fr: ["taux annuel effectif", "apr"],
      bn: ["বার্ষিক সুদের হার", "APR"],
      pt: ["taxa anual", "apr"],
      ru: ["годовая процентная ставка", "APR"],
      ur: ["سالانہ شرح سود", "APR"],
    },
    kernel: {
      en: "APR (annual percentage rate) is the yearly cost of borrowing money. On a credit card, paying the full statement balance each month generally means you are not charged interest on purchases.",
      hi: "APR (annual percentage rate) उधार लेने की सालाना लागत है। क्रेडिट कार्ड पर हर महीने पूरा statement balance चुकाने से आम तौर पर खरीदारी पर ब्याज नहीं लगता।",
      es: "El APR (annual percentage rate, tasa anual equivalente) es el costo anual de pedir dinero prestado. En una tarjeta, pagar el saldo total del estado de cuenta cada mes normalmente evita intereses sobre las compras.",
    },
  },
  {
    key: "apy",
    term: "APY",
    topics: ["banking", "fees"],
    sourceIds: ["cfpb-ask"],
    aliases: {
      en: ["apy", "annual percentage yield", "savings interest"],
      zh: ["年化收益率", "APY", "存款利息"],
      hi: ["एपीवाई", "APY", "बचत ब्याज"],
      es: ["apy", "rendimiento anual"],
      ar: ["العائد السنوي", "APY"],
      fr: ["rendement annuel", "apy"],
      bn: ["বার্ষিক ফলন", "APY"],
      pt: ["rendimento anual", "apy"],
      ru: ["годовая доходность", "APY"],
      ur: ["سالانہ منافع", "APY"],
    },
    kernel: {
      en: "APY (annual percentage yield) is what your savings earn in a year, including compounding. APR is what borrowing costs; APY is what saving earns.",
      hi: "APY (annual percentage yield) वह रिटर्न है जो आपकी बचत एक साल में कमाती है, compounding सहित। APR उधार की लागत है; APY बचत की कमाई है।",
      es: "El APY (annual percentage yield) es lo que tus ahorros ganan en un año, incluyendo el interés compuesto. El APR es lo que cuesta pedir prestado; el APY es lo que gana ahorrar.",
    },
  },
  {
    key: "ach_direct_deposit",
    term: "direct deposit",
    topics: ["direct-deposit", "banking"],
    sourceIds: ["cfpb-ask"],
    aliases: {
      en: [
        "direct deposit", "ach", "automated clearing house", "paycheck", "pay check",
        "get paid", "wages into", "salary into", "paid into my account", "payroll",
      ],
      zh: ["直接存款", "ACH", "工资直接入账", "工资入账", "发薪"],
      hi: ["डायरेक्ट डिपॉजिट", "ACH", "वेतन सीधे खाते में", "तनख्वाह", "वेतन खाते में"],
      es: ["depósito directo", "ach", "deposito directo", "nómina", "sueldo en mi cuenta"],
      ar: ["الإيداع المباشر", "ACH"],
      fr: ["dépôt direct", "virement automatisé", "ach", "salaire sur mon compte", "paie"],
      bn: ["সরাসরি জমা", "ডাইরেক্ট ডিপোজিট", "ACH"],
      pt: ["depósito direto", "ach", "salário na conta", "folha de pagamento"],
      ru: ["прямой депозит", "зачисление зарплаты", "ACH", "зарплата на счёт"],
      ur: ["ڈائریکٹ ڈپازٹ", "ACH"],
    },
    kernel: {
      en: "ACH is the network U.S. banks use to move money between accounts in batches. Direct deposit — your employer paying wages straight into your account — runs on ACH. It is usually free but takes one to a few business days.",
      hi: "ACH वह नेटवर्क है जिससे अमेरिकी बैंक खातों के बीच पैसा भेजते हैं। Direct deposit — यानी नियोक्ता का वेतन सीधे आपके खाते में डालना — ACH पर चलता है। यह आम तौर पर मुफ़्त है पर एक से कुछ कार्यदिवस लेता है।",
      es: "ACH es la red que los bancos de EE. UU. usan para mover dinero entre cuentas por lotes. El direct deposit (depósito directo) — que tu empleador pague el sueldo directamente a tu cuenta — funciona sobre ACH. Suele ser gratis pero tarda de uno a varios días hábiles.",
    },
  },
  {
    key: "account_fees",
    term: "account fees",
    topics: ["fees", "banking"],
    sourceIds: ["cfpb-bank-accounts", "cfpb-prepaid-cards", "fdic-consumer-resources"],
    aliases: {
      en: [
        "monthly fee", "maintenance fee", "bank fee", "bank fees", "account fee",
        "charging me", "charged me", "why am i being charged", "minimum balance",
        "atm fee", "hidden fee", "cost of my account",
      ],
      zh: ["月费", "账户管理费", "银行手续费", "最低余额", "被扣费"],
      hi: ["मासिक शुल्क", "बैंक शुल्क", "खाता शुल्क", "न्यूनतम बैलेंस", "पैसे कट"],
      es: ["comisión mensual", "comisión de mantenimiento", "comisiones del banco", "saldo mínimo", "me están cobrando"],
      ar: ["رسوم شهرية", "رسوم الحساب", "رسوم البنك", "الحد الأدنى للرصيد"],
      fr: ["frais mensuels", "frais de tenue de compte", "frais bancaires", "solde minimum"],
      bn: ["মাসিক ফি", "ব্যাংক ফি", "অ্যাকাউন্ট ফি", "ন্যূনতম ব্যালেন্স"],
      pt: ["tarifa mensal", "taxa de manutenção", "tarifas do banco", "saldo mínimo"],
      ru: ["ежемесячная плата", "комиссия за обслуживание", "банковские комиссии", "минимальный остаток"],
      ur: ["ماہانہ فیس", "بینک فیس", "اکاؤنٹ فیس", "کم از کم بیلنس"],
    },
    kernel: {
      en: "Account costs are set by each institution: monthly maintenance, overdraft, ATM and minimum-balance fees all vary. Many institutions waive the monthly fee once wages arrive by direct deposit, so it is worth asking yours what would remove it.",
      hi: "खाते की लागत हर संस्थान खुद तय करता है: मासिक शुल्क, overdraft, ATM और न्यूनतम बैलेंस शुल्क अलग-अलग होते हैं। कई संस्थान direct deposit शुरू होने पर मासिक शुल्क माफ़ कर देते हैं, इसलिए अपने बैंक से पूछें कि इसे कैसे हटाया जा सकता है।",
      es: "Cada institución fija los costos de la cuenta: comisión mensual, sobregiro, cajero y saldo mínimo varían. Muchas eliminan la comisión mensual cuando el sueldo llega por depósito directo, así que vale la pena preguntar en la tuya cómo quitarla.",
    },
  },
  {
    key: "overdraft",
    term: "overdraft",
    topics: ["banking", "fees"],
    sourceIds: ["cfpb-ask", "cfpb-bank-accounts"],
    aliases: {
      en: ["overdraft", "overdraft fee", "insufficient funds"],
      zh: ["透支", "透支费", "余额不足"],
      hi: ["ओवरड्राफ्ट", "ओवरड्राफ्ट शुल्क"],
      es: ["sobregiro", "comisión por sobregiro"],
      ar: ["السحب على المكشوف", "رسوم السحب على المكشوف"],
      fr: ["découvert", "frais de découvert"],
      bn: ["ওভারড্রাফট", "ওভারড্রাফট ফি"],
      pt: ["cheque especial", "saldo negativo", "taxa de descoberto"],
      ru: ["овердрафт", "комиссия за овердрафт"],
      ur: ["اوور ڈرافٹ", "اوور ڈرافٹ فیس"],
    },
    kernel: {
      en: "An overdraft happens when a payment is larger than the money in your account. Depending on the account and the choices you made when opening it, the bank may decline the payment or allow it and charge an overdraft fee.",
      hi: "Overdraft तब होता है जब भुगतान आपके खाते में मौजूद पैसे से ज़्यादा हो। खाते और खाता खोलते समय चुने गए विकल्पों के आधार पर बैंक भुगतान अस्वीकार कर सकता है या उसे मंज़ूर कर के overdraft fee ले सकता है।",
      es: "Un overdraft (sobregiro) ocurre cuando un pago supera el dinero disponible en tu cuenta. Según la cuenta y las opciones que elegiste al abrirla, el banco puede rechazar el pago o permitirlo y cobrar una comisión por sobregiro.",
    },
  },
  {
    key: "fdic_insurance",
    term: "FDIC insurance",
    topics: ["banking", "consumer-protection"],
    sourceIds: ["fdic-deposit-insurance", "ncua-about-credit-unions"],
    aliases: {
      en: ["fdic", "deposit insurance", "is my money safe", "ncua", "share insurance"],
      zh: ["存款保险", "FDIC", "钱安全吗"],
      hi: ["जमा बीमा", "FDIC", "पैसा सुरक्षित"],
      es: ["seguro de depósitos", "fdic", "está seguro mi dinero"],
      ar: ["تأمين الودائع", "FDIC", "هل أموالي آمنة"],
      fr: ["assurance des dépôts", "fdic"],
      bn: ["আমানত বীমা", "FDIC"],
      pt: ["seguro de depósitos", "fdic"],
      ru: ["страхование вкладов", "FDIC"],
      ur: ["ڈپازٹ انشورنس", "FDIC"],
    },
    kernel: {
      en: "FDIC deposit insurance protects money at an insured bank, automatically and free of charge, up to at least $250,000 per depositor per insured bank for each account ownership category. Credit unions have an equivalent programme administered by the NCUA.",
      hi: "FDIC जमा बीमा बीमित बैंक में आपके पैसे की रक्षा करता है — अपने आप और मुफ़्त, प्रति जमाकर्ता प्रति बीमित बैंक प्रति श्रेणी कम से कम $250,000 तक। Credit unions के लिए NCUA द्वारा संचालित समकक्ष कार्यक्रम है।",
      es: "El seguro de depósitos de la FDIC protege el dinero en un banco asegurado, de forma automática y gratuita, hasta al menos $250,000 por depositante, por banco asegurado y por categoría de cuenta. Las credit unions tienen un programa equivalente administrado por la NCUA.",
    },
  },
  {
    key: "remittance_rights",
    term: "remittance disclosure rights",
    topics: ["remittance", "consumer-protection"],
    sourceIds: ["cfpb-money-transfers", "cfpb-sending-money"],
    aliases: {
      en: [
        "send money", "sending money", "send cash", "money home", "remittance", "remit",
        "money transfer", "transfer money", "wire money", "cost to send", "send funds",
        "send it to my family", "to my parents", "to my family back",
      ],
      zh: ["汇款", "寄钱", "转账回国", "跨境汇款", "转账费用", "寄钱回家"],
      hi: ["पैसे भेज", "पैसा भेज", "रेमिटेंस", "मनी ट्रांसफ़र", "ट्रांसफ़र शुल्क", "घर भेज"],
      es: ["enviar dinero", "mandar dinero", "envío de dinero", "remesa", "transferencia de dinero"],
      ar: ["تحويل الأموال", "الحوالات", "إرسال المال", "أرسل المال", "تحويل مالي"],
      fr: ["envoyer de l'argent", "transfert d'argent", "envoi de fonds", "virement"],
      bn: ["টাকা পাঠ", "রেমিট্যান্স", "মানি ট্রান্সফার", "টাকা পাঠানো"],
      pt: ["enviar dinheiro", "mandar dinheiro", "remessa", "transferência de dinheiro"],
      ru: ["перевод денег", "денежные переводы", "отправить деньги", "послать деньги"],
      ur: ["رقم بھیج", "پیسے بھیج", "ترسیلات", "منی ٹرانسفر"],
    },
    kernel: {
      en: "Federal remittance rules give you the right to see the fee, the exchange rate and the amount your recipient will get before you pay. Providers must also investigate errors and, in many cases, allow you to cancel within a short window.",
      hi: "संघीय remittance नियम आपको भुगतान से पहले शुल्क, exchange rate और प्राप्तकर्ता को मिलने वाली राशि देखने का अधिकार देते हैं। प्रदाताओं को ग़लतियों की जाँच करनी होती है और कई मामलों में थोड़े समय के भीतर रद्द करने की सुविधा देनी होती है।",
      es: "Las reglas federales de remesas te dan derecho a ver la comisión, el tipo de cambio y el monto que recibirá tu destinatario antes de pagar. Los proveedores también deben investigar errores y, en muchos casos, permitir cancelar dentro de un plazo corto.",
    },
  },
  {
    key: "scams",
    term: "financial scams",
    topics: ["fraud", "consumer-protection"],
    sourceIds: ["cfpb-fraud", "cfpb-debt-collection"],
    aliases: {
      en: [
        "scam", "fraud", "phishing", "identity theft", "gift card", "gift cards",
        "wire transfer to pay", "owe money", "debt collector", "collection call",
        "threatening", "threatened me", "demanding payment", "asking me for money",
        "pretending to be", "impersonat", "suspicious call", "is this real",
      ],
      zh: ["诈骗", "欺诈", "钓鱼", "身份盗用", "礼品卡", "催收", "冒充", "威胁"],
      hi: ["घोटाला", "धोखाधड़ी", "फ्रॉड", "पहचान की चोरी", "गिफ्ट कार्ड", "धमकी", "वसूली"],
      es: ["estafa", "fraude", "robo de identidad", "tarjeta de regalo", "cobrador", "amenaza"],
      ar: ["احتيال", "نصب", "سرقة الهوية", "بطاقة هدايا", "تهديد", "تحصيل ديون"],
      fr: ["arnaque", "fraude", "hameçonnage", "vol d'identité", "carte-cadeau", "menace", "recouvrement"],
      bn: ["প্রতারণা", "জালিয়াতি", "পরিচয় চুরি", "গিফট কার্ড", "হুমকি", "আদায়"],
      pt: ["golpe", "fraude", "roubo de identidade", "cartão-presente", "cobrança", "ameaça"],
      ru: ["мошенничество", "обман", "кража личных данных", "подарочная карта", "угрожа", "коллектор"],
      ur: ["فراڈ", "دھوکہ دہی", "شناخت کی چوری", "گفٹ کارڈ", "دھمکی", "وصولی"],
    },
    kernel: {
      en: "Government agencies do not call demanding immediate payment by gift card or wire transfer, and they do not threaten arrest over the phone. Never share account credentials or one-time passcodes with someone who contacted you.",
      hi: "सरकारी एजेंसियाँ फ़ोन कर के gift card या wire transfer से तुरंत भुगतान नहीं माँगतीं, और न ही फ़ोन पर गिरफ़्तारी की धमकी देती हैं। जिसने आपसे संपर्क किया हो, उसे कभी खाता क्रेडेंशियल या one-time passcode न दें।",
      es: "Las agencias del gobierno no llaman exigiendo pago inmediato con tarjeta de regalo o giro, ni amenazan con arresto por teléfono. Nunca compartas credenciales de cuenta ni códigos de un solo uso con quien te contactó.",
    },
  },
  {
    key: "bank_account_opening",
    term: "opening a bank account",
    topics: ["banking", "identification"],
    sourceIds: ["cfpb-bank-accounts", "ncua-about-credit-unions", "fdic-consumer-resources"],
    aliases: {
      en: ["open a bank account", "checking account", "savings account", "what id do i need"],
      zh: ["开银行账户", "支票账户", "储蓄账户", "需要什么证件"],
      hi: ["बैंक खाता खोलना", "चेकिंग खाता", "बचत खाता", "कौन सी पहचान चाहिए"],
      es: ["abrir una cuenta bancaria", "cuenta de cheques", "cuenta de ahorros", "qué identificación necesito"],
      ar: ["فتح حساب بنكي", "حساب جاري", "حساب توفير", "ما الهوية المطلوبة"],
      fr: ["ouvrir un compte bancaire", "compte courant", "compte d'épargne"],
      bn: ["ব্যাংক অ্যাকাউন্ট খোলা", "চেকিং অ্যাকাউন্ট", "সঞ্চয়ী হিসাব"],
      pt: ["abrir conta bancária", "conta corrente", "conta poupança"],
      ru: ["открыть банковский счёт", "текущий счёт", "сберегательный счёт"],
      ur: ["بینک اکاؤنٹ کھولنا", "چیکنگ اکاؤنٹ", "بچت اکاؤنٹ"],
    },
    kernel: {
      en: "Institutions must verify the identity of new customers, but the documents each one accepts vary — some accept a foreign passport, a consular ID, or an ITIN rather than an SSN. Ask a specific bank or credit union what they accept before applying.",
      hi: "संस्थानों को नए ग्राहकों की पहचान सत्यापित करनी होती है, पर हर संस्थान अलग दस्तावेज़ स्वीकार करता है — कुछ SSN के बजाय विदेशी पासपोर्ट, कांसुलर ID या ITIN स्वीकार करते हैं। आवेदन से पहले किसी विशेष बैंक या credit union से पूछें।",
      es: "Las instituciones deben verificar la identidad de nuevos clientes, pero los documentos que acepta cada una varían — algunas aceptan pasaporte extranjero, identificación consular o un ITIN en lugar de un SSN. Pregunta a un banco o credit union específico antes de solicitar.",
    },
  },
];

/**
 * Alias matching is substring-based, so the query and the alias have to agree
 * on spelling. Two scripts break that by default:
 *
 *  - Arabic and Urdu mark case endings with diacritics that are written
 *    inconsistently ("رسومًا" vs "رسوم") and use several forms of alef. Left
 *    alone, an Arabic query silently matches nothing at all.
 *  - Latin accents vary with keyboard layout ("crédito" vs "credito").
 *
 * Normalising both sides removes the whole class of near-miss failures.
 */
const ARABIC_DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;

const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    // Strip Latin combining accents but keep the base letters.
    .replace(/[\u0300-\u036f]/g, "")
    // Accusative tanween is written "ًا"; dropping only the mark leaves a
    // stray alef, so the pair has to go together.
    .replace(/\u064B\u0627/g, "")
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627") // alef variants -> ا
    .replace(/\u0629/g, "\u0647") // ta marbuta -> ه
    .replace(/\u0649/g, "\u064A") // alef maqsura -> ي
    .replace(/\s+/g, " ")
    .trim();

/**
 * Resolve free text to concepts, in any supported language.
 * Longest alias wins so "secured credit card" beats "credit".
 */
export function matchConcepts(text: string, locale?: Locale): ConceptAnchor[] {
  const q = normalise(text);
  const scored: Array<{ concept: ConceptAnchor; weight: number }> = [];

  for (const concept of CONCEPTS) {
    let best = 0;
    // Always try the user's language and English; try the rest as a safety net
    // for mixed-script input, which is extremely common ("SSN कैसे मिलेगा?").
    const order: Array<string[] | undefined> = [
      locale ? concept.aliases[locale] : undefined,
      concept.aliases.en,
      ...Object.values(concept.aliases),
    ];
    for (const list of order) {
      if (!list) continue;
      for (const alias of list) {
        const a = normalise(alias);
        if (a.length > 1 && q.includes(a)) best = Math.max(best, a.length);
      }
    }
    if (best > 0) scored.push({ concept, weight: best });
  }

  return scored.sort((a, b) => b.weight - a.weight).map((s) => s.concept);
}

/** Backwards-compatible single-concept lookup. */
export const findConcept = (text: string, locale?: Locale): ConceptAnchor | null =>
  matchConcepts(text, locale)[0] ?? null;

export const conceptByKey = (key: string): ConceptAnchor | null =>
  CONCEPTS.find((c) => c.key === key) ?? null;

/** Topics implied by a query, via concept resolution. */
export function topicsForQuery(text: string, locale?: Locale): FinancialTopic[] {
  const topics = new Set<FinancialTopic>();
  for (const c of matchConcepts(text, locale)) for (const t of c.topics) topics.add(t);
  return [...topics];
}
