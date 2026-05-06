import crypto from "node:crypto";
import { env } from "./env.js";

export type BankProvider = "setu_aa" | "plaid" | "mock";

export type BankInfo = {
  bankName: string;
  accountType: "savings" | "current" | "credit_card" | "wallet";
  accountNumberMasked: string;
  ifsc: string | null;
};

export type ConsentResult = {
  consentId: string;
  externalAccountId: string;
  redirectUrl: string | null;
  bank: BankInfo;
};

export type SyncedTransaction = {
  bankRef: string;
  type: "income" | "expense";
  amountCents: number;
  date: string;
  description: string;
  category: string;
  upiId: string | null;
  counterparty: string | null;
};

export type SyncResult = {
  balanceCents: number | null;
  transactions: SyncedTransaction[];
};

export interface BankAggregator {
  initiateConsent(userId: string, upiId: string | null, bankName: string): Promise<ConsentResult>;
  fetchTransactions(consentId: string, externalAccountId: string, fromDate: string | null): Promise<SyncResult>;
  revokeConsent(consentId: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// Setu Account Aggregator – real integration
// ---------------------------------------------------------------------------

const FI_CATEGORY_MAP: Record<string, string> = {
  GENERAL: "Other",
  TRANSFER: "Other",
  "UPI-PAY": "Shopping",
  "UPI-CR": "Other",
  SALARY: "Salary",
  INTEREST: "Investment",
  EMI: "Housing",
  FOOD: "Food & Dining",
  TRAVEL: "Transportation",
  ENTERTAINMENT: "Entertainment",
  MEDICAL: "Healthcare",
  UTILITIES: "Utilities",
  SHOPPING: "Shopping",
};

function categorizeTransaction(narration: string, mode: string): string {
  const n = narration.toUpperCase();
  if (mode === "UPI" || n.includes("UPI")) {
    if (n.includes("SWIGGY") || n.includes("ZOMATO") || n.includes("FOOD")) return "Food & Dining";
    if (n.includes("UBER") || n.includes("OLA") || n.includes("RAPIDO")) return "Transportation";
    if (n.includes("NETFLIX") || n.includes("HOTSTAR") || n.includes("SPOTIFY")) return "Entertainment";
    if (n.includes("AMAZON") || n.includes("FLIPKART") || n.includes("MYNTRA")) return "Shopping";
    if (n.includes("PHARMA") || n.includes("MEDICAL") || n.includes("APOLLO")) return "Healthcare";
    if (n.includes("ELECTRIC") || n.includes("GAS") || n.includes("WATER") || n.includes("RECHARGE")) return "Utilities";
    return "Shopping";
  }
  if (n.includes("SALARY") || n.includes("WAGES")) return "Salary";
  if (n.includes("INTEREST") || n.includes("DIVIDEND")) return "Investment";
  if (n.includes("RENT") || n.includes("EMI")) return "Housing";
  return FI_CATEGORY_MAP[mode] ?? "Other";
}

function extractUpiId(narration: string): string | null {
  const match = narration.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9]+)/);
  return match?.[1] ?? null;
}

export class SetuAggregator implements BankAggregator {
  private clientId: string;
  private clientSecret: string;
  private baseUrl: string;
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;

  constructor(clientId: string, clientSecret: string, baseUrl: string) {
    if (!clientId || !clientSecret) {
      throw new Error("SETU_CLIENT_ID and SETU_CLIENT_SECRET are required for Setu AA integration.");
    }
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && Date.now() < this.tokenExpiresAt) {
      return this.accessToken;
    }

    const res = await fetch(`${this.baseUrl}/v2/auth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientID: this.clientId,
        secret: this.clientSecret,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Setu auth failed (${res.status}): ${body.slice(0, 200)}`);
    }

    const data = (await res.json()) as { accessToken: string; expiresIn?: number };
    this.accessToken = data.accessToken;
    this.tokenExpiresAt = Date.now() + ((data.expiresIn ?? 1800) - 60) * 1000;
    return this.accessToken;
  }

  private async setuFetch(path: string, init: RequestInit = {}): Promise<Response> {
    const token = await this.getAccessToken();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-product-instance-id": this.clientId,
      ...(init.headers as Record<string, string> ?? {}),
    };

    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });

    if (res.status === 401) {
      this.accessToken = null;
      const retryToken = await this.getAccessToken();
      headers.Authorization = `Bearer ${retryToken}`;
      return fetch(`${this.baseUrl}${path}`, { ...init, headers });
    }

    return res;
  }

  async initiateConsent(
    _userId: string,
    upiId: string | null,
    bankName: string,
  ): Promise<ConsentResult> {
    const vua = upiId ?? `customer@${bankName.toLowerCase().replace(/\s+/g, "")}`;

    const now = new Date();
    const consentStart = now.toISOString();
    const consentExpiry = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    const dataFrom = new Date(now.getFullYear(), now.getMonth() - 6, 1).toISOString();
    const dataTo = now.toISOString();

    const res = await this.setuFetch("/v2/consents", {
      method: "POST",
      body: JSON.stringify({
        Detail: {
          consentStart,
          consentExpiry,
          Customer: { id: vua },
          FIDataRange: { from: dataFrom, to: dataTo },
          consentMode: "VIEW",
          fetchType: "PERIODIC",
          consentTypes: ["TRANSACTIONS", "PROFILE", "SUMMARY"],
          fiTypes: ["DEPOSIT"],
          DataLife: { unit: "MONTH", value: 6 },
          Frequency: { unit: "DAY", value: 1 },
        },
        redirectUrl: `${env.frontendOrigin}/accounts?consent=success`,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Setu consent creation failed (${res.status}): ${body.slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      id: string;
      url: string;
      status: string;
    };

    return {
      consentId: data.id,
      externalAccountId: data.id,
      redirectUrl: data.url,
      bank: {
        bankName,
        accountType: "savings",
        accountNumberMasked: "XXXX****",
        ifsc: null,
      },
    };
  }

  async fetchTransactions(
    consentId: string,
    _externalAccountId: string,
    fromDate: string | null,
  ): Promise<SyncResult> {
    const consentRes = await this.setuFetch(`/v2/consents/${consentId}`);
    if (!consentRes.ok) {
      throw new Error(`Consent status check failed: ${consentRes.status}`);
    }
    const consentData = (await consentRes.json()) as { status: string };
    if (consentData.status !== "ACTIVE" && consentData.status !== "APPROVED") {
      throw new Error(`Consent is not active (status: ${consentData.status}). User may need to re-approve.`);
    }

    const now = new Date();
    const from = fromDate ?? new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().slice(0, 10);
    const to = now.toISOString().slice(0, 10);

    const sessionRes = await this.setuFetch("/v2/sessions", {
      method: "POST",
      body: JSON.stringify({
        consentId,
        DataRange: {
          from: `${from}T00:00:00.000Z`,
          to: `${to}T23:59:59.999Z`,
        },
        format: "json",
      }),
    });

    if (!sessionRes.ok) {
      const body = await sessionRes.text().catch(() => "");
      throw new Error(`Data session creation failed (${sessionRes.status}): ${body.slice(0, 300)}`);
    }

    const sessionData = (await sessionRes.json()) as { id: string; status: string };

    let attempts = 0;
    const maxAttempts = 10;
    let fiData: any = null;

    while (attempts < maxAttempts) {
      await new Promise((r) => setTimeout(r, 2000));
      attempts++;

      const dataRes = await this.setuFetch(`/v2/sessions/${sessionData.id}`);
      if (!dataRes.ok) continue;

      const payload = await dataRes.json() as any;
      if (payload.status === "COMPLETED" || payload.status === "PARTIAL") {
        fiData = payload;
        break;
      }
      if (payload.status === "FAILED" || payload.status === "EXPIRED") {
        throw new Error(`Data fetch failed with status: ${payload.status}`);
      }
    }

    if (!fiData) {
      throw new Error("Timed out waiting for bank data. Please try again.");
    }

    const transactions: SyncedTransaction[] = [];
    let balanceCents: number | null = null;

    const fiAccounts: any[] = fiData.Payload ?? fiData.payload ?? [];
    for (const fiAccount of fiAccounts) {
      const decryptedFI = fiAccount.decryptedFI ?? fiAccount;
      const account = decryptedFI?.account ?? {};
      const summary = account?.Summary ?? {};
      const txnList: any[] = account?.Transactions?.Transaction ?? [];

      if (summary?.currentBalance) {
        balanceCents = Math.round(parseFloat(summary.currentBalance) * 100);
      }

      for (const tx of txnList) {
        const amount = parseFloat(tx.amount ?? "0");
        const isCredit = tx.type === "CREDIT";
        const narration = tx.narration ?? tx.reference ?? "";
        const mode = tx.mode ?? "";
        const txnDate = tx.valueDate ?? tx.transactionTimestamp ?? "";
        const dateStr = txnDate.slice(0, 10);
        const ref = tx.txnId ?? tx.reference ?? `${dateStr}-${crypto.randomUUID().slice(0, 8)}`;

        transactions.push({
          bankRef: ref,
          type: isCredit ? "income" : "expense",
          amountCents: Math.round(amount * 100),
          date: dateStr,
          description: narration || (isCredit ? "Credit" : "Debit"),
          category: categorizeTransaction(narration, mode),
          upiId: extractUpiId(narration),
          counterparty: narration.split("/")[1]?.trim() ?? null,
        });
      }
    }

    return {
      balanceCents,
      transactions: transactions.sort((a, b) => b.date.localeCompare(a.date)),
    };
  }

  async revokeConsent(consentId: string): Promise<void> {
    await this.setuFetch(`/v2/consents/${consentId}`, { method: "DELETE" });
  }
}

// ---------------------------------------------------------------------------
// Mock provider – generates realistic-looking Indian bank transactions
// ---------------------------------------------------------------------------

const INDIAN_BANKS: Record<string, { ifsc: string; prefix: string }> = {
  "State Bank of India": { ifsc: "SBIN0001234", prefix: "XXXX1234" },
  "HDFC Bank": { ifsc: "HDFC0002345", prefix: "XXXX5678" },
  "ICICI Bank": { ifsc: "ICIC0003456", prefix: "XXXX9012" },
  "Axis Bank": { ifsc: "UTIB0004567", prefix: "XXXX3456" },
  "Kotak Mahindra Bank": { ifsc: "KKBK0005678", prefix: "XXXX7890" },
  "Punjab National Bank": { ifsc: "PUNB0006789", prefix: "XXXX2345" },
  "Bank of Baroda": { ifsc: "BARB0007890", prefix: "XXXX6789" },
  "Canara Bank": { ifsc: "CNRB0008901", prefix: "XXXX0123" },
};

const UPI_MERCHANTS = [
  { name: "Swiggy", upi: "swiggy@axisbank", category: "Food & Dining" },
  { name: "Zomato", upi: "zomato@hdfcbank", category: "Food & Dining" },
  { name: "Amazon Pay", upi: "amazonpay@apl", category: "Shopping" },
  { name: "Flipkart", upi: "flipkart@axl", category: "Shopping" },
  { name: "Uber India", upi: "uber@icici", category: "Transportation" },
  { name: "Ola Cabs", upi: "olacabs@ybl", category: "Transportation" },
  { name: "Netflix", upi: "netflix@hdfcbank", category: "Entertainment" },
  { name: "Jio Recharge", upi: "jio@axisbank", category: "Utilities" },
  { name: "Electricity Bill", upi: "bescom@sbi", category: "Utilities" },
  { name: "PhonePe Merchant", upi: "merchant@ybl", category: "Shopping" },
  { name: "Google Pay Merchant", upi: "gpay@okhdfcbank", category: "Shopping" },
  { name: "DMart", upi: "dmart@icici", category: "Food & Dining" },
  { name: "BigBasket", upi: "bigbasket@ybl", category: "Food & Dining" },
  { name: "Pharmacy", upi: "medplus@sbi", category: "Healthcare" },
  { name: "Gym Membership", upi: "cultfit@axisbank", category: "Healthcare" },
];

const INCOME_SOURCES = [
  { name: "Salary Credit", category: "Salary" },
  { name: "Freelance Payment", category: "Freelance" },
  { name: "UPI Transfer Received", category: "Other" },
  { name: "Cashback Credit", category: "Other" },
  { name: "Interest Credit", category: "Investment" },
];

function randomBetween(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateMockTransactions(fromDate: string | null): SyncedTransaction[] {
  const txns: SyncedTransaction[] = [];
  const now = new Date();
  const start = fromDate ? new Date(fromDate) : new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const dayCount = Math.min(
    Math.ceil((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)),
    90,
  );

  for (let d = 0; d < dayCount; d++) {
    const txDate = new Date(start);
    txDate.setDate(txDate.getDate() + d);
    if (txDate > now) break;
    const dateStr = txDate.toISOString().slice(0, 10);

    const dailyTxCount = randomBetween(0, 4);
    for (let t = 0; t < dailyTxCount; t++) {
      const merchant = UPI_MERCHANTS[randomBetween(0, UPI_MERCHANTS.length - 1)];
      txns.push({
        bankRef: `UPI/${crypto.randomUUID().slice(0, 12).toUpperCase()}`,
        type: "expense",
        amountCents: randomBetween(50, 5000) * 100,
        date: dateStr,
        description: `UPI-${merchant.name}`,
        category: merchant.category,
        upiId: merchant.upi,
        counterparty: merchant.name,
      });
    }

    if (txDate.getDate() === 1 || (txDate.getDate() === 15 && Math.random() > 0.5)) {
      const src = INCOME_SOURCES[randomBetween(0, INCOME_SOURCES.length - 1)];
      const amount = src.category === "Salary" ? randomBetween(30000, 150000) : randomBetween(1000, 20000);
      txns.push({
        bankRef: `NEFT/${crypto.randomUUID().slice(0, 12).toUpperCase()}`,
        type: "income",
        amountCents: amount * 100,
        date: dateStr,
        description: src.name,
        category: src.category,
        upiId: null,
        counterparty: null,
      });
    }
  }

  return txns.sort((a, b) => b.date.localeCompare(a.date));
}

export class MockAggregator implements BankAggregator {
  async initiateConsent(
    _userId: string,
    _upiId: string | null,
    bankName: string,
  ): Promise<ConsentResult> {
    if (env.nodeEnv === "production") {
      throw new Error("Mock provider is disabled in production. Configure SETU_CLIENT_ID and SETU_CLIENT_SECRET.");
    }

    const bank = INDIAN_BANKS[bankName];
    if (!bank) {
      const names = Object.keys(INDIAN_BANKS);
      const fallbackName = names[randomBetween(0, names.length - 1)];
      const fallback = INDIAN_BANKS[fallbackName];
      return {
        consentId: `mock_consent_${crypto.randomUUID()}`,
        externalAccountId: `mock_acct_${crypto.randomUUID()}`,
        redirectUrl: null,
        bank: {
          bankName: fallbackName,
          accountType: "savings",
          accountNumberMasked: fallback.prefix,
          ifsc: fallback.ifsc,
        },
      };
    }

    return {
      consentId: `mock_consent_${crypto.randomUUID()}`,
      externalAccountId: `mock_acct_${crypto.randomUUID()}`,
      redirectUrl: null,
      bank: {
        bankName,
        accountType: "savings",
        accountNumberMasked: bank.prefix,
        ifsc: bank.ifsc,
      },
    };
  }

  async fetchTransactions(
    _consentId: string,
    _externalAccountId: string,
    fromDate: string | null,
  ): Promise<SyncResult> {
    const transactions = generateMockTransactions(fromDate);
    const totalIncome = transactions
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amountCents, 0);
    const totalExpense = transactions
      .filter((t) => t.type === "expense")
      .reduce((s, t) => s + t.amountCents, 0);

    return {
      balanceCents: totalIncome - totalExpense + randomBetween(10000, 500000) * 100,
      transactions,
    };
  }

  async revokeConsent(_consentId: string): Promise<void> {}
}

// ---------------------------------------------------------------------------
// Provider factory
// ---------------------------------------------------------------------------
export function createAggregator(provider: BankProvider): BankAggregator {
  switch (provider) {
    case "mock":
      return new MockAggregator();
    case "setu_aa":
      return new SetuAggregator(env.setuClientId, env.setuClientSecret, env.setuBaseUrl);
    case "plaid":
      throw new Error("Plaid integration not yet configured. Set PLAID_CLIENT_ID and PLAID_SECRET.");
    default:
      throw new Error(`Unknown bank provider: ${provider}`);
  }
}

export const SUPPORTED_BANKS = Object.keys(INDIAN_BANKS);
