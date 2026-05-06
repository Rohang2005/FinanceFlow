export type BudgetInsightStatus = 'good' | 'watch' | 'at_risk' | 'over';

export type BudgetInsightRow = {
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
  status: BudgetInsightStatus;
};

export function getBudgetInsightTone(status: BudgetInsightStatus, color: string | null) {
  if (status === 'over') return '#f43f5e';
  if (status === 'at_risk') return '#ef4444';
  if (status === 'watch') return '#f59e0b';
  return color ?? '#3b82f6';
}

export function getBudgetInsightLabel(status: BudgetInsightStatus) {
  if (status === 'over') return 'Over budget';
  if (status === 'at_risk') return 'At risk';
  if (status === 'watch') return 'Watch list';
  return 'On track';
}

export function getBudgetInsightPriority(status: BudgetInsightStatus) {
  if (status === 'over') return 0;
  if (status === 'at_risk') return 1;
  if (status === 'watch') return 2;
  return 3;
}

export function sortBudgetInsights(rows: BudgetInsightRow[]) {
  return [...rows].sort((a, b) => {
    const priorityDiff = getBudgetInsightPriority(a.status) - getBudgetInsightPriority(b.status);
    if (priorityDiff !== 0) return priorityDiff;
    return b.predictedUsagePct - a.predictedUsagePct;
  });
}

export function getAttentionBudgetInsights(rows: BudgetInsightRow[]) {
  return sortBudgetInsights(rows).filter((row) => row.status !== 'good');
}

export function getRemainingDays(row: BudgetInsightRow) {
  return Math.max(row.totalDays - row.daysElapsed, 0);
}

export function getSafeDailySpend(row: BudgetInsightRow) {
  const remainingDays = getRemainingDays(row);
  if (remainingDays <= 0) return 0;
  return Math.max(row.monthlyLimit - row.spent, 0) / remainingDays;
}

export function getBudgetInsightSummary(
  row: BudgetInsightRow,
  formatCurrency: (value: number, options?: Intl.NumberFormatOptions) => string,
) {
  if (row.status === 'over') {
    return `You are already over budget by ${formatCurrency(Math.max(row.spent - row.monthlyLimit, 0), {
      maximumFractionDigits: 0,
    })}.`;
  }
  if (row.status === 'at_risk') {
    return `At the current pace, this category is projected to exceed budget by ${formatCurrency(row.projectedOverage, {
      maximumFractionDigits: 0,
    })}.`;
  }
  if (row.status === 'watch') {
    return `This category is projected to use about ${row.predictedUsagePct.toFixed(0)}% of the monthly limit.`;
  }
  return `Projected month-end spend is ${formatCurrency(row.predictedSpent, {
    maximumFractionDigits: 0,
  })}.`;
}

export function buildBudgetBrowserNotificationBody(rows: BudgetInsightRow[]) {
  if (!rows.length) return '';
  const [top] = rows;
  if (rows.length === 1) {
    return `${top.category} is ${getBudgetInsightLabel(top.status).toLowerCase()}.`;
  }
  return `${top.category} needs attention, plus ${rows.length - 1} more budget categories.`;
}
