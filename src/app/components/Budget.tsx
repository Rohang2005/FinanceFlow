import { Plus, Target, Trash2, TrendingUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/app/api/client';
import {
  getBudgetInsightLabel,
  getBudgetInsightTone,
  sortBudgetInsights,
  type BudgetInsightRow,
} from '@/app/budget-forecast';
import { getCurrencySymbol } from '@/app/currency';
import { useCurrency } from '@/app/currency-context';

type GoalRow = {
  id: string;
  name: string;
  target: number;
  current: number;
  deadline: string | null;
  color: string | null;
};

export function Budget() {
  const { formatCurrency, currency } = useCurrency();
  const currencySym = getCurrencySymbol(currency);
  const [budgets, setBudgets] = useState<BudgetInsightRow[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    const [budgetRows, goalRows] = await Promise.all([
      api<BudgetInsightRow[]>('/budgets/insights'),
      api<GoalRow[]>('/goals'),
    ]);
    setBudgets(sortBudgetInsights(budgetRows));
    setGoals(goalRows);
  };

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError(null);
        const [budgetRows, goalRows] = await Promise.all([
          api<BudgetInsightRow[]>('/budgets/insights'),
          api<GoalRow[]>('/goals'),
        ]);
        if (cancelled) return;
        setBudgets(sortBudgetInsights(budgetRows));
        setGoals(goalRows);
      } catch (e: any) {
        if (cancelled) return;
        setError(e?.message ?? 'Failed to load budgets and goals.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const getPercentage = (current: number, target: number) => {
    if (target <= 0) return 0;
    return Math.min((current / target) * 100, 100);
  };

  const addBudget = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const category = String(fd.get('category') ?? '').trim();
    const monthlyLimit = Number(fd.get('monthlyLimit'));
    const color = String(fd.get('color') ?? '').trim();
    if (!category || !Number.isFinite(monthlyLimit) || monthlyLimit < 0) {
      setError('Please enter a valid budget.');
      return;
    }
    try {
      setSaving(true);
      await api<{ id: string }>('/budgets', {
        method: 'POST',
        json: { category, monthlyLimit, color: color || null },
      });
      await loadData();
      setShowBudgetForm(false);
      e.currentTarget.reset();
    } catch (e2: any) {
      setError(e2?.message ?? 'Failed to add budget.');
    } finally {
      setSaving(false);
    }
  };

  const deleteBudget = async (id: string) => {
    try {
      await api<void>(`/budgets/${id}`, { method: 'DELETE' });
      setBudgets((current) => current.filter((row) => row.id !== id));
    } catch (e: any) {
      setError(e?.message ?? 'Failed to delete budget.');
    }
  };

  const addGoal = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get('name') ?? '').trim();
    const target = Number(fd.get('target'));
    const current = Number(fd.get('current') || 0);
    const deadline = String(fd.get('deadline') ?? '').trim();
    const color = String(fd.get('color') ?? '').trim();
    if (!name || !Number.isFinite(target) || target < 0 || !Number.isFinite(current) || current < 0) {
      setError('Please enter a valid goal.');
      return;
    }
    try {
      setSaving(true);
      await api<{ id: string }>('/goals', {
        method: 'POST',
        json: { name, target, current, deadline: deadline || null, color: color || null },
      });
      const next = await api<GoalRow[]>('/goals');
      setGoals(next);
      setShowGoalForm(false);
      e.currentTarget.reset();
    } catch (e2: any) {
      setError(e2?.message ?? 'Failed to add goal.');
    } finally {
      setSaving(false);
    }
  };

  const deleteGoal = async (id: string) => {
    try {
      await api<void>(`/goals/${id}`, { method: 'DELETE' });
      setGoals((current) => current.filter((row) => row.id !== id));
    } catch (e: any) {
      setError(e?.message ?? 'Failed to delete goal.');
    }
  };

  return (
    <div className="min-h-full bg-background p-4 lg:p-8 animate-fade-in-up">
      <div className="mb-8">
        <h1 className="mb-2 text-3xl text-foreground">Budget & Savings Goals</h1>
        <p className="text-muted-foreground">Manage limits, track savings, and jump into forecasts when you want a forward-looking view.</p>
      </div>

      <div className="mb-8 rounded-2xl border border-border bg-gradient-to-r from-[#3b82f6] to-[#6366f1] p-6 text-white shadow-lg shadow-black/10">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="mb-1 text-sm text-white/80">Proactive budget tracking</p>
            <h2 className="mb-2 text-2xl">Forecast your month before overspending happens</h2>
            <p className="max-w-2xl text-white/80">
              The predictive model now lives on its own page, so this screen stays focused on planning and management.
            </p>
          </div>
          <Link
            to="/forecast-alerts"
            className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-medium text-[#3b82f6] shadow-lg shadow-blue-500/20 transition-transform hover:-translate-y-0.5 hover:scale-[1.02]"
          >
            Open Forecast Alerts
          </Link>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-2xl border border-border bg-card p-4 text-sm text-[#f43f5e] shadow-lg shadow-black/10">
          {error}
        </div>
      )}

      <div className="mb-8">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl text-foreground">Monthly Budgets</h2>
          <button
            onClick={() => setShowBudgetForm((open) => !open)}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#3b82f6] to-[#6366f1] px-4 py-2 text-sm font-medium text-white shadow-lg shadow-blue-500/20 transition-transform hover:scale-[1.02]"
          >
            <Plus className="h-5 w-5" />
            {showBudgetForm ? 'Close' : 'Add Budget'}
          </button>
        </div>

        {showBudgetForm && (
          <form onSubmit={addBudget} className="mb-6 grid grid-cols-1 gap-4 rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10 md:grid-cols-4">
            <div className="md:col-span-2">
              <label className="mb-2 block text-sm text-foreground/80">Category</label>
              <input
                name="category"
                placeholder="e.g. Housing"
                className="w-full rounded-xl border border-border bg-input-background px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm text-foreground/80">Monthly Limit ({currencySym})</label>
              <input
                name="monthlyLimit"
                type="number"
                step="0.01"
                placeholder="0"
                className="w-full rounded-xl border border-border bg-input-background px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm text-foreground/80">Color</label>
              <input
                name="color"
                placeholder="#3b82f6"
                className="w-full rounded-xl border border-border bg-input-background px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40"
              />
            </div>
            <div className="flex justify-end gap-3 md:col-span-4">
              <button
                type="button"
                onClick={() => setShowBudgetForm(false)}
                className="rounded-xl border border-border px-5 py-2 text-foreground/80 transition-colors hover:bg-muted/50"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                className="rounded-xl bg-gradient-to-r from-[#3b82f6] to-[#6366f1] px-5 py-2 font-medium text-white shadow-lg shadow-blue-500/20 transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
              >
                {saving ? 'Saving...' : 'Save Budget'}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {budgets.map((budget) => {
            const tone = getBudgetInsightTone(budget.status, budget.color);
            const percentage = getPercentage(budget.spent, budget.monthlyLimit);

            return (
              <div key={budget.id} className="rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10 card-hover">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ backgroundColor: `${tone}20` }}>
                      <div className="h-4 w-4 rounded-full" style={{ backgroundColor: tone }} />
                    </div>
                    <h3 className="font-medium text-foreground">{budget.category}</h3>
                  </div>
                  <button
                    onClick={() => deleteBudget(budget.id)}
                    className="text-muted-foreground transition-colors hover:text-[#f43f5e]"
                    aria-label="Delete budget"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mb-4">
                  <div className="mb-2 flex items-baseline justify-between">
                    <span className="text-2xl text-foreground">
                      {loading ? '—' : formatCurrency(budget.spent, { maximumFractionDigits: 0 })}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      of {formatCurrency(budget.monthlyLimit, { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-muted">
                    <div
                      className="h-2.5 rounded-full transition-all"
                      style={{ width: `${percentage}%`, backgroundColor: tone }}
                    />
                  </div>
                </div>

                <div className="mb-4 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{percentage.toFixed(0)}% used</span>
                  <span className="text-muted-foreground">
                    {formatCurrency(budget.remaining, { maximumFractionDigits: 0 })} remaining
                  </span>
                </div>

                <div className="rounded-xl border border-border bg-inner-card p-4">
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-foreground">Forecast status</p>
                    <span className="rounded-full px-2.5 py-1 text-xs" style={{ backgroundColor: `${tone}18`, color: tone }}>
                      {getBudgetInsightLabel(budget.status)}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Projected month-end spend: {formatCurrency(budget.predictedSpent, { maximumFractionDigits: 0 })}
                  </p>
                </div>
              </div>
            );
          })}

          {!loading && budgets.length === 0 && (
            <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground shadow-lg shadow-black/10">
              No budgets yet. Add one to start tracking.
            </div>
          )}
        </div>
      </div>

      <div>
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl text-foreground">Savings Goals</h2>
          <button
            onClick={() => setShowGoalForm((open) => !open)}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#3b82f6] to-[#6366f1] px-4 py-2 text-sm font-medium text-white shadow-lg shadow-blue-500/20 transition-transform hover:scale-[1.02]"
          >
            <Plus className="h-5 w-5" />
            {showGoalForm ? 'Close' : 'Add Goal'}
          </button>
        </div>

        {showGoalForm && (
          <form onSubmit={addGoal} className="mb-6 grid grid-cols-1 gap-4 rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10 md:grid-cols-5">
            <div className="md:col-span-2">
              <label className="mb-2 block text-sm text-foreground/80">Goal name</label>
              <input
                name="name"
                placeholder="e.g. Emergency Fund"
                className="w-full rounded-xl border border-border bg-input-background px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm text-foreground/80">Target ({currencySym})</label>
              <input
                name="target"
                type="number"
                step="0.01"
                placeholder="0"
                className="w-full rounded-xl border border-border bg-input-background px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm text-foreground/80">Current ({currencySym})</label>
              <input
                name="current"
                type="number"
                step="0.01"
                placeholder="0"
                className="w-full rounded-xl border border-border bg-input-background px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm text-foreground/80">Deadline</label>
              <input
                name="deadline"
                type="date"
                className="w-full rounded-xl border border-border bg-input-background px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40"
              />
            </div>
            <div className="md:col-span-3">
              <label className="mb-2 block text-sm text-foreground/80">Color</label>
              <input
                name="color"
                placeholder="#10b981"
                className="w-full rounded-xl border border-border bg-input-background px-4 py-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40"
              />
            </div>
            <div className="flex items-end justify-end gap-3 md:col-span-2">
              <button
                type="button"
                onClick={() => setShowGoalForm(false)}
                className="rounded-xl border border-border px-5 py-2 text-foreground/80 transition-colors hover:bg-muted/50"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                className="rounded-xl bg-gradient-to-r from-[#3b82f6] to-[#6366f1] px-5 py-2 font-medium text-white shadow-lg shadow-blue-500/20 transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
              >
                {saving ? 'Saving...' : 'Save Goal'}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {goals.map((goal) => {
            const percentage = getPercentage(goal.current, goal.target);
            const remaining = goal.target - goal.current;

            return (
              <div key={goal.id} className="rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10 card-hover">
                <div className="mb-4 flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-12 w-12 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `${goal.color ?? '#3b82f6'}20` }}
                    >
                      <Target className="h-6 w-6" style={{ color: goal.color ?? '#3b82f6' }} />
                    </div>
                    <div>
                      <h3 className="text-lg font-medium text-foreground">{goal.name}</h3>
                      <p className="text-sm text-muted-foreground">
                        Target: {formatCurrency(goal.target, { maximumFractionDigits: 0 })}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Deadline: {goal.deadline ? new Date(`${goal.deadline}T00:00:00`).toLocaleDateString() : '-'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => deleteGoal(goal.id)}
                    className="text-muted-foreground transition-colors hover:text-[#f43f5e]"
                    aria-label="Delete goal"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mb-4">
                  <div className="mb-2 flex items-baseline justify-between">
                    <span className="text-2xl" style={{ color: goal.color ?? '#3b82f6' }}>
                      {formatCurrency(goal.current, { maximumFractionDigits: 0 })}
                    </span>
                    <span className="text-sm text-muted-foreground">{percentage.toFixed(1)}%</span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-muted">
                    <div
                      className="h-3 rounded-full transition-all"
                      style={{ width: `${percentage}%`, backgroundColor: goal.color ?? '#3b82f6' }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-border bg-inner-card p-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <TrendingUp className="h-4 w-4" />
                    <span>Remaining</span>
                  </div>
                  <span className="font-medium text-foreground">{formatCurrency(remaining, { maximumFractionDigits: 0 })}</span>
                </div>
              </div>
            );
          })}

          {!loading && goals.length === 0 && (
            <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground shadow-lg shadow-black/10">
              No goals yet. Add one to start tracking.
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 rounded-2xl border border-border bg-gradient-to-br from-[#3b82f6] to-[#6366f1] p-8 text-white shadow-lg shadow-black/10">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="mb-2 text-xl">Overall Progress</h3>
            <p className="mb-6 text-white/80">Your budgets stay here for planning, and your alerts stay on the forecast page.</p>
            <div className="grid grid-cols-2 gap-8">
              <div>
                <p className="mb-1 text-sm text-white/80">Total Budget</p>
                <p className="text-3xl">
                  {formatCurrency(budgets.reduce((sum, row) => sum + row.monthlyLimit, 0), {
                    maximumFractionDigits: 0,
                  })}
                </p>
              </div>
              <div>
                <p className="mb-1 text-sm text-white/80">Total Savings Goals</p>
                <p className="text-3xl">
                  {formatCurrency(goals.reduce((sum, goal) => sum + goal.target, 0), {
                    maximumFractionDigits: 0,
                  })}
                </p>
              </div>
            </div>
          </div>
          <div className="hidden lg:block">
            <div className="flex h-32 w-32 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
              <Target className="h-16 w-16" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
