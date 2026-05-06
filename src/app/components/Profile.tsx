import {
  Bell,
  Building2,
  ChevronRight,
  Globe,
  Info,
  Link2,
  Mail,
  Moon,
  Save,
  Settings2,
  Smartphone,
  User,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/app/api/client';
import { useCurrency } from '@/app/currency-context';
import { type CurrencyCode, CURRENCY_OPTIONS, defaultCurrency } from '@/app/lib/currency';
import {
  DEFAULT_USER_PREFERENCES,
  LANGUAGE_OPTIONS,
  normalizeUserPreferences,
  type UserPreferences,
} from '@/app/preferences';
import { usePreferences } from '@/app/preferences-context';

type ProfileMeResponse = {
  id: string;
  email: string;
  role?: 'user' | 'admin';
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  createdAt: string;
  currency?: CurrencyCode;
  preferences?: Partial<UserPreferences>;
};

type ProfileFormState = {
  firstName: string;
  lastName: string;
  phone: string;
  currency: CurrencyCode;
  preferences: UserPreferences;
};

const EMPTY_FORM: ProfileFormState = {
  firstName: '',
  lastName: '',
  phone: '',
  currency: defaultCurrency(),
  preferences: DEFAULT_USER_PREFERENCES,
};

type PaymentApp = {
  id: string;
  name: string;
  color: string;
  bgColor: string;
  letterBg: string;
  description: string;
  status: 'unavailable';
  reason: string;
};

const PAYMENT_APPS: PaymentApp[] = [
  {
    id: 'gpay',
    name: 'Google Pay',
    color: '#4285F4',
    bgColor: 'bg-[#4285F4]/10',
    letterBg: 'bg-gradient-to-br from-[#4285F4] to-[#34A853]',
    description: 'UPI payments & bank transfers',
    status: 'unavailable',
    reason: 'Google Pay does not expose any API for third-party apps to read transaction history.',
  },
  {
    id: 'paytm',
    name: 'Paytm',
    color: '#00BAF2',
    bgColor: 'bg-[#00BAF2]/10',
    letterBg: 'bg-gradient-to-br from-[#00BAF2] to-[#002970]',
    description: 'Wallet, UPI & bank payments',
    status: 'unavailable',
    reason: 'Paytm\'s APIs are merchant-only — no consumer transaction history access for third-party apps.',
  },
  {
    id: 'phonepe',
    name: 'PhonePe',
    color: '#5F259F',
    bgColor: 'bg-[#5F259F]/10',
    letterBg: 'bg-gradient-to-br from-[#5F259F] to-[#8553C7]',
    description: 'UPI, wallet & insurance',
    status: 'unavailable',
    reason: 'PhonePe provides merchant APIs only — personal payment history is not accessible.',
  },
  {
    id: 'cred',
    name: 'CRED',
    color: '#D4D4D4',
    bgColor: 'bg-[#D4D4D4]/10',
    letterBg: 'bg-gradient-to-br from-[#1a1a2e] to-[#16213e]',
    description: 'Credit card bills & rewards',
    status: 'unavailable',
    reason: 'CRED has no public API for reading transaction or credit card data.',
  },
  {
    id: 'amazonpay',
    name: 'Amazon Pay',
    color: '#FF9900',
    bgColor: 'bg-[#FF9900]/10',
    letterBg: 'bg-gradient-to-br from-[#FF9900] to-[#232F3E]',
    description: 'Shopping & bill payments',
    status: 'unavailable',
    reason: 'Amazon Pay does not provide third-party access to user payment history.',
  },
];

export function Profile() {
  const { refresh: refreshCurrency } = useCurrency();
  const { setPreferences } = usePreferences();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [me, setMe] = useState<ProfileMeResponse | null>(null);
  const [form, setForm] = useState<ProfileFormState>(EMPTY_FORM);
  const [stats, setStats] = useState({ transactions: 0, goals: 0 });
  const [expandedApp, setExpandedApp] = useState<string | null>(null);

  const initials = useMemo(() => {
    const a = (form.firstName.trim()[0] ?? 'U').toUpperCase();
    const b = (form.lastName.trim()[0] ?? '').toUpperCase();
    return `${a}${b}`.slice(0, 2);
  }, [form.firstName, form.lastName]);

  const accountLabel = me?.role === 'admin' ? 'Admin account' : 'Personal account';

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError(null);
        const [profile, transactions, goals] = await Promise.all([
          api<ProfileMeResponse>('/me'),
          api<Array<{ id: string }>>('/transactions'),
          api<Array<{ id: string }>>('/goals'),
        ]);
        if (cancelled) return;

        const preferences = normalizeUserPreferences(profile.preferences);
        setMe(profile);
        setForm({
          firstName: profile.firstName ?? '',
          lastName: profile.lastName ?? '',
          phone: profile.phone ?? '',
          currency: profile.currency ?? defaultCurrency(),
          preferences,
        });
        setPreferences(preferences);
        setStats({ transactions: transactions.length, goals: goals.length });
      } catch (e: any) {
        if (cancelled) return;
        setError(e?.message ?? 'Failed to load profile.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [setPreferences]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    try {
      setSaving(true);
      await api<void>('/me', {
        method: 'PUT',
        json: {
          firstName: form.firstName.trim() || null,
          lastName: form.lastName.trim() || null,
          phone: form.phone.trim() || null,
          currency: form.currency,
          preferences: form.preferences,
        },
      });

      const updated = await api<ProfileMeResponse>('/me');
      const preferences = normalizeUserPreferences(updated.preferences);
      setMe(updated);
      setForm({
        firstName: updated.firstName ?? '',
        lastName: updated.lastName ?? '',
        phone: updated.phone ?? '',
        currency: updated.currency ?? defaultCurrency(),
        preferences,
      });
      setPreferences(preferences);
      await refreshCurrency();
      setSuccess('Profile updated.');
    } catch (e: any) {
      setError(e?.message ?? 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-full bg-background p-4 lg:p-8 animate-fade-in-up">
      <div className="mb-8">
        <h1 className="text-3xl mb-2 text-foreground">Profile & Settings</h1>
        <p className="text-muted-foreground">Manage your personal details and saved preferences.</p>
      </div>

      {error && (
        <div className="mb-6 bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-4 text-sm text-[#f43f5e]">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-6 bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-4 text-sm text-[#10b981]">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1">
          <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6">
            <div className="flex flex-col items-center mb-6">
              <div className="w-32 h-32 bg-gradient-to-br from-[#3b82f6] to-[#6366f1] rounded-full flex items-center justify-center text-white text-4xl">
                {loading ? '…' : initials}
              </div>
              <h2 className="text-xl mt-4 text-foreground">
                {loading ? 'Loading…' : `${form.firstName} ${form.lastName}`.trim() || 'User'}
              </h2>
              <p className="text-sm text-muted-foreground">{loading ? '—' : me?.email ?? '—'}</p>
              <div className="mt-4 px-4 py-2 bg-[#3b82f6]/10 text-[#3b82f6] rounded-lg text-sm">
                {accountLabel}
              </div>
            </div>

            <div className="border-t border-border pt-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Member Since</span>
                <span className="text-sm font-medium text-foreground">
                  {me?.createdAt
                    ? new Date(me.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        year: 'numeric',
                      })
                    : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Total Transactions</span>
                <span className="text-sm font-medium text-foreground">{loading ? '—' : stats.transactions}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Active Goals</span>
                <span className="text-sm font-medium text-foreground">{loading ? '—' : stats.goals}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Display Currency</span>
                <span className="text-sm font-medium text-foreground">{form.currency}</span>
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-2 space-y-6">
          <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6">
            <h2 className="text-xl mb-6 flex items-center gap-2 text-foreground">
              <User className="w-5 h-5 text-foreground/80" />
              Personal Information
            </h2>

            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block mb-2 text-sm text-foreground/80">First Name</label>
                  <input
                    type="text"
                    value={form.firstName}
                    onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
                    disabled={loading || saving}
                    className="w-full px-4 py-3 bg-input-background rounded-xl border border-border text-foreground placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block mb-2 text-sm text-foreground/80">Last Name</label>
                  <input
                    type="text"
                    value={form.lastName}
                    onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
                    disabled={loading || saving}
                    className="w-full px-4 py-3 bg-input-background rounded-xl border border-border text-foreground placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40 disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-2 text-sm text-foreground/80">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input
                    type="email"
                    value={me?.email ?? ''}
                    readOnly
                    className="w-full pl-11 pr-4 py-3 bg-input-background rounded-xl border border-border text-muted-foreground opacity-80 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-2 text-sm text-foreground/80">Phone Number</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                  disabled={loading || saving}
                  className="w-full px-4 py-3 bg-input-background rounded-xl border border-border text-foreground placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block mb-2 text-sm text-foreground/80">Currency</label>
                <p className="text-xs text-muted-foreground mb-2">Saved with your profile and used across the app.</p>
                <select
                  value={form.currency}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      currency: e.target.value as CurrencyCode,
                    }))
                  }
                  disabled={loading || saving}
                  className="w-full px-4 py-3 bg-input-background rounded-xl border border-border text-foreground placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40 disabled:opacity-60"
                >
                  {CURRENCY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6">
            <h2 className="text-xl mb-6 flex items-center gap-2 text-foreground">
              <Globe className="w-5 h-5 text-foreground/80" />
              Experience Preferences
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block mb-2 text-sm text-foreground/80">Language</label>
                <select
                  value={form.preferences.language}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      preferences: {
                        ...prev.preferences,
                        language: e.target.value as UserPreferences['language'],
                      },
                    }))
                  }
                  disabled={loading || saving}
                  className="w-full px-4 py-3 bg-input-background rounded-xl border border-border text-foreground placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40 disabled:opacity-60"
                >
                  {LANGUAGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center justify-between p-4 bg-inner-card border border-border rounded-xl cursor-pointer hover:bg-muted/50 transition-colors">
                <div className="flex items-center gap-3">
                  <Moon className="w-5 h-5 text-muted-foreground" />
                  <div>
                    <p className="font-medium text-foreground">Dark Mode</p>
                    <p className="text-sm text-muted-foreground">Toggle between light and dark theme</p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.preferences.darkMode}
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      preferences: {
                        ...prev.preferences,
                        darkMode: !prev.preferences.darkMode,
                      },
                    }))
                  }
                  disabled={loading || saving}
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-60 ${
                    form.preferences.darkMode ? 'bg-primary' : 'bg-switch-background'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                      form.preferences.darkMode ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6">
            <h2 className="text-xl mb-6 flex items-center gap-2 text-foreground">
              <Bell className="w-5 h-5 text-foreground/80" />
              Notification Preferences
            </h2>

            <div className="space-y-4">
              <label className="flex items-center justify-between p-4 bg-inner-card border border-border rounded-xl cursor-pointer hover:bg-muted/50 transition-colors">
                <div>
                  <p className="font-medium text-foreground">Email Notifications</p>
                  <p className="text-sm text-muted-foreground">Receive account and activity updates by email</p>
                </div>
                <input
                  type="checkbox"
                  checked={form.preferences.emailNotifications}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      preferences: {
                        ...prev.preferences,
                        emailNotifications: e.target.checked,
                      },
                    }))
                  }
                  disabled={loading || saving}
                  className="w-5 h-5 rounded accent-[#3b82f6]"
                />
              </label>

              <label className="flex items-center justify-between p-4 bg-inner-card border border-border rounded-xl cursor-pointer hover:bg-muted/50 transition-colors">
                <div>
                  <p className="font-medium text-foreground">Budget Alerts</p>
                  <p className="text-sm text-muted-foreground">Show forecast warnings when you open the app and enable browser alerts if you want them</p>
                </div>
                <input
                  type="checkbox"
                  checked={form.preferences.budgetAlerts}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      preferences: {
                        ...prev.preferences,
                        budgetAlerts: e.target.checked,
                      },
                    }))
                  }
                  disabled={loading || saving}
                  className="w-5 h-5 rounded accent-[#3b82f6]"
                />
              </label>

              <label className="flex items-center justify-between p-4 bg-inner-card border border-border rounded-xl cursor-pointer hover:bg-muted/50 transition-colors">
                <div>
                  <p className="font-medium text-foreground">Goal Milestones</p>
                  <p className="text-sm text-muted-foreground">Track whether milestone notifications should be enabled</p>
                </div>
                <input
                  type="checkbox"
                  checked={form.preferences.goalMilestones}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      preferences: {
                        ...prev.preferences,
                        goalMilestones: e.target.checked,
                      },
                    }))
                  }
                  disabled={loading || saving}
                  className="w-5 h-5 rounded accent-[#3b82f6]"
                />
              </label>

              <label className="flex items-center justify-between p-4 bg-inner-card border border-border rounded-xl cursor-pointer hover:bg-muted/50 transition-colors">
                <div>
                  <p className="font-medium text-foreground">Weekly Summary</p>
                  <p className="text-sm text-muted-foreground">Store whether weekly recap emails should be sent</p>
                </div>
                <input
                  type="checkbox"
                  checked={form.preferences.weeklySummary}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      preferences: {
                        ...prev.preferences,
                        weeklySummary: e.target.checked,
                      },
                    }))
                  }
                  disabled={loading || saving}
                  className="w-5 h-5 rounded accent-[#3b82f6]"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading || saving}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#3b82f6] to-[#6366f1] text-white font-medium shadow-lg shadow-blue-500/20 hover:scale-[1.02] transition-transform disabled:opacity-60 disabled:hover:scale-100 disabled:cursor-not-allowed"
            >
              <Save className="w-5 h-5" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>

        {/* Connected Payment Apps — spans full width below the 2-col form */}
        <div className="lg:col-span-3 space-y-6">
          {/* Bank Accounts Quick Link */}
          <div
            onClick={() => navigate('/accounts')}
            className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 cursor-pointer hover:border-[#3b82f6]/30 transition-all group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-gradient-to-br from-[#3b82f6]/20 to-[#6366f1]/10 rounded-xl flex items-center justify-center">
                  <Building2 className="w-6 h-6 text-[#3b82f6]" />
                </div>
                <div>
                  <h2 className="text-lg font-medium text-foreground flex items-center gap-2">
                    Bank Accounts & Import
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Link bank accounts, import PDF statements, or paste bank SMS to sync transactions
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground group-hover:text-[#3b82f6] transition-colors">
                <span className="text-sm hidden sm:block">Manage</span>
                <Link2 className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* SMS Auto-Import Quick Link */}
          <div
            onClick={() => navigate('/sms-import')}
            className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 cursor-pointer hover:border-[#f59e0b]/30 transition-all group"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-gradient-to-br from-[#f59e0b]/20 to-[#f97316]/10 rounded-xl flex items-center justify-center">
                  <Zap className="w-6 h-6 text-[#f59e0b]" />
                </div>
                <div>
                  <h2 className="text-lg font-medium text-foreground flex items-center gap-2">
                    SMS Auto-Import
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Auto-capture bank SMS from your phone using a free Android app
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground group-hover:text-[#f59e0b] transition-colors">
                <span className="text-sm hidden sm:block">Setup</span>
                <ChevronRight className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Connected Payment Apps */}
          <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl flex items-center gap-2 text-foreground">
                <Smartphone className="w-5 h-5 text-foreground/80" />
                Connected Payment Apps
              </h2>
              <span className="text-xs px-2.5 py-1 bg-[#f59e0b]/10 text-[#f59e0b] rounded-lg font-medium">
                Not Available
              </span>
            </div>

            <div className="bg-[#3b82f6]/5 border border-[#3b82f6]/20 rounded-xl p-4 mb-5">
              <div className="flex items-start gap-3">
                <Info className="w-4 h-4 text-[#3b82f6] shrink-0 mt-0.5" />
                <div className="text-xs text-muted-foreground space-y-1">
                  <p className="font-medium text-foreground/80">
                    Why can't we connect to these apps?
                  </p>
                  <p>
                    Payment apps like GPay, Paytm, and PhonePe do <strong>not</strong> provide any API
                    for third-party apps to read your personal transaction history. Their APIs are
                    restricted to merchants for processing payments they receive — not for consumers
                    to export their own data.
                  </p>
                  <p>
                    <strong>Best alternatives:</strong> Use the{' '}
                    <button
                      type="button"
                      onClick={() => navigate('/accounts')}
                      className="text-[#3b82f6] underline underline-offset-2 hover:text-[#2563eb] transition-colors"
                    >
                      Bank Accounts
                    </button>{' '}
                    page to import transactions via PDF bank statements or SMS parsing — both free
                    and fully private.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {PAYMENT_APPS.map((app) => {
                const isExpanded = expandedApp === app.id;
                return (
                  <div
                    key={app.id}
                    className="border border-border rounded-xl overflow-hidden transition-all"
                  >
                    <div className="flex items-center gap-4 p-4">
                      <div
                        className={`w-10 h-10 ${app.letterBg} rounded-xl flex items-center justify-center shrink-0 shadow-sm`}
                      >
                        <span className="text-white font-bold text-sm">
                          {app.name.charAt(0)}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-medium text-foreground text-sm">{app.name}</h3>
                        </div>
                        <p className="text-xs text-muted-foreground">{app.description}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs px-2 py-1 rounded-md bg-muted/50 text-muted-foreground border border-border">
                          No API
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedApp(isExpanded ? null : app.id)
                          }
                          className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2"
                        >
                          {isExpanded ? 'Less' : 'Why?'}
                        </button>
                      </div>
                    </div>
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-0">
                        <div className="bg-muted/30 rounded-lg p-3 text-xs text-muted-foreground">
                          {app.reason}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-5 pt-5 border-t border-border">
              <div className="flex items-center gap-3">
                <Settings2 className="w-4 h-4 text-muted-foreground shrink-0" />
                <p className="text-xs text-muted-foreground">
                  If any of these apps introduce open APIs in the future, we'll add support
                  automatically. In the meantime, use{' '}
                  <strong>PDF statement import</strong> or <strong>SMS parsing</strong> from the
                  Bank Accounts page for free, private transaction syncing.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
