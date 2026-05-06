import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Users } from 'lucide-react';
import { api } from '@/app/api/client';
import { useCurrency } from '@/app/currency-context';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import { formatLocalDate } from '@/app/lib/date';

type AdminUser = {
  id: string;
  email: string;
  role?: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  createdAt: string;
};

type AdminStats = {
  userCounts: { total: number; admins: number; regularUsers: number };
  signupsByMonth: { month: string; count: number }[];
  platformSummary: { income: number; expenses: number; net: number; from: string | null; to: string | null };
  platformMonthly: { month: string; income: number; expenses: number }[];
  transactionCount: number;
  topUsersByExpenses: { userId: string; email: string; label: string; expenses: number }[];
};

type AnalyticsSummary = { income: number; expenses: number; net: number; from: string | null; to: string | null };
type AnalyticsMonthlyRow = { month: string; income: number; expenses: number };
type AnalyticsCategoryRow = { category: string; expenses: number };
type Transaction = {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  date: string;
  category: string;
};

const USER_NONE = '__none__';

const CHART_TOOLTIP_CONTENT_STYLE = {
  backgroundColor: 'var(--tooltip-bg)',
  border: '1px solid var(--tooltip-border)',
  borderRadius: '12px',
  color: 'var(--tooltip-text)',
};

function iso(d: Date) {
  return formatLocalDate(d);
}

function shortMonth(yyyyMm: string) {
  const [y, m] = yyyyMm.split('-').map(Number);
  const d = new Date(y, (m ?? 1) - 1, 1);
  return d.toLocaleString(undefined, { month: 'short', year: '2-digit' });
}

function userLabel(u: AdminUser) {
  const name = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
  return name ? `${name} (${u.email})` : u.email;
}

export function Admin() {
  const { formatCurrency } = useCurrency();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userPeriod, setUserPeriod] = useState<'6m' | '3m' | 'ytd' | '1y'>('6m');
  const [userSummary, setUserSummary] = useState<AnalyticsSummary | null>(null);
  const [userMonthly, setUserMonthly] = useState<AnalyticsMonthlyRow[]>([]);
  const [userCategories, setUserCategories] = useState<AnalyticsCategoryRow[]>([]);
  const [userTx, setUserTx] = useState<Transaction[]>([]);
  const [userInsightLoading, setUserInsightLoading] = useState(false);
  const [userInsightError, setUserInsightError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await api<AdminUser[]>('/admin/users');
        if (!cancelled) setUsers(data);
      } catch (e: unknown) {
        if (!cancelled) setError((e as Error)?.message ?? 'Failed to load users.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setStatsLoading(true);
        const data = await api<AdminStats>('/admin/stats');
        if (!cancelled) setStats(data);
      } catch {
        if (!cancelled) setStats(null);
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const { userFrom, userTo } = useMemo(() => {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let start: Date;
    if (userPeriod === '3m') start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    else if (userPeriod === 'ytd') start = new Date(now.getFullYear(), 0, 1);
    else if (userPeriod === '1y') start = new Date(now.getFullYear() - 1, now.getMonth(), 1);
    else start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    return { userFrom: iso(start), userTo: iso(end) };
  }, [userPeriod]);

  useEffect(() => {
    if (!selectedUserId) {
      setUserSummary(null);
      setUserMonthly([]);
      setUserCategories([]);
      setUserTx([]);
      setUserInsightError(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        setUserInsightLoading(true);
        setUserInsightError(null);
        const q = `from=${userFrom}&to=${userTo}`;
        const [s, m, c, t] = await Promise.all([
          api<AnalyticsSummary>(`/admin/users/${selectedUserId}/analytics/summary?${q}`),
          api<AnalyticsMonthlyRow[]>(`/admin/users/${selectedUserId}/analytics/monthly?${q}`),
          api<AnalyticsCategoryRow[]>(`/admin/users/${selectedUserId}/analytics/categories?${q}`),
          api<Transaction[]>(`/admin/users/${selectedUserId}/transactions`),
        ]);
        if (cancelled) return;
        setUserSummary(s);
        setUserMonthly(m);
        setUserCategories(c);
        setUserTx(t.slice(0, 50));
      } catch (e: unknown) {
        if (!cancelled) setUserInsightError((e as Error)?.message ?? 'Failed to load user data.');
      } finally {
        if (!cancelled) setUserInsightLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedUserId, userFrom, userTo]);

  const signupChartData = useMemo(
    () => stats?.signupsByMonth.map((r) => ({ ...r, label: shortMonth(r.month) })) ?? [],
    [stats],
  );

  const platformMonthlyChart = useMemo(
    () => stats?.platformMonthly.map((r) => ({ ...r, label: shortMonth(r.month) })) ?? [],
    [stats],
  );

  const rolePieData = useMemo(() => {
    if (!stats) return [];
    return [
      { name: 'Standard users', value: stats.userCounts.regularUsers },
      { name: 'Admins', value: stats.userCounts.admins },
    ].filter((d) => d.value > 0);
  }, [stats]);

  const userMonthlyChart = useMemo(
    () => userMonthly.map((r) => ({ ...r, label: shortMonth(r.month) })),
    [userMonthly],
  );

  const categoryChart = useMemo(
    () => userCategories.slice(0, 8).map((x) => ({ category: x.category, expenses: x.expenses })),
    [userCategories],
  );

  const PIE_COLORS = ['#6366f1', '#f59e0b'];

  return (
    <div className="animate-fade-in-up min-h-full bg-background p-4 lg:p-8">
      <div className="mb-6 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl mb-1 text-foreground font-semibold tracking-tight">Admin Dashboard</h1>
          <p className="text-muted-foreground">
            Platform statistics, charts, and read-only views of any user&apos;s activity.
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-4 bg-card border border-border rounded-2xl p-4 text-sm text-[#f43f5e] shadow-lg shadow-black/10">
          {error}
        </div>
      )}

      <Tabs defaultValue="stats" className="gap-6">
        <TabsList className="mb-2">
          <TabsTrigger value="stats" className="gap-2">
            <BarChart3 className="size-4" />
            Platform statistics
          </TabsTrigger>
          <TabsTrigger value="users" className="gap-2">
            <Users className="size-4" />
            User insights
          </TabsTrigger>
        </TabsList>

        <TabsContent value="stats" className="space-y-6">
          {statsLoading || !stats ? (
            <p className="text-sm text-muted-foreground">Loading platform statistics…</p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-card border border-border rounded-2xl p-4 shadow-lg shadow-black/10">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Total users</p>
                  <p className="text-2xl font-semibold mt-1 text-foreground">{stats.userCounts.total}</p>
                </div>
                <div className="bg-card border border-border rounded-2xl p-4 shadow-lg shadow-black/10">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Transactions</p>
                  <p className="text-2xl font-semibold mt-1 text-foreground">
                    {stats.transactionCount.toLocaleString()}
                  </p>
                </div>
                <div className="bg-card border border-border rounded-2xl p-4 shadow-lg shadow-black/10">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Platform income (12 mo)</p>
                  <p className="text-2xl font-semibold mt-1 text-[#10b981]">
                    {formatCurrency(stats.platformSummary.income, { maximumFractionDigits: 0 })}
                  </p>
                </div>
                <div className="bg-card border border-border rounded-2xl p-4 shadow-lg shadow-black/10">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Platform expenses (12 mo)</p>
                  <p className="text-2xl font-semibold mt-1 text-[#f43f5e]">
                    {formatCurrency(stats.platformSummary.expenses, { maximumFractionDigits: 0 })}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-card border border-border rounded-2xl p-4 shadow-lg shadow-black/10">
                  <h2 className="text-sm font-medium mb-4 text-foreground">New signups by month</h2>
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={signupChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                        <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} allowDecimals={false} />
                        <Tooltip
                          contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                          formatter={(v: number) => [v, 'Signups']}
                          labelFormatter={(_, payload) => (payload[0]?.payload?.month as string) ?? ''}
                        />
                        <Bar dataKey="count" fill="#6366f1" name="Signups" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-card border border-border rounded-2xl p-4 shadow-lg shadow-black/10">
                  <h2 className="text-sm font-medium mb-4 text-foreground">Accounts by role</h2>
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={rolePieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={100}
                          label={({ name, value }) => `${name}: ${value}`}
                        >
                          {rolePieData.map((_, i) => (
                            <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={CHART_TOOLTIP_CONTENT_STYLE} />
                        <Legend wrapperStyle={{ color: 'var(--muted-foreground)' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-card border border-border rounded-2xl p-4 shadow-lg shadow-black/10 xl:col-span-2">
                  <h2 className="text-sm font-medium mb-4 text-foreground">
                    All users — income vs expenses (last 12 months)
                  </h2>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={platformMonthlyChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                        <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                        <Tooltip
                          contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                          formatter={(v: number) => formatCurrency(v, { maximumFractionDigits: 0 })}
                        />
                        <Legend wrapperStyle={{ color: 'var(--muted-foreground)' }} />
                        <Line
                          type="monotone"
                          dataKey="income"
                          name="Income"
                          stroke="#10b981"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="expenses"
                          name="Expenses"
                          stroke="#f43f5e"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-card border border-border rounded-2xl p-4 shadow-lg shadow-black/10 xl:col-span-2">
                  <h2 className="text-sm font-medium mb-4 text-foreground">Top users by recorded expenses (all time)</h2>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={stats.topUsersByExpenses}
                        layout="vertical"
                        margin={{ top: 8, right: 24, left: 8, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                        <XAxis
                          type="number"
                          tick={{ fill: 'var(--muted-foreground)' }}
                          tickFormatter={(v) => formatCurrency(Number(v), { maximumFractionDigits: 0 })}
                        />
                        <YAxis
                          type="category"
                          dataKey="label"
                          width={120}
                          tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                        />
                        <Tooltip
                          contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                          formatter={(v: number) => formatCurrency(v, { maximumFractionDigits: 0 })}
                        />
                        <Bar dataKey="expenses" fill="#f43f5e" name="Expenses" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-lg shadow-black/10">
            <div className="px-4 py-3 border-b border-border">
              <h2 className="text-sm font-medium text-foreground">All accounts</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm bg-card">
                <thead className="bg-inner-card">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Email</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Name</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Role</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Phone</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td className="px-4 py-4 text-muted-foreground" colSpan={5}>
                        Loading users…
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td className="px-4 py-4 text-muted-foreground" colSpan={5}>
                        No users yet.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr
                        key={u.id}
                        className="border-t border-border hover:bg-muted/30 text-muted-foreground"
                      >
                        <td className="px-4 py-3 text-foreground/80">{u.email}</td>
                        <td className="px-4 py-3">
                          {`${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || '—'}
                        </td>
                        <td className="px-4 py-3 capitalize">{u.role ?? 'user'}</td>
                        <td className="px-4 py-3">{u.phone ?? '—'}</td>
                        <td className="px-4 py-3">
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="users" className="space-y-6">
          <div className="bg-card border border-border rounded-2xl p-4 shadow-lg shadow-black/10 space-y-4">
            <div>
              <h2 className="text-sm font-medium mb-1 text-foreground">Select a user</h2>
              <p className="text-xs text-muted-foreground mb-3">
                Analytics match the main app (dashboard / analytics). Transactions list shows up to 50 recent
                entries.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                <Select
                  value={selectedUserId ?? USER_NONE}
                  onValueChange={(v) => setSelectedUserId(v === USER_NONE ? null : v)}
                >
                  <SelectTrigger className="w-full sm:w-[min(100%,380px)] bg-card border-border rounded-xl text-foreground">
                    <SelectValue placeholder="Choose a user…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={USER_NONE}>Choose a user…</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {userLabel(u)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <select
                  value={userPeriod}
                  onChange={(e) => setUserPeriod(e.target.value as typeof userPeriod)}
                  className="px-3 py-2 bg-card border border-border rounded-xl text-sm h-9 text-foreground"
                  disabled={!selectedUserId}
                >
                  <option value="6m">Last 6 months</option>
                  <option value="3m">Last 3 months</option>
                  <option value="ytd">Year to date</option>
                  <option value="1y">Last 12 months</option>
                </select>
              </div>
            </div>

            {userInsightError && (
              <div className="text-sm text-[#f43f5e] border border-[#f43f5e]/30 rounded-xl p-3 bg-inner-card">
                {userInsightError}
              </div>
            )}

            {!selectedUserId ? (
              <p className="text-sm text-muted-foreground">Pick someone from the list to load their view.</p>
            ) : userInsightLoading ? (
              <p className="text-sm text-muted-foreground">Loading this user&apos;s data…</p>
            ) : (
              <>
                {userSummary && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-border bg-inner-card p-3">
                      <p className="text-xs text-muted-foreground">
                        Income ({userFrom} → {userTo})
                      </p>
                      <p className="text-xl font-semibold text-[#10b981]">
                        {formatCurrency(userSummary.income, { maximumFractionDigits: 0 })}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-inner-card p-3">
                      <p className="text-xs text-muted-foreground">Expenses</p>
                      <p className="text-xl font-semibold text-[#f43f5e]">
                        {formatCurrency(userSummary.expenses, { maximumFractionDigits: 0 })}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-inner-card p-3">
                      <p className="text-xs text-muted-foreground">Net</p>
                      <p className="text-xl font-semibold text-foreground">
                        {formatCurrency(userSummary.net, { maximumFractionDigits: 0 })}
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-border bg-inner-card p-3 shadow-lg shadow-black/10">
                    <h3 className="text-xs font-medium text-muted-foreground mb-2">Monthly income & expenses</h3>
                    <div className="h-[240px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={userMonthlyChart} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                          <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} />
                          <YAxis tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} />
                          <Tooltip
                            contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                            formatter={(v: number) => formatCurrency(v, { maximumFractionDigits: 0 })}
                          />
                          <Legend wrapperStyle={{ color: 'var(--muted-foreground)' }} />
                          <Bar dataKey="income" fill="#10b981" name="Income" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="expenses" fill="#f43f5e" name="Expenses" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-border bg-inner-card p-3 shadow-lg shadow-black/10">
                    <h3 className="text-xs font-medium text-muted-foreground mb-2">Expense categories</h3>
                    <div className="h-[240px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={categoryChart} layout="vertical" margin={{ left: 8, right: 16 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                          <XAxis
                            type="number"
                            tick={{ fill: 'var(--muted-foreground)' }}
                            tickFormatter={(v) => formatCurrency(Number(v), { maximumFractionDigits: 0 })}
                          />
                          <YAxis type="category" dataKey="category" width={88} tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} />
                          <Tooltip
                            contentStyle={CHART_TOOLTIP_CONTENT_STYLE}
                            formatter={(v: number) => formatCurrency(v, { maximumFractionDigits: 0 })}
                          />
                          <Bar dataKey="expenses" fill="#6366f1" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-medium text-muted-foreground mb-2">Recent transactions</h3>
                  <div className="overflow-x-auto rounded-2xl border border-border shadow-lg shadow-black/10">
                    <table className="min-w-full text-sm bg-card">
                      <thead className="bg-inner-card">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium text-muted-foreground">Date</th>
                          <th className="px-3 py-2 text-left font-medium text-muted-foreground">Type</th>
                          <th className="px-3 py-2 text-left font-medium text-muted-foreground">Category</th>
                          <th className="px-3 py-2 text-right font-medium text-muted-foreground">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {userTx.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-4 text-muted-foreground">
                              No transactions.
                            </td>
                          </tr>
                        ) : (
                          userTx.map((t) => (
                            <tr
                              key={t.id}
                              className="border-t border-border hover:bg-muted/30 text-muted-foreground"
                            >
                              <td className="px-3 py-2 whitespace-nowrap text-foreground/80">{t.date}</td>
                              <td className="px-3 py-2 capitalize">{t.type}</td>
                              <td className="px-3 py-2">{t.category}</td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                <span className={t.type === 'income' ? 'text-[#10b981]' : 'text-[#f43f5e]'}>
                                  {t.type === 'income' ? '+' : '-'}
                                  {formatCurrency(t.amount, { maximumFractionDigits: 0 })}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
