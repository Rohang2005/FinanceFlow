import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '@/app/api/client';
import {
  buildBudgetBrowserNotificationBody,
  getAttentionBudgetInsights,
  getBudgetInsightLabel,
  getBudgetInsightSummary,
  type BudgetInsightRow,
} from '@/app/budget-forecast';
import { useCurrency } from '@/app/currency-context';
import { usePreferences } from '@/app/preferences-context';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';

export function BudgetAlertsGate() {
  const navigate = useNavigate();
  const location = useLocation();
  const { formatCurrency } = useCurrency();
  const { preferences, ready } = usePreferences();
  const hasCheckedRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState<BudgetInsightRow[]>([]);
  const [browserPermission, setBrowserPermission] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setBrowserPermission(Notification.permission);
    }
  }, []);

  useEffect(() => {
    if (!ready || !preferences.budgetAlerts) return;
    if (location.pathname === '/forecast-alerts') return;
    if (hasCheckedRef.current) return;
    hasCheckedRef.current = true;

    let cancelled = false;

    (async () => {
      try {
        const rows = await api<BudgetInsightRow[]>('/budgets/insights');
        const attention = getAttentionBudgetInsights(rows);
        if (cancelled || !attention.length) return;

        const topAlerts = attention.slice(0, 3);
        setAlerts(topAlerts);
        setOpen(true);

        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          new Notification('FinanceFlow forecast alerts', {
            body: buildBudgetBrowserNotificationBody(topAlerts),
          });
        }
      } catch {
        // Keep startup resilient if alerts cannot be loaded.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [location.pathname, preferences.budgetAlerts, ready]);

  const enableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const permission = await Notification.requestPermission();
    setBrowserPermission(permission);
    if (permission === 'granted' && alerts.length) {
      new Notification('FinanceFlow forecast alerts', {
        body: buildBudgetBrowserNotificationBody(alerts),
      });
    }
  };

  if (!alerts.length) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Budget forecast alert</DialogTitle>
          <DialogDescription>
            {alerts.length === 1
              ? 'One budget category needs attention based on your month-end forecast.'
              : `${alerts.length} budget categories need attention based on your month-end forecast.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {alerts.map((row) => (
            <div key={row.id} className="rounded-xl border border-border bg-muted/20 p-4">
              <div className="mb-1 flex items-center justify-between gap-3">
                <p className="font-medium">{row.category}</p>
                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary">
                  {getBudgetInsightLabel(row.status)}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">{getBudgetInsightSummary(row, formatCurrency)}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-muted/30 p-4 text-sm text-muted-foreground">
          {browserPermission === 'granted'
            ? 'Browser notifications are enabled, so you will also get a browser alert while the app is open.'
            : browserPermission === 'denied'
              ? 'Browser notifications are blocked, so this in-app popup is your active alert surface.'
              : 'You can enable browser notifications to complement this in-app popup while the app is open.'}
        </div>

        <DialogFooter>
          {browserPermission !== 'granted' && browserPermission !== 'denied' && (
            <button
              onClick={enableBrowserAlerts}
              className="rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:bg-muted"
            >
              Enable Browser Alerts
            </button>
          )}
          <DialogClose asChild>
            <button
              onClick={() => navigate('/forecast-alerts')}
              className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground transition-opacity hover:opacity-90"
            >
              Review Forecasts
            </button>
          </DialogClose>
          <DialogClose asChild>
            <button className="rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:bg-muted">
              Dismiss
            </button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
