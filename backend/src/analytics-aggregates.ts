import { centsToDollars } from "./money.js";
import { TransactionModel } from "./mongo.js";

export type AnalyticsSummary = {
  from: string | null;
  to: string | null;
  income: number;
  expenses: number;
  net: number;
};

export type AnalyticsMonthlyRow = { month: string; income: number; expenses: number };
export type AnalyticsCategoryRow = { category: string; expenses: number };

function buildDateQuery(from?: string | null, to?: string | null) {
  const query: Record<string, unknown> = {};
  if (from || to) {
    query.date = {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lte: to } : {}),
    };
  }
  return query;
}

export async function aggregateSummaryForUser(
  userId: string,
  from?: string | null,
  to?: string | null,
): Promise<AnalyticsSummary> {
  const query: Record<string, unknown> = { user_id: userId, ...buildDateQuery(from, to) };

  const txs = await TransactionModel.find(query).lean<
    {
      type: "income" | "expense";
      amount_cents: number;
    }[]
  >();

  const incomeCents = txs.filter((t) => t.type === "income").reduce((sum, t) => sum + t.amount_cents, 0);
  const expenseCents = txs.filter((t) => t.type === "expense").reduce((sum, t) => sum + t.amount_cents, 0);

  return {
    from: from ?? null,
    to: to ?? null,
    income: centsToDollars(incomeCents),
    expenses: centsToDollars(expenseCents),
    net: centsToDollars(incomeCents - expenseCents),
  };
}

export async function aggregateMonthlyForUser(
  userId: string,
  from?: string | null,
  to?: string | null,
): Promise<AnalyticsMonthlyRow[]> {
  const query: Record<string, unknown> = { user_id: userId, ...buildDateQuery(from, to) };

  const txs = await TransactionModel.find(query).lean<
    {
      type: "income" | "expense";
      amount_cents: number;
      date: string;
    }[]
  >();

  const map = new Map<string, { income_cents: number; expense_cents: number }>();
  for (const t of txs) {
    const month = t.date.slice(0, 7);
    const cur = map.get(month) ?? { income_cents: 0, expense_cents: 0 };
    if (t.type === "income") cur.income_cents += t.amount_cents;
    else cur.expense_cents += t.amount_cents;
    map.set(month, cur);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      income: centsToDollars(v.income_cents),
      expenses: centsToDollars(v.expense_cents),
    }));
}

export async function aggregateCategoriesForUser(
  userId: string,
  from?: string | null,
  to?: string | null,
): Promise<AnalyticsCategoryRow[]> {
  const query: Record<string, unknown> = {
    user_id: userId,
    type: "expense",
    ...buildDateQuery(from, to),
  };

  const txs = await TransactionModel.find(query).lean<
    {
      category: string;
      amount_cents: number;
    }[]
  >();

  const map = new Map<string, number>();
  for (const t of txs) {
    map.set(t.category, (map.get(t.category) ?? 0) + t.amount_cents);
  }

  return Array.from(map.entries())
    .map(([category, expense_cents]) => ({
      category,
      expenses: centsToDollars(expense_cents),
    }))
    .sort((a, b) => b.expenses - a.expenses);
}

export async function aggregateSummaryGlobal(
  from?: string | null,
  to?: string | null,
): Promise<AnalyticsSummary> {
  const datePart = buildDateQuery(from, to);
  const query = Object.keys(datePart).length ? datePart : {};
  const txs = await TransactionModel.find(query).lean<
    {
      type: "income" | "expense";
      amount_cents: number;
    }[]
  >();

  const incomeCents = txs.filter((t) => t.type === "income").reduce((sum, t) => sum + t.amount_cents, 0);
  const expenseCents = txs.filter((t) => t.type === "expense").reduce((sum, t) => sum + t.amount_cents, 0);

  return {
    from: from ?? null,
    to: to ?? null,
    income: centsToDollars(incomeCents),
    expenses: centsToDollars(expenseCents),
    net: centsToDollars(incomeCents - expenseCents),
  };
}

export async function aggregateMonthlyGlobal(
  from?: string | null,
  to?: string | null,
): Promise<AnalyticsMonthlyRow[]> {
  const datePart = buildDateQuery(from, to);
  const query = Object.keys(datePart).length ? datePart : {};
  const txs = await TransactionModel.find(query).lean<
    {
      type: "income" | "expense";
      amount_cents: number;
      date: string;
    }[]
  >();

  const map = new Map<string, { income_cents: number; expense_cents: number }>();
  for (const t of txs) {
    const month = t.date.slice(0, 7);
    const cur = map.get(month) ?? { income_cents: 0, expense_cents: 0 };
    if (t.type === "income") cur.income_cents += t.amount_cents;
    else cur.expense_cents += t.amount_cents;
    map.set(month, cur);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      income: centsToDollars(v.income_cents),
      expenses: centsToDollars(v.expense_cents),
    }));
}
