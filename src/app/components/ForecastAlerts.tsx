import { AlertCircle, BellRing, CheckCircle2, ChevronRight, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/app/api/client';
import {
  buildBudgetBrowserNotificationBody,
  getAttentionBudgetInsights,
  getBudgetInsightLabel,
  getBudgetInsightSummary,
  getBudgetInsightTone,
  getRemainingDays,
  getSafeDailySpend,
  sortBudgetInsights,
  type BudgetInsightRow,
} from '@/app/budget-forecast';
import { useCurrency } from '@/app/currency-context';
import { usePreferences } from '@/app/preferences-context';

function summaryCount(rows: BudgetInsightRow[], status: BudgetInsightRow['status']) {
  return rows.filter((row) => row.status === status).length;
}

export function ForecastAlerts() {
  const { formatCurrency } = useCurrency();
  const { preferences } = usePreferences();
  const [rows, setRows] = useState<BudgetInsightRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [browserPermission, setBrowserPermission] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setBrowserPermission(Notification.permission);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await api<BudgetInsightRow[]>('/budgets/insights');
        if (cancelled) return;
        setRows(sortBudgetInsights(response));
      } catch (e: any) {
        if (cancelled) return;
        setError(e?.message ?? 'Failed to load forecast alerts.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const attentionRows = useMemo(() => getAttentionBudgetInsights(rows), [rows]);
  const healthyRows = useMemo(() => rows.filter((row) => row.status === 'good'), [rows]);
  const projectedOverage = useMemo(
    () => attentionRows.reduce((sum, row) => sum + row.projectedOverage, 0),
    [attentionRows],
  );

  const enableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const permission = await Notification.requestPermission();
    setBrowserPermission(permission);
    if (permission === 'granted' && attentionRows.length) {
      new Notification('FinanceFlow forecast alerts', {
        body: buildBudgetBrowserNotificationBody(attentionRows.slice(0, 3)),
      });
    }
  };

  return (
    <div className="min-h-full bg-background p-4 lg:p-8 animate-fade-in-up">
      <div className="mb-8 rounded-3xl border border-border bg-gradient-to-br from-[#1e293b] via-[#1e3a5f] to-[#3b82f6]/30 p-8 text-white shadow-lg shadow-black/10">
        <div className="max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-slate-200">
            <BellRing className="h-4 w-4 text-[#3b82f6]" />
            Proactive budget tracking
          </div>
          <h1 className="mb-3 text-3xl text-white lg:text-4xl">Forecast Alerts</h1>
          <p className="max-w-2xl text-slate-400">
            This page blends your current month pace with the last three months of category spending to flag budgets that are likely to run over before the month ends.
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-2xl border border-border bg-card p-4 text-sm text-[#f43f5e] shadow-lg shadow-black/10">
          {error}
        </div>
      )}

      {!preferences.budgetAlerts && (
        <div className="mb-6 rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="font-medium text-amber-200">App-open forecast alerts are turned off.</p>
              <p className="text-sm text-muted-foreground">
                You can still review this page anytime, but the startup popup will stay quiet until Budget Alerts is enabled in your profile.
              </p>
            </div>
            <Link
              to="/profile"
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-slate-950 transition-opacity hover:opacity-90"
            >
              Open Profile
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10">
          <p className="mb-2 text-sm text-muted-foreground">Critical Budgets</p>
          <div className="flex items-end justify-between gap-4">
            <p className="text-3xl text-foreground">{summaryCount(rows, 'over') + summaryCount(rows, 'at_risk')}</p>
            <ShieldAlert className="h-8 w-8 text-[#f43f5e]" />
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10">
          <p className="mb-2 text-sm text-muted-foreground">Watch List</p>
          <div className="flex items-end justify-between gap-4">
            <p className="text-3xl text-foreground">{summaryCount(rows, 'watch')}</p>
            <AlertCircle className="h-8 w-8 text-[#f59e0b]" />
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10">
          <p className="mb-2 text-sm text-muted-foreground">Projected Overage</p>
          <div className="flex items-end justify-between gap-4">
            <p className="text-3xl text-foreground">{formatCurrency(projectedOverage, { maximumFractionDigits: 0 })}</p>
            <BellRing className="h-8 w-8 text-[#3b82f6]" />
          </div>
        </div>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl text-foreground">Needs Attention</h2>
              <p className="text-sm text-muted-foreground">These categories are projected to land close to or above their monthly limits.</p>
            </div>
            <Link
              to="/budget"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-inner-card px-4 py-2 text-sm text-foreground/80 transition-colors hover:bg-muted/50"
            >
              Manage Budgets
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          {loading && <p className="text-sm text-muted-foreground">Loading forecast alerts...</p>}
          {!loading && attentionRows.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border bg-inner-card p-8 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-[#10b981]" />
              <p className="mb-1 text-lg text-foreground">Everything looks stable.</p>
              <p className="text-sm text-muted-foreground">No budgets are forecasted to run over this month right now.</p>
            </div>
          )}

          <div className="space-y-4">
            {attentionRows.map((row) => {
              const tone = getBudgetInsightTone(row.status, row.color);
              const remainingDays = getRemainingDays(row);
              const safeDailySpend = getSafeDailySpend(row);
              const currentUsagePct = row.monthlyLimit > 0 ? Math.min((row.spent / row.monthlyLimit) * 100, 100) : 0;
              const projectedUsagePct = Math.min(row.predictedUsagePct, 100);

              return (
                <div key={row.id} className="rounded-2xl border border-border bg-inner-card p-5">
                  <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <div className="mb-2 inline-flex rounded-full px-3 py-1 text-xs font-medium" style={{ backgroundColor: `${tone}18`, color: tone }}>
                        {getBudgetInsightLabel(row.status)}
                      </div>
                      <h3 className="text-xl text-foreground">{row.category}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">{getBudgetInsightSummary(row, formatCurrency)}</p>
                    </div>
                    <div className="rounded-xl border border-border bg-inner-card px-4 py-3 text-right">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">Projected</p>
                      <p className="text-lg font-medium text-foreground">{formatCurrency(row.predictedSpent, { maximumFractionDigits: 0 })}</p>
                    </div>
                  </div>

                  <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="rounded-xl border border-border bg-inner-card p-4">
                      <p className="text-xs text-muted-foreground">Current spend</p>
                      <p className="mt-1 text-lg font-medium text-foreground">{formatCurrency(row.spent, { maximumFractionDigits: 0 })}</p>
                    </div>
                    <div className="rounded-xl border border-border bg-inner-card p-4">
                      <p className="text-xs text-muted-foreground">Safe daily pace</p>
                      <p className="mt-1 text-lg font-medium text-foreground">
                        {remainingDays > 0
                          ? formatCurrency(safeDailySpend, { maximumFractionDigits: 0 })
                          : 'Month closed'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-inner-card p-4">
                      <p className="text-xs text-muted-foreground">Days remaining</p>
                      <p className="mt-1 text-lg font-medium text-foreground">{remainingDays}</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                        <span>Current usage</span>
                        <span>{currentUsagePct.toFixed(0)}%</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-muted">
                        <div
                          className="h-2.5 rounded-full transition-all"
                          style={{ width: `${currentUsagePct}%`, backgroundColor: tone }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                        <span>Projected month-end usage</span>
                        <span>{row.predictedUsagePct.toFixed(0)}%</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-muted">
                        <div
                          className="h-2.5 rounded-full transition-all"
                          style={{ width: `${projectedUsagePct}%`, backgroundColor: tone, opacity: 0.8 }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10">
            <h2 className="mb-4 text-xl text-foreground">Alert Delivery</h2>
            <div className="space-y-4 text-sm text-muted-foreground">
              <div className="rounded-xl border border-border bg-inner-card p-4">
                <p className="mb-1 font-medium text-foreground">Startup popup</p>
                <p>Enabled through your saved Budget Alerts preference and shown when categories need attention.</p>
              </div>
              <div className="rounded-xl border border-border bg-inner-card p-4">
                <p className="mb-1 font-medium text-foreground">Browser notification</p>
                <p>
                  {browserPermission === 'granted'
                    ? 'Browser notifications are enabled for this device.'
                    : browserPermission === 'denied'
                      ? 'Browser notifications are blocked in this browser, so the app will use the in-app popup instead.'
                      : 'Browser notifications can be enabled to supplement the in-app popup while the app is open.'}
                </p>
                {browserPermission !== 'granted' && browserPermission !== 'denied' && (
                  <button
                    onClick={enableBrowserAlerts}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#3b82f6] to-[#6366f1] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
                  >
                    Enable Browser Alerts
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10">
            <h2 className="mb-4 text-xl text-foreground">How It Works</h2>
            <ol className="space-y-3 text-sm text-muted-foreground">
              <li>1. We total the current month&apos;s spending by budget category.</li>
              <li>2. We compare that pace against your last three full months in the same category.</li>
              <li>3. We weight current pace more heavily as the month progresses, then forecast the month-end total.</li>
            </ol>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-lg shadow-black/10">
            <h2 className="mb-4 text-xl text-foreground">Stable Budgets</h2>
            {!healthyRows.length && <p className="text-sm text-muted-foreground">No stable budgets yet.</p>}
            <div className="space-y-3">
              {healthyRows.slice(0, 4).map((row) => (
                <div key={row.id} className="flex items-center justify-between rounded-xl border border-border bg-inner-card px-4 py-3">
                  <div>
                    <p className="font-medium text-foreground">{row.category}</p>
                    <p className="text-xs text-muted-foreground">
                      Projected {formatCurrency(row.predictedSpent, { maximumFractionDigits: 0 })}
                    </p>
                  </div>
                  <div className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                    {getBudgetInsightLabel(row.status)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
