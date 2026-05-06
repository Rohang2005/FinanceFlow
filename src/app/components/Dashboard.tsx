import { 
  TrendingUp, 
  TrendingDown, 
  Wallet, 
  PiggyBank,
  ArrowUpRight,
  ArrowDownRight,
  Building2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { api } from '@/app/api/client';
import { useCurrency } from '@/app/currency-context';
import { formatLocalDate } from '@/app/lib/date';

type AnalyticsSummary = { income: number; expenses: number; net: number; from: string | null; to: string | null };
type AnalyticsMonthlyRow = { month: string; income: number; expenses: number };
type AnalyticsCategoryRow = { category: string; expenses: number };
type Transaction = {
  id: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  date: string;
  description: string | null;
};

type LinkedAccountSummary = {
  id: string;
  bankName: string;
  accountNumberMasked: string;
  balance: number | null;
  status: string;
  lastSyncedAt: string | null;
};

const PIE_PALETTE = [
  '#3b82f6', '#10b981', '#6366f1', '#f59e0b', '#f43f5e',
  '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#14b8a6',
  '#f97316', '#8b5cf6',
];

function getCategoryColor(category: string, index: number): string {
  const known: Record<string, string> = {
    Housing: '#3b82f6', 'Food & Dining': '#10b981', Food: '#10b981',
    Transportation: '#6366f1', Transport: '#6366f1', Entertainment: '#f59e0b',
    Shopping: '#a855f7', Healthcare: '#06b6d4', Utilities: '#64748b',
    Salary: '#10b981', Freelance: '#3b82f6', Investment: '#6366f1',
    Other: '#94a3b8', Others: '#94a3b8',
  };
  return known[category] ?? PIE_PALETTE[index % PIE_PALETTE.length];
}

const CHART_TOOLTIP_STYLE = {
  backgroundColor: 'var(--tooltip-bg)',
  border: '1px solid var(--tooltip-border)',
  borderRadius: '12px',
  color: 'var(--tooltip-text)',
};

function monthLabel(yyyyMm: string) {
  const [y, m] = yyyyMm.split('-').map(Number);
  const d = new Date(y, (m ?? 1) - 1, 1);
  return d.toLocaleString(undefined, { month: 'short' });
}

export function Dashboard() {
  const { formatCurrency } = useCurrency();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [monthly, setMonthly] = useState<AnalyticsMonthlyRow[]>([]);
  const [categories, setCategories] = useState<AnalyticsCategoryRow[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [linkedAccounts, setLinkedAccounts] = useState<LinkedAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [from, to] = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return [formatLocalDate(start), formatLocalDate(end)];
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const [s, m, c, tx, accts] = await Promise.all([
          api<AnalyticsSummary>(`/analytics/summary?from=${from}&to=${to}`),
          api<AnalyticsMonthlyRow[]>(`/analytics/monthly`),
          api<AnalyticsCategoryRow[]>(`/analytics/categories?from=${from}&to=${to}`),
          api<Transaction[]>(`/transactions`),
          api<LinkedAccountSummary[]>(`/accounts`).catch(() => [] as LinkedAccountSummary[]),
        ]);
        if (cancelled) return;
        setSummary(s);
        setMonthly(m);
        setCategories(c);
        setRecent(tx.slice(0, 8));
        setLinkedAccounts(accts.filter((a) => a.status === 'active'));
      } catch (e: any) {
        if (cancelled) return;
        setError(e?.message ?? 'Failed to load dashboard data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  const monthlyData = useMemo(
    () =>
      monthly.map((r) => ({
        month: monthLabel(r.month),
        income: r.income,
        expenses: r.expenses,
      })),
    [monthly],
  );

  const categoryData = useMemo(
    () =>
      categories.slice(0, 8).map((r, i) => ({
        name: r.category,
        value: r.expenses,
        color: getCategoryColor(r.category, i),
      })),
    [categories],
  );

  const savings = useMemo(() => {
    if (!summary) return 0;
    return Math.max(summary.income - summary.expenses, 0);
  }, [summary]);

  return (
    <div className="p-4 lg:p-8 animate-fade-in-up">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl mb-1 text-foreground">Dashboard</h1>
        <p className="text-muted-foreground">Welcome back! Here&apos;s your financial overview.</p>
      </div>

      {error && (
        <div className="mb-6 bg-card border border-[#f43f5e]/30 rounded-2xl p-4 text-sm text-[#f43f5e]">
          {error}
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        {/* Total Income */}
        <div
          className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10 hover:border-[#10b981]/30 transition-colors animate-fade-in-up stagger-1 card-hover detail-hover"
          data-detail={
            loading
              ? 'Loading income for this month.'
              : `Income recorded between ${from} and ${to}. This includes salary, freelance, investment, gift, and other income transactions.`
          }
        >
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-[#10b981]/10 rounded-xl flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-[#10b981]" />
            </div>
            <div className="flex items-center gap-1 text-[#10b981] text-sm font-medium">
              <ArrowUpRight className="w-4 h-4" />
              <span>+12.5%</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground mb-1">Total Income</p>
          <h3 className="text-2xl font-semibold text-foreground">
            {loading ? '—' : formatCurrency(summary?.income ?? 0, { maximumFractionDigits: 0 })}
          </h3>
          <p className="text-xs text-muted-foreground mt-2">This month</p>
        </div>

        {/* Total Expenses */}
        <div
          className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10 hover:border-[#f43f5e]/30 transition-colors animate-fade-in-up stagger-2 card-hover detail-hover"
          data-detail={
            loading
              ? 'Loading expenses for this month.'
              : `Expenses recorded between ${from} and ${to}. These are all expense transactions grouped into the monthly total.`
          }
        >
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-[#f43f5e]/10 rounded-xl flex items-center justify-center">
              <TrendingDown className="w-6 h-6 text-[#f43f5e]" />
            </div>
            <div className="flex items-center gap-1 text-[#f43f5e] text-sm font-medium">
              <ArrowDownRight className="w-4 h-4" />
              <span>-3.2%</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground mb-1">Total Expenses</p>
          <h3 className="text-2xl font-semibold text-foreground">
            {loading ? '—' : formatCurrency(summary?.expenses ?? 0, { maximumFractionDigits: 0 })}
          </h3>
          <p className="text-xs text-muted-foreground mt-2">This month</p>
        </div>

        {/* Savings */}
        <div
          className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10 hover:border-[#3b82f6]/30 transition-colors animate-fade-in-up stagger-3 card-hover detail-hover"
          data-detail={
            loading
              ? 'Loading savings for this month.'
              : `Savings are calculated as income minus expenses for ${from} to ${to}. Negative savings are shown as 0 here.`
          }
        >
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-[#3b82f6]/10 rounded-xl flex items-center justify-center">
              <Wallet className="w-6 h-6 text-[#3b82f6]" />
            </div>
            <div className="flex items-center gap-1 text-[#10b981] text-sm font-medium">
              <ArrowUpRight className="w-4 h-4" />
              <span>+8.1%</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground mb-1">Total Savings</p>
          <h3 className="text-2xl font-semibold text-foreground">{loading ? '—' : formatCurrency(savings, { maximumFractionDigits: 0 })}</h3>
          <p className="text-xs text-muted-foreground mt-2">Accumulated</p>
        </div>

        {/* Budget Used */}
        <div
          className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10 hover:border-[#6366f1]/30 transition-colors animate-fade-in-up stagger-4 card-hover detail-hover"
          data-detail={
            loading
              ? 'Loading budget usage.'
              : summary && summary.income > 0
                ? `${Math.round((summary.expenses / summary.income) * 100)}% of this month's income has been spent so far.`
                : 'Add income this month to calculate budget usage against income.'
          }
        >
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-[#6366f1]/10 rounded-xl flex items-center justify-center">
              <PiggyBank className="w-6 h-6 text-[#6366f1]" />
            </div>
            <div className="text-sm text-muted-foreground font-medium">
              {summary && summary.income > 0
                ? `${Math.round((summary.expenses / summary.income) * 100)}%`
                : '0%'}
            </div>
          </div>
          <p className="text-sm text-muted-foreground mb-1">Budget Used</p>
          <h3 className="text-2xl font-semibold text-foreground">{loading ? '—' : formatCurrency(summary?.expenses ?? 0, { maximumFractionDigits: 0 })}</h3>
          <div className="mt-3">
            <div className="w-full bg-muted/50 rounded-full h-2">
              <div
                className="bg-gradient-to-r from-[#3b82f6] to-[#6366f1] h-2 rounded-full transition-all"
                style={{ width: summary && summary.income > 0 ? `${Math.min((summary.expenses / summary.income) * 100, 100)}%` : '0%' }}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {loading ? 'Loading...' : 'Expenses as % of income this month'}
            </p>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Income vs Expenses Chart */}
        <div
          className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10 animate-fade-in-up stagger-5 card-hover detail-hover"
          data-detail="Monthly income and expense totals from your transaction history. Hover the chart points for exact amounts."
        >
          <h3 className="text-lg mb-6 text-foreground font-medium">Income vs Expenses</h3>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={monthlyData}>
              <defs>
                <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="month" stroke="#64748b" tick={{ fontSize: 12 }} />
              <YAxis stroke="#64748b" tick={{ fontSize: 12 }} />
              <Tooltip
                formatter={(value: number) => formatCurrency(value, { maximumFractionDigits: 0 })}
                contentStyle={CHART_TOOLTIP_STYLE}
                labelStyle={{ color: '#94a3b8' }}
              />
              <Legend />
              <Area 
                type="monotone" 
                dataKey="income" 
                stroke="#10b981" 
                fill="url(#incomeGradient)"
                strokeWidth={2}
                name="Income"
              />
              <Area 
                type="monotone" 
                dataKey="expenses" 
                stroke="#f43f5e" 
                fill="url(#expenseGradient)"
                strokeWidth={2}
                name="Expenses"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Expense Categories Chart */}
        <div
          className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10 animate-fade-in-up stagger-6 card-hover detail-hover"
          data-detail="Expense categories for the current month, ranked by amount spent. Hover the slices for exact totals."
        >
          <h3 className="text-lg mb-6 text-foreground font-medium">Expense Categories</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={categoryData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                outerRadius={100}
                fill="#8884d8"
                dataKey="value"
                stroke="var(--background)"
                strokeWidth={2}
              >
                {categoryData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number) => formatCurrency(value, { maximumFractionDigits: 0 })}
                contentStyle={CHART_TOOLTIP_STYLE}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Linked Bank Accounts */}
      {linkedAccounts.length > 0 && (
        <div className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10 mb-8 animate-fade-in-up">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-lg text-foreground font-medium">Linked Bank Accounts</h3>
            <a
              href="/accounts"
              className="text-sm text-[#3b82f6] hover:text-[#6366f1] transition-colors"
            >
              View all
            </a>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {linkedAccounts.slice(0, 3).map((acct) => (
              <div
                key={acct.id}
                className="flex items-center gap-3 p-4 bg-inner-card rounded-xl border border-border hover:bg-background transition-colors card-hover detail-hover"
                data-detail={`Status: ${acct.status}. Last synced: ${acct.lastSyncedAt ? new Date(acct.lastSyncedAt).toLocaleString() : 'Never synced'}.`}
              >
                <div className="w-10 h-10 bg-[#3b82f6]/10 rounded-xl flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5 text-[#3b82f6]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">{acct.bankName}</p>
                  <p className="text-xs text-muted-foreground">{acct.accountNumberMasked}</p>
                </div>
                {acct.balance != null && (
                  <p className="text-sm font-semibold text-foreground shrink-0">
                    {formatCurrency(acct.balance, { maximumFractionDigits: 0 })}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Transactions */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10">
        <h3 className="text-lg mb-6 text-foreground font-medium">Recent Transactions</h3>
        <div className="space-y-3">
          {recent.map((transaction) => (
            <div 
              key={transaction.id} 
              className="flex items-center justify-between p-4 bg-inner-card rounded-xl hover:bg-background transition-colors border border-border card-hover detail-hover"
              data-detail={`${transaction.type === 'income' ? 'Income' : 'Expense'} transaction in ${transaction.category} on ${transaction.date}. ${transaction.description ?? 'No description added.'}`}
            >
              <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  transaction.type === 'income' 
                    ? 'bg-[#10b981]/10' 
                    : 'bg-[#f43f5e]/10'
                }`}>
                  {transaction.type === 'income' ? (
                    <TrendingUp className="w-5 h-5 text-[#10b981]" />
                  ) : (
                    <TrendingDown className="w-5 h-5 text-[#f43f5e]" />
                  )}
                </div>
                <div>
                  <p className="font-medium text-foreground">{transaction.description}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-muted-foreground">{transaction.category}</span>
                    <span className="text-xs text-muted-foreground/60">&bull;</span>
                    <span className="text-xs text-muted-foreground">{transaction.date}</span>
                  </div>
                </div>
              </div>
              <div className={`font-semibold ${
                transaction.type === 'income' ? 'text-[#10b981]' : 'text-[#f43f5e]'
              }`}>
                {transaction.type === 'income' ? '+' : '-'}
                {formatCurrency(transaction.amount, { maximumFractionDigits: 2 })}
              </div>
            </div>
          ))}
          {!loading && recent.length === 0 && (
            <p className="text-sm text-muted-foreground">No transactions yet. Add one to see it here.</p>
          )}
        </div>
      </div>
    </div>
  );
}
