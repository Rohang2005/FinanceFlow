import { Download, TrendingUp, TrendingDown, Calendar, BarChart3, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { api, downloadFile } from '@/app/api/client';
import { useCurrency } from '@/app/currency-context';
import { formatLocalDate } from '@/app/lib/date';

type AnalyticsSummary = { income: number; expenses: number; net: number; from: string | null; to: string | null };
type AnalyticsMonthlyRow = { month: string; income: number; expenses: number };
type AnalyticsCategoryRow = { category: string; expenses: number };
type Transaction = { id: string; type: 'income' | 'expense'; amount: number; date: string; category: string };

function iso(d: Date) {
  return formatLocalDate(d);
}

function monthLabel(yyyyMm: string) {
  const [y, m] = yyyyMm.split('-').map(Number);
  const d = new Date(y, (m ?? 1) - 1, 1);
  return d.toLocaleString(undefined, { month: 'short', year: '2-digit' });
}

const chartTooltipStyle = {
  backgroundColor: 'var(--tooltip-bg)',
  border: '1px solid var(--tooltip-border)',
  borderRadius: '12px',
  color: 'var(--tooltip-text)',
};

const PIE_COLORS = ['#3b82f6', '#10b981', '#6366f1', '#f59e0b', '#f43f5e', '#a855f7', '#06b6d4', '#64748b'];

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-[300px] text-muted-foreground">
      <BarChart3 className="w-12 h-12 mb-3 opacity-30" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

export function Analytics() {
  const { formatCurrency } = useCurrency();
  const [period, setPeriod] = useState<'6m' | '3m' | 'ytd' | '1y' | 'all'>('6m');
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [monthly, setMonthly] = useState<AnalyticsMonthlyRow[]>([]);
  const [categories, setCategories] = useState<AnalyticsCategoryRow[]>([]);
  const [tx, setTx] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'transactions' | 'budgets' | 'goals' | null>(null);

  const { from, to } = useMemo(() => {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    let start: Date;
    if (period === '3m') start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    else if (period === 'ytd') start = new Date(now.getFullYear(), 0, 1);
    else if (period === '1y') start = new Date(now.getFullYear() - 1, now.getMonth(), 1);
    else if (period === 'all') start = new Date(2000, 0, 1);
    else start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    return { from: iso(start), to: iso(end) };
  }, [period]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const [s, m, c, t] = await Promise.all([
          api<AnalyticsSummary>(`/analytics/summary?from=${from}&to=${to}`),
          api<AnalyticsMonthlyRow[]>(`/analytics/monthly?from=${from}&to=${to}`),
          api<AnalyticsCategoryRow[]>(`/analytics/categories?from=${from}&to=${to}`),
          api<Transaction[]>(`/transactions`),
        ]);
        if (cancelled) return;
        setSummary(s);
        setMonthly(m);
        setCategories(c);
        setTx(t);
      } catch (e: any) {
        if (cancelled) return;
        setError(e?.message ?? 'Failed to load analytics.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  const monthlyComparison = useMemo(
    () =>
      monthly.map((r) => ({
        month: monthLabel(r.month),
        income: r.income,
        expenses: r.expenses,
        savings: Math.max(r.income - r.expenses, 0),
      })),
    [monthly],
  );

  const categoryTrends = useMemo(
    () => categories.map((c) => ({ category: c.category, amount: c.expenses })),
    [categories],
  );

  const weeklySpending = useMemo(() => {
    const now = new Date();
    const monthStart = iso(new Date(now.getFullYear(), now.getMonth(), 1));
    const monthEnd = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    const weeks = [0, 0, 0, 0, 0];
    for (const t of tx) {
      if (t.type !== 'expense') continue;
      if (t.date < monthStart || t.date > monthEnd) continue;
      const day = Number(t.date.slice(8, 10));
      const idx = Math.min(Math.floor((day - 1) / 7), 4);
      weeks[idx] += t.amount;
    }
    return weeks.map((spending, i) => ({ week: `Week ${i + 1}`, spending: Math.round(spending) }));
  }, [tx]);

  const hasAnyData = summary && (summary.income > 0 || summary.expenses > 0);

  const totalIncome = summary?.income ?? 0;
  const totalExpenses = summary?.expenses ?? 0;
  const totalSavings = Math.max(totalIncome - totalExpenses, 0);
  const savingsRate = totalIncome > 0 ? Math.round((1 - totalExpenses / totalIncome) * 100) : 0;

  const topCategory = categories.length ? categories[0] : null;

  const handleExport = async (dataset: 'transactions' | 'budgets' | 'goals') => {
    try {
      setExporting(dataset);
      setError(null);
      if (dataset === 'transactions') {
        await downloadFile(
          `/exports/transactions.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
          `transactions-${from}-to-${to}.csv`,
        );
        return;
      }
      await downloadFile(`/exports/${dataset}.csv`, `${dataset}.csv`);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to export data.');
    } finally {
      setExporting(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-full bg-background p-4 lg:p-8 flex flex-col items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#3b82f6] animate-spin mb-4" />
        <p className="text-muted-foreground">Loading analytics...</p>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-background p-4 lg:p-8 animate-fade-in-up">
      {/* Header */}
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl mb-2 text-foreground">Analytics & Reports</h1>
            <p className="text-muted-foreground">Detailed insights into your financial patterns.</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => void handleExport('transactions')}
              disabled={!!exporting}
              className="bg-gradient-to-r from-[#3b82f6] to-[#6366f1] text-white px-4 py-2 rounded-xl hover:scale-[1.02] disabled:opacity-60 disabled:hover:scale-100 transition-transform flex items-center gap-2 shadow-lg shadow-black/20"
            >
              <Download className="w-5 h-5" />
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-6 bg-card border border-destructive/30 rounded-2xl shadow-lg shadow-black/10 p-4 text-sm text-[#f43f5e]">
          {error}
        </div>
      )}

      {/* Time Period Selector */}
      <div className="flex items-center gap-3 mb-8 flex-wrap">
        <Calendar className="w-5 h-5 text-muted-foreground" />
        {(['3m', '6m', 'ytd', '1y', 'all'] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
              period === p
                ? 'bg-gradient-to-r from-[#3b82f6] to-[#6366f1] text-white shadow-lg shadow-blue-500/20'
                : 'bg-card border border-border text-muted-foreground hover:text-foreground hover:border-white/20'
            }`}
          >
            {p === '3m' ? '3 Months' : p === '6m' ? '6 Months' : p === 'ytd' ? 'This Year' : p === '1y' ? '1 Year' : 'All Time'}
          </button>
        ))}
        <span className="text-sm text-muted-foreground ml-2">{from} → {to}</span>
      </div>

      {!hasAnyData ? (
        <div className="flex flex-col items-center justify-center py-20">
          <BarChart3 className="w-16 h-16 text-muted-foreground/60 mb-4" />
          <h2 className="text-xl text-foreground mb-2">No data for this period</h2>
          <p className="text-muted-foreground text-center max-w-md">
            Add some transactions first, then come back here to see charts, trends, and insights about your spending.
          </p>
        </div>
      ) : (
        <>
          {/* Key Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div
              className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-5 card-hover detail-hover animate-fade-in-up stagger-1"
              data-detail={`Income across the selected period: ${from} to ${to}.`}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 bg-[#10b981]/10 rounded-lg flex items-center justify-center">
                  <TrendingUp className="w-4 h-4 text-[#10b981]" />
                </div>
                <span className="text-xs text-muted-foreground">Total Income</span>
              </div>
              <p className="text-2xl font-semibold text-foreground">
                {formatCurrency(totalIncome, { maximumFractionDigits: 0 })}
              </p>
            </div>

            <div
              className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-5 card-hover detail-hover animate-fade-in-up stagger-2"
              data-detail={`Expenses across the selected period: ${from} to ${to}.`}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 bg-[#f43f5e]/10 rounded-lg flex items-center justify-center">
                  <TrendingDown className="w-4 h-4 text-[#f43f5e]" />
                </div>
                <span className="text-xs text-muted-foreground">Total Expenses</span>
              </div>
              <p className="text-2xl font-semibold text-foreground">
                {formatCurrency(totalExpenses, { maximumFractionDigits: 0 })}
              </p>
            </div>

            <div
              className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-5 card-hover detail-hover animate-fade-in-up stagger-3"
              data-detail="Net savings are income minus expenses for the selected period. Negative values are shown as 0 here."
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 bg-[#3b82f6]/10 rounded-lg flex items-center justify-center">
                  <TrendingUp className="w-4 h-4 text-[#3b82f6]" />
                </div>
                <span className="text-xs text-muted-foreground">Net Savings</span>
              </div>
              <p className="text-2xl font-semibold text-[#10b981]">
                {formatCurrency(totalSavings, { maximumFractionDigits: 0 })}
              </p>
            </div>

            <div
              className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-5 card-hover detail-hover animate-fade-in-up stagger-4"
              data-detail={totalIncome > 0 ? `You saved ${savingsRate}% of income in this period.` : 'Add income to calculate a savings rate.'}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 bg-[#6366f1]/10 rounded-lg flex items-center justify-center">
                  <BarChart3 className="w-4 h-4 text-[#6366f1]" />
                </div>
                <span className="text-xs text-muted-foreground">Savings Rate</span>
              </div>
              <p className={`text-2xl font-semibold ${savingsRate >= 20 ? 'text-[#10b981]' : savingsRate >= 0 ? 'text-[#f59e0b]' : 'text-[#f43f5e]'}`}>
                {savingsRate}%
              </p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8 animate-fade-in-up stagger-5">
            {/* Income vs Expenses Trend */}
            <div
              className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 card-hover detail-hover"
              data-detail="Monthly side-by-side income and expense totals. Hover bars for exact values."
            >
              <h3 className="text-lg mb-6 text-foreground">Income vs Expenses Trend</h3>
              {monthlyComparison.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={monthlyComparison} barCategoryGap="20%">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="month" stroke="var(--muted-foreground)" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
                    <YAxis
                      stroke="var(--muted-foreground)"
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      tickFormatter={(v) => formatCurrency(Number(v), { maximumFractionDigits: 0 })}
                    />
                    <Tooltip
                      formatter={(value: number, name: string) => [formatCurrency(value, { maximumFractionDigits: 0 }), name]}
                      contentStyle={chartTooltipStyle}
                    />
                    <Legend wrapperStyle={{ color: 'var(--muted-foreground)' }} />
                    <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} name="Income" />
                    <Bar dataKey="expenses" fill="#f43f5e" radius={[6, 6, 0, 0]} name="Expenses" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart message="No monthly data yet. Add transactions across multiple months." />
              )}
            </div>

            {/* Category Spending - Pie Chart */}
            <div
              className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 card-hover detail-hover"
              data-detail="Expense distribution by category for the selected period. The legend lists the largest categories."
            >
              <h3 className="text-lg mb-6 text-foreground">Spending by Category</h3>
              {categoryTrends.length > 0 ? (
                <div className="flex items-center gap-4">
                  <ResponsiveContainer width="60%" height={300}>
                    <PieChart>
                      <Pie
                        data={categoryTrends}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={110}
                        paddingAngle={3}
                        dataKey="amount"
                        nameKey="category"
                      >
                        {categoryTrends.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) => formatCurrency(value, { maximumFractionDigits: 0 })}
                        contentStyle={chartTooltipStyle}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="flex-1 space-y-2">
                    {categoryTrends.slice(0, 6).map((c, i) => (
                      <div key={c.category} className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                        <span className="text-xs text-muted-foreground truncate flex-1">{c.category}</span>
                        <span className="text-xs text-foreground/80 font-medium">{formatCurrency(c.amount, { maximumFractionDigits: 0 })}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <EmptyChart message="No expense categories yet. Add some expenses to see the breakdown." />
              )}
            </div>

            {/* Savings Trend */}
            <div
              className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 card-hover detail-hover"
              data-detail="Savings trend shows monthly income minus monthly expenses."
            >
              <h3 className="text-lg mb-6 text-foreground">Savings Trend</h3>
              {monthlyComparison.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={monthlyComparison}>
                    <defs>
                      <linearGradient id="savingsGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="month" stroke="var(--muted-foreground)" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
                    <YAxis
                      stroke="var(--muted-foreground)"
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      tickFormatter={(v) => formatCurrency(Number(v), { maximumFractionDigits: 0 })}
                    />
                    <Tooltip
                      formatter={(value: number) => [formatCurrency(value, { maximumFractionDigits: 0 }), 'Savings']}
                      contentStyle={chartTooltipStyle}
                    />
                    <Area
                      type="monotone"
                      dataKey="savings"
                      stroke="#10b981"
                      strokeWidth={2}
                      fill="url(#savingsGrad)"
                      dot={{ r: 5, fill: '#10b981', stroke: '#1e293b', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart message="No savings data yet." />
              )}
            </div>

            {/* Weekly Spending */}
            <div
              className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 card-hover detail-hover"
              data-detail="Current-month expenses grouped into weekly buckets."
            >
              <h3 className="text-lg mb-6 text-foreground">Weekly Spending (This Month)</h3>
              {weeklySpending.some((w) => w.spending > 0) ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={weeklySpending}>
                    <defs>
                      <linearGradient id="weeklyGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0.3} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="week" stroke="var(--muted-foreground)" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
                    <YAxis
                      stroke="var(--muted-foreground)"
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      tickFormatter={(v) => formatCurrency(Number(v), { maximumFractionDigits: 0 })}
                    />
                    <Tooltip
                      formatter={(value: number) => [formatCurrency(value, { maximumFractionDigits: 0 }), 'Spending']}
                      contentStyle={chartTooltipStyle}
                    />
                    <Bar dataKey="spending" fill="url(#weeklyGrad)" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart message="No spending yet this month." />
              )}
            </div>
          </div>

          {/* Insights Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div
              className="bg-gradient-to-br from-[#3b82f6] to-[#6366f1] rounded-2xl shadow-lg shadow-black/10 p-6 text-white card-hover detail-hover"
              data-detail="The month with the highest savings among the currently loaded monthly rows."
            >
              <div className="w-12 h-12 bg-white/20 rounded-lg flex items-center justify-center mb-4 backdrop-blur-sm">
                <TrendingUp className="w-6 h-6" />
              </div>
              <h3 className="text-lg mb-2">Best Saving Month</h3>
              <p className="text-3xl mb-2">
                {monthlyComparison.length
                  ? monthlyComparison.reduce((best, cur) => (cur.savings > best.savings ? cur : best)).month
                  : '—'}
              </p>
              <p className="text-white/80">
                {monthlyComparison.length
                  ? `Saved ${formatCurrency(
                      Math.round(
                        monthlyComparison.reduce((best, cur) => (cur.savings > best.savings ? cur : best)).savings,
                      ),
                      { maximumFractionDigits: 0 },
                    )}`
                  : 'No data yet'}
              </p>
            </div>

            <div
              className="bg-gradient-to-br from-[#10b981] to-[#059669] rounded-2xl shadow-lg shadow-black/10 p-6 text-white card-hover detail-hover"
              data-detail="Savings rate is the percentage of income left after expenses."
            >
              <div className="w-12 h-12 bg-white/20 rounded-lg flex items-center justify-center mb-4 backdrop-blur-sm">
                <TrendingUp className="w-6 h-6" />
              </div>
              <h3 className="text-lg mb-2">Savings Rate</h3>
              <p className="text-3xl mb-2">
                {totalIncome > 0 ? `${savingsRate}%` : '—'}
              </p>
              <p className="text-white/80">
                {totalIncome > 0
                  ? savingsRate >= 20
                    ? 'Great! You\'re saving well.'
                    : savingsRate >= 10
                      ? 'Good, but try to save more.'
                      : 'Consider cutting some expenses.'
                  : 'Add income to track savings rate'}
              </p>
            </div>

            <div
              className="bg-gradient-to-br from-[#6366f1] to-[#4338ca] rounded-2xl shadow-lg shadow-black/10 p-6 text-white card-hover detail-hover"
              data-detail="The expense category with the highest total spend in the selected period."
            >
              <div className="w-12 h-12 bg-white/20 rounded-lg flex items-center justify-center mb-4 backdrop-blur-sm">
                <TrendingDown className="w-6 h-6" />
              </div>
              <h3 className="text-lg mb-2">Top Expense Category</h3>
              <p className="text-3xl mb-2">{topCategory?.category ?? '—'}</p>
              <p className="text-white/80">
                {topCategory
                  ? `${formatCurrency(topCategory.expenses, { maximumFractionDigits: 0 })} spent in this category`
                  : 'No expenses recorded yet'}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
