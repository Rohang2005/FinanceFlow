import { GoogleGenerativeAI } from "@google/generative-ai";
import crypto from "node:crypto";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ParsedTransaction = {
  bankRef: string;
  date: string;
  description: string;
  type: "income" | "expense";
  amountCents: number;
  balance: number | null;
  category: string;
};

export type StatementParseResult = {
  bankName: string | null;
  accountNumberMasked: string | null;
  transactions: ParsedTransaction[];
  closingBalance: number | null;
};

// ---------------------------------------------------------------------------
// SMS Parser — regex patterns for major Indian banks
// ---------------------------------------------------------------------------

interface SmsPattern {
  bank: RegExp;
  bankName: string;
  debit: RegExp | null;
  credit: RegExp | null;
}

const SMS_PATTERNS: SmsPattern[] = [
  {
    bank: /SBI|SBIN|StateBankofIndia/i,
    bankName: "State Bank of India",
    debit: /(?:debited|withdrawn|debit)\s*(?:by|of|for)?\s*(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|received|credit)\s*(?:by|of|for|with)?\s*(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i,
  },
  {
    bank: /HDFC/i,
    bankName: "HDFC Bank",
    debit: /(?:debited|withdrawn|purchase)\s*(?:for|of|by)?\s*(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|received|deposit)\s*(?:for|of|by|with)?\s*(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i,
  },
  {
    bank: /ICICI/i,
    bankName: "ICICI Bank",
    debit: /(?:debited|withdrawn)\s*(?:for|with|of)?\s*(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|received)\s*(?:for|with|of)?\s*(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i,
  },
  {
    bank: /Axis/i,
    bankName: "Axis Bank",
    debit: /(?:debited|spent)\s*(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|received)\s*(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i,
  },
  {
    bank: /Kotak/i,
    bankName: "Kotak Mahindra Bank",
    debit: /(?:debited|debit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|credit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
  },
  {
    bank: /PNB|Punjab\s*National/i,
    bankName: "Punjab National Bank",
    debit: /(?:debited|debit|Dr)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|credit|Cr)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
  },
  {
    bank: /BOB|Bank\s*of\s*Baroda/i,
    bankName: "Bank of Baroda",
    debit: /(?:debited|debit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|credit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
  },
  {
    bank: /Canara/i,
    bankName: "Canara Bank",
    debit: /(?:debited|debit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|credit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
  },
  {
    bank: /IndusInd/i,
    bankName: "IndusInd Bank",
    debit: /(?:debited|debit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|credit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
  },
  {
    bank: /Yes\s*Bank/i,
    bankName: "Yes Bank",
    debit: /(?:debited|debit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|credit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
  },
  {
    bank: /Federal\s*Bank/i,
    bankName: "Federal Bank",
    debit: /(?:debited|debit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
    credit: /(?:credited|credit)\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i,
  },
];

const GENERIC_AMOUNT = /(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i;
const GENERIC_DEBIT = /(?:debited|withdrawn|spent|purchase|debit|paid|Dr)/i;
const GENERIC_CREDIT = /(?:credited|received|deposit|refund|credit|Cr)/i;

const DATE_PATTERNS = [
  /(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})/,
  /(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/,
  /(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{2,4})/i,
];

const ACCT_PATTERNS = [
  /(?:A\/c|Acct?|account)\s*(?:no\.?|number|#)?\s*[xX*]*(\d{3,4})/i,
  /[xX*]+(\d{3,4})/,
];

const BALANCE_PATTERN = /(?:Bal|Balance|Avl\.?\s*Bal|Available)\s*[:.]?\s*(?:Rs\.?|INR)?\s*([\d,]+\.?\d*)/i;

const UPI_REF_PATTERN = /(?:UPI[-/]?\s*(?:Ref|TxnId)?[-/:]?\s*)([A-Za-z0-9]+)/i;
const IMPS_REF = /(?:IMPS[-/]?\s*(?:Ref)?[-/:]?\s*)([A-Za-z0-9]+)/i;
const NEFT_REF = /(?:NEFT[-/]?\s*(?:Ref)?[-/:]?\s*)([A-Za-z0-9]+)/i;

function parseAmount(raw: string): number {
  return Math.round(parseFloat(raw.replace(/,/g, "")) * 100);
}

function extractDate(text: string): string {
  for (const p of DATE_PATTERNS) {
    const m = text.match(p);
    if (m) {
      const d = new Date(m[1].replace(/\./g, "/"));
      if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function extractRef(text: string): string {
  const upi = text.match(UPI_REF_PATTERN);
  if (upi) return `UPI/${upi[1]}`;
  const imps = text.match(IMPS_REF);
  if (imps) return `IMPS/${imps[1]}`;
  const neft = text.match(NEFT_REF);
  if (neft) return `NEFT/${neft[1]}`;
  return `SMS/${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
}

function extractAccount(text: string): string | null {
  for (const p of ACCT_PATTERNS) {
    const m = text.match(p);
    if (m) return `XXXX${m[1]}`;
  }
  return null;
}

function categorize(text: string): string {
  const t = text.toUpperCase();
  if (/SWIGGY|ZOMATO|FOOD|RESTAURANT|BIGBASKET|DMART|GROFER/i.test(t)) return "Food & Dining";
  if (/UBER|OLA|RAPIDO|IRCTC|METRO|FUEL|PETROL/i.test(t)) return "Transportation";
  if (/AMAZON|FLIPKART|MYNTRA|SHOPPING|AJIO/i.test(t)) return "Shopping";
  if (/NETFLIX|HOTSTAR|SPOTIFY|PRIME|MOVIE|BOOKMYSHOW/i.test(t)) return "Entertainment";
  if (/ELECTRIC|GAS|WATER|RECHARGE|JIO|AIRTEL|BSNL|BROADBAND|BILL/i.test(t)) return "Utilities";
  if (/PHARMA|MEDICAL|HOSPITAL|DOCTOR|APOLLO|HEALTH/i.test(t)) return "Healthcare";
  if (/RENT|EMI|LOAN|MORTGAGE|HOUSING/i.test(t)) return "Housing";
  if (/SALARY|WAGES/i.test(t)) return "Salary";
  if (/INTEREST|DIVIDEND|MUTUAL|FUND|INVEST/i.test(t)) return "Investment";
  if (/FREELANCE|CONSULT/i.test(t)) return "Freelance";
  return "Other";
}

export function parseSingleSms(text: string): ParsedTransaction | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  let bankName: string | null = null;
  let amount: number | null = null;
  let type: "income" | "expense" | null = null;

  for (const pat of SMS_PATTERNS) {
    if (!pat.bank.test(trimmed)) continue;
    bankName = pat.bankName;

    if (pat.debit) {
      const dm = trimmed.match(pat.debit);
      if (dm) { amount = parseAmount(dm[1]); type = "expense"; break; }
    }
    if (pat.credit) {
      const cm = trimmed.match(pat.credit);
      if (cm) { amount = parseAmount(cm[1]); type = "income"; break; }
    }
    break;
  }

  if (amount == null) {
    const amtMatch = trimmed.match(GENERIC_AMOUNT);
    if (!amtMatch) return null;
    amount = parseAmount(amtMatch[1]);
  }

  if (type == null) {
    if (GENERIC_DEBIT.test(trimmed)) type = "expense";
    else if (GENERIC_CREDIT.test(trimmed)) type = "income";
    else return null;
  }

  if (amount <= 0) return null;

  const balMatch = trimmed.match(BALANCE_PATTERN);
  const balance = balMatch ? parseAmount(balMatch[1]) : null;

  return {
    bankRef: extractRef(trimmed),
    date: extractDate(trimmed),
    description: trimmed.slice(0, 200),
    type,
    amountCents: amount,
    balance,
    category: categorize(trimmed),
  };
}

export function parseSmsMessages(rawText: string): {
  bankName: string | null;
  accountNumberMasked: string | null;
  transactions: ParsedTransaction[];
} {
  const lines = rawText
    .split(/\n{2,}|\r\n{2,}|---+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ParsedTransaction[] = [];
  let bankName: string | null = null;
  let account: string | null = null;
  const seen = new Set<string>();

  for (const line of lines) {
    const tx = parseSingleSms(line);
    if (!tx) continue;

    if (!bankName) {
      for (const pat of SMS_PATTERNS) {
        if (pat.bank.test(line)) { bankName = pat.bankName; break; }
      }
    }
    if (!account) account = extractAccount(line);

    const dedup = `${tx.date}|${tx.amountCents}|${tx.type}|${tx.description.slice(0, 50)}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);

    results.push(tx);
  }

  return {
    bankName,
    accountNumberMasked: account,
    transactions: results.sort((a, b) => b.date.localeCompare(a.date)),
  };
}

// ---------------------------------------------------------------------------
// PDF Statement Parser — Gemini Vision
// ---------------------------------------------------------------------------

const STATEMENT_PROMPT = `You are a bank statement parser. Analyze this bank statement PDF/image and extract ALL transactions into a JSON object.

Return ONLY valid JSON in this exact format:
{
  "bank_name": "string or null",
  "account_number_masked": "string like XXXX1234 or null",
  "closing_balance": number or null,
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "description": "narration text",
      "type": "debit" or "credit",
      "amount": number (positive, in rupees),
      "balance": number or null,
      "ref": "reference number or null"
    }
  ]
}

Rules:
- Extract EVERY row from the statement table
- "type" must be "debit" for money going out, "credit" for money coming in
- "amount" must be a positive number in rupees (not paise)
- "date" must be YYYY-MM-DD format
- Include the reference/UTR/UPI number if visible
- If a row has both debit and credit columns, use whichever has a value
- Parse ALL pages if multi-page`;

const MODELS = ["gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-2.5-flash"];
const MAX_RETRIES = 2;

async function callGeminiForStatement(
  apiKey: string,
  base64: string,
  mimeType: string,
): Promise<string> {
  const genAI = new GoogleGenerativeAI(apiKey);
  const content = [
    STATEMENT_PROMPT,
    { inlineData: { mimeType, data: base64 } },
  ];

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const modelName = attempt === 0 ? MODELS[0] : MODELS[attempt % MODELS.length];
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(content);
      return result.response.text();
    } catch (err: any) {
      const msg = err?.message ?? "";
      const isRetryable = msg.includes("fetch failed") || msg.includes("503") || msg.includes("429");
      if (!isRetryable || attempt === MAX_RETRIES) throw err;
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw new Error("All Gemini attempts failed");
}

function normalizeDate(raw: string): string {
  if (!raw) return new Date().toISOString().slice(0, 10);
  const d = new Date(raw);
  if (isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export async function parseBankStatement(
  buffer: Buffer,
  mimeType: string,
): Promise<StatementParseResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

  const base64 = buffer.toString("base64");
  const text = await callGeminiForStatement(apiKey, base64, mimeType);

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return { bankName: null, accountNumberMasked: null, transactions: [], closingBalance: null };
  }

  try {
    const data = JSON.parse(jsonMatch[0]);
    const rawTxns: any[] = Array.isArray(data.transactions) ? data.transactions : [];

    const transactions: ParsedTransaction[] = rawTxns
      .filter((t) => t && typeof t.amount === "number" && t.amount > 0)
      .map((t) => ({
        bankRef: t.ref ?? `STMT/${crypto.randomUUID().slice(0, 12).toUpperCase()}`,
        date: normalizeDate(t.date),
        description: String(t.description ?? "").slice(0, 300),
        type: t.type === "credit" ? "income" as const : "expense" as const,
        amountCents: Math.round((t.amount ?? 0) * 100),
        balance: typeof t.balance === "number" ? Math.round(t.balance * 100) : null,
        category: categorize(String(t.description ?? "")),
      }));

    return {
      bankName: data.bank_name ?? null,
      accountNumberMasked: data.account_number_masked ?? null,
      transactions: transactions.sort((a, b) => b.date.localeCompare(a.date)),
      closingBalance: typeof data.closing_balance === "number"
        ? Math.round(data.closing_balance * 100)
        : null,
    };
  } catch {
    return { bankName: null, accountNumberMasked: null, transactions: [], closingBalance: null };
  }
}
