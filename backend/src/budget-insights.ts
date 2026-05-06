import { centsToDollars } from "./money.js";
import { BudgetModel, TransactionModel } from "./mongo.js";

export type BudgetInsight = {
  id: string;
  category: string;
  monthlyLimit: number;
  color: string | null;
  createdAt: string;
  spent: number;
  averageDailySpend: number;
  predictedSpent: number;
  predictedUsagePct: number;
  projectedOverage: number;
  remaining: number;
  daysElapsed: number;
  totalDays: number;
  status: "good" | "watch" | "at_risk" | "over";
};

function localIso(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function clamp(n: number, min: number, max: number) {
  return Math.min(Math.max(n, min), max);
}

type ExpenseTx = {
  category: string;
  amount_cents: number;
  date: string;
};

export async function computeBudgetInsightsForUser(userId: string): Promise<BudgetInsight[]> {
  const now = new Date();
  const monthStartDate = startOfMonth(now);
  const monthEndDate = endOfMonth(now);
  const monthStart = localIso(monthStartDate);
  const today = localIso(now);
  const totalDays = monthEndDate.getDate();
  const daysElapsed = clamp(now.getDate(), 1, totalDays);
  const currentMonthKey = monthKey(now);

  const historyStartDate = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  const historyStart = localIso(historyStartDate);
  const previousMonthKeys = Array.from({ length: 3 }, (_, idx) =>
    monthKey(new Date(now.getFullYear(), now.getMonth() - (idx + 1), 1)),
  );

  const [budgets, expenses] = await Promise.all([
    BudgetModel.find({ user_id: userId })
      .sort({ category: 1 })
      .lean<
        {
          _id: string;
          category: string;
          monthly_limit_cents: number;
          color: string | null;
          created_at: string;
        }[]
      >(),
    TransactionModel.find({
      user_id: userId,
      type: "expense",
      date: { $gte: historyStart, $lte: today },
    }).lean<ExpenseTx[]>(),
  ]);

  const currentSpentByCategory = new Map<string, number>();
  const monthlyHistoryByCategory = new Map<string, Map<string, number>>();

  for (const tx of expenses) {
    const key = tx.category;
    const month = tx.date.slice(0, 7);
    const amount = tx.amount_cents;

    if (month === currentMonthKey && tx.date >= monthStart && tx.date <= today) {
      currentSpentByCategory.set(key, (currentSpentByCategory.get(key) ?? 0) + amount);
    }

    if (previousMonthKeys.includes(month)) {
      const byMonth = monthlyHistoryByCategory.get(key) ?? new Map<string, number>();
      byMonth.set(month, (byMonth.get(month) ?? 0) + amount);
      monthlyHistoryByCategory.set(key, byMonth);
    }
  }

  return budgets.map((budget) => {
    const spentCents = currentSpentByCategory.get(budget.category) ?? 0;
    const historyByMonth = monthlyHistoryByCategory.get(budget.category) ?? new Map<string, number>();
    const historicalAverageCents =
      previousMonthKeys.reduce((sum, month) => sum + (historyByMonth.get(month) ?? 0), 0) /
      previousMonthKeys.length;

    const pacePredictionCents = spentCents === 0 ? 0 : (spentCents / daysElapsed) * totalDays;
    const monthProgress = daysElapsed / totalDays;
    const currentWeight = clamp(0.35 + monthProgress * 0.5, 0.35, 0.85);
    const predictedCents =
      historicalAverageCents === 0
        ? pacePredictionCents
        : pacePredictionCents * currentWeight + historicalAverageCents * (1 - currentWeight);

    const limitCents = budget.monthly_limit_cents;
    const predictedUsagePct = limitCents > 0 ? (predictedCents / limitCents) * 100 : 0;
    const projectedOverageCents = Math.max(predictedCents - limitCents, 0);
    const remainingCents = limitCents - spentCents;

    let status: BudgetInsight["status"] = "good";
    if (limitCents <= 0) {
      if (spentCents > 0 || predictedCents > 0) status = "over";
    } else if (spentCents >= limitCents) {
      status = "over";
    } else if (predictedCents >= limitCents) {
      status = "at_risk";
    } else if (predictedUsagePct >= 90 || spentCents / limitCents >= 0.8) {
      status = "watch";
    }

    return {
      id: String(budget._id),
      category: budget.category,
      monthlyLimit: centsToDollars(limitCents),
      color: budget.color ?? null,
      createdAt: budget.created_at,
      spent: centsToDollars(spentCents),
      averageDailySpend: centsToDollars(spentCents / daysElapsed),
      predictedSpent: centsToDollars(predictedCents),
      predictedUsagePct,
      projectedOverage: centsToDollars(projectedOverageCents),
      remaining: centsToDollars(remainingCents),
      daysElapsed,
      totalDays,
      status,
    };
  });
}
