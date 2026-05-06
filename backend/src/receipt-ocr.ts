import { GoogleGenerativeAI } from "@google/generative-ai";

const GEMINI_PROMPT = `You are a financial data extractor. Analyze this bill or receipt image and return ONLY a JSON object with these fields: { merchant: string, date: string, total: number, currency: string, line_items: [{ description: string, amount: number }], category: string }. If a field is not found, return null for it.`;

export type ParsedReceipt = {
  merchant: string | null;
  dateIso: string | null;
  totalAmount: number | null;
  currency: string | null;
  category: string | null;
  lineItems: Array<{ description: string; amount: number }>;
};

function normalizeDate(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

const EMPTY_RESULT: ParsedReceipt = {
  merchant: null,
  dateIso: null,
  totalAmount: null,
  currency: null,
  category: null,
  lineItems: [],
};

const MODELS = ["gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-2.5-flash"];
const MAX_RETRIES = 2;

async function callGemini(apiKey: string, base64: string, mimeType: string): Promise<string> {
  const genAI = new GoogleGenerativeAI(apiKey);
  const content = [
    GEMINI_PROMPT,
    { inlineData: { mimeType: mimeType || "image/jpeg", data: base64 } },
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
      const delay = 1000 * (attempt + 1);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw new Error("All Gemini attempts failed");
}

export async function parseReceiptImage(
  buffer: Buffer,
  mimeType: string,
): Promise<ParsedReceipt> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const base64 = buffer.toString("base64");
  const text = await callGemini(apiKey, base64, mimeType);

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return { ...EMPTY_RESULT };

  try {
    const data = JSON.parse(jsonMatch[0]);
    return {
      merchant: data.merchant ?? null,
      dateIso: normalizeDate(data.date),
      totalAmount: typeof data.total === "number" ? data.total : null,
      currency: data.currency ?? null,
      category: data.category ?? null,
      lineItems: Array.isArray(data.line_items)
        ? data.line_items.filter(
            (item: { description?: string }) => item?.description,
          )
        : [],
    };
  } catch {
    return { ...EMPTY_RESULT };
  }
}
