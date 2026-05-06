import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Link2,
  RefreshCw,
  Unlink,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  TrendingDown,
  Loader2,
  Plus,
  X,
  IndianRupee,
  Smartphone,
  Clock,
  CheckCircle2,
  AlertCircle,
  Search,
  ExternalLink,
  ShieldCheck,
  Upload,
  MessageSquareText,
  FileText,
} from 'lucide-react';
import { api, getAuthToken, API_BASE_URL } from '@/app/api/client';
import { useCurrency } from '@/app/currency-context';

type LinkedAccount = {
  id: string;
  provider: string;
  bankName: string;
  accountType: string;
  accountNumberMasked: string;
  upiId: string | null;
  ifsc: string | null;
  status: 'pending_consent' | 'active' | 'sync_error' | 'revoked';
  balance: number | null;
  lastSyncedAt: string | null;
  createdAt: string;
};

type AccountTransaction = {
  id: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  date: string;
  description: string;
  bankRef: string | null;
  source: string;
};

type PaginatedTransactions = {
  data: AccountTransaction[];
  pagination: { page: number; limit: number; total: number; pages: number };
};

type LinkResponse = {
  id: string;
  bankName: string;
  accountNumberMasked: string;
  redirectUrl: string | null;
  transactionsSynced: number;
};

type SyncResponse = {
  transactionsSynced: number;
  balance: number | null;
};

type SupportedBanksResponse = {
  banks: string[];
  provider: string;
};

type ImportResult = {
  ok: boolean;
  bankName: string | null;
  accountNumberMasked: string | null;
  imported: number;
  skipped: number;
  total: number;
  closingBalance?: number | null;
};

const UPI_REGEX = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/;

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof CheckCircle2 }> = {
  active: { label: 'Active', color: 'text-[#10b981]', icon: CheckCircle2 },
  pending_consent: { label: 'Awaiting Approval', color: 'text-[#f59e0b]', icon: Clock },
  sync_error: { label: 'Sync Error', color: 'text-[#f43f5e]', icon: AlertCircle },
  revoked: { label: 'Revoked', color: 'text-[#64748b]', icon: Unlink },
};

function timeAgo(iso: string | null): string {
  if (!iso) return 'Never';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function LinkedAccounts() {
  const { formatCurrency } = useCurrency();
  const [searchParams, setSearchParams] = useSearchParams();

  const [accounts, setAccounts] = useState<LinkedAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showLinkModal, setShowLinkModal] = useState(false);
  const [supportedBanks, setSupportedBanks] = useState<string[]>([]);
  const [activeProvider, setActiveProvider] = useState('mock');
  const [linkBank, setLinkBank] = useState('');
  const [linkUpi, setLinkUpi] = useState('');
  const [linkUpiError, setLinkUpiError] = useState<string | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkResult, setLinkResult] = useState<string | null>(null);

  const [expandedAccount, setExpandedAccount] = useState<string | null>(null);
  const [accountTxns, setAccountTxns] = useState<Record<string, AccountTransaction[]>>({});
  const [txnTotals, setTxnTotals] = useState<Record<string, number>>({});
  const [txnLoading, setTxnLoading] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [unlinkConfirm, setUnlinkConfirm] = useState<string | null>(null);

  const [txnSearch, setTxnSearch] = useState('');

  const [showImportModal, setShowImportModal] = useState(false);
  const [importTab, setImportTab] = useState<'pdf' | 'sms'>('pdf');
  const [importLoading, setImportLoading] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [smsText, setSmsText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchAccounts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api<LinkedAccount[]>('/accounts');
      setAccounts(data);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load accounts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  useEffect(() => {
    const consent = searchParams.get('consent');
    if (consent === 'success') {
      setLinkResult('Bank consent approved! Your transactions are being synced.');
      fetchAccounts();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, fetchAccounts]);

  const openLinkModal = async () => {
    setShowLinkModal(true);
    setLinkBank('');
    setLinkUpi('');
    setLinkUpiError(null);
    setLinkResult(null);
    try {
      const res = await api<SupportedBanksResponse>('/accounts/supported-banks');
      setSupportedBanks(res.banks);
      setActiveProvider(res.provider);
      if (res.banks.length > 0) setLinkBank(res.banks[0]);
    } catch {
      setSupportedBanks([]);
    }
  };

  const validateUpi = (value: string) => {
    setLinkUpi(value);
    if (value && !UPI_REGEX.test(value)) {
      setLinkUpiError('Invalid UPI ID format (e.g. yourname@bankhandle)');
    } else {
      setLinkUpiError(null);
    }
  };

  const handleLink = async () => {
    if (!linkBank) return;
    if (linkUpi && !UPI_REGEX.test(linkUpi)) return;

    setLinkLoading(true);
    setLinkResult(null);
    try {
      const res = await api<LinkResponse>('/accounts/link', {
        method: 'POST',
        json: { bankName: linkBank, upiId: linkUpi || null },
      });

      if (res.redirectUrl) {
        setLinkResult('Redirecting to your bank for consent approval...');
        setTimeout(() => {
          window.location.href = res.redirectUrl!;
        }, 1500);
        return;
      }

      setLinkResult(
        `Linked ${res.bankName} (${res.accountNumberMasked}) — ${res.transactionsSynced} transactions synced!`,
      );
      await fetchAccounts();
    } catch (e: any) {
      setLinkResult(`Error: ${e?.message ?? 'Failed to link account'}`);
    } finally {
      setLinkLoading(false);
    }
  };

  const handleSync = async (acctId: string) => {
    setSyncingId(acctId);
    try {
      const res = await api<SyncResponse>(`/accounts/${acctId}/sync`, { method: 'POST' });
      setLinkResult(`Synced ${res.transactionsSynced} new transactions`);
      await fetchAccounts();
      if (expandedAccount === acctId) {
        await loadTransactions(acctId);
      }
    } catch (e: any) {
      setError(e?.message ?? 'Sync failed');
    } finally {
      setSyncingId(null);
    }
  };

  const handleUnlink = async (acctId: string) => {
    if (unlinkConfirm !== acctId) {
      setUnlinkConfirm(acctId);
      setTimeout(() => setUnlinkConfirm(null), 5000);
      return;
    }
    try {
      await api(`/accounts/${acctId}`, { method: 'DELETE' });
      setUnlinkConfirm(null);
      await fetchAccounts();
      if (expandedAccount === acctId) setExpandedAccount(null);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to unlink');
    }
  };

  const openImportModal = () => {
    setShowImportModal(true);
    setImportTab('pdf');
    setImportResult(null);
    setImportError(null);
    setSmsText('');
  };

  const handleStatementUpload = async (file: File | null) => {
    if (!file) return;
    setImportLoading(true);
    setImportResult(null);
    setImportError(null);
    try {
      const token = getAuthToken();
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_BASE_URL}/accounts/import/statement`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Upload failed');
      setImportResult(data as ImportResult);
      await fetchAccounts();
    } catch (e: any) {
      setImportError(e?.message ?? 'Failed to parse statement');
    } finally {
      setImportLoading(false);
    }
  };

  const handleSmsImport = async () => {
    if (!smsText.trim()) return;
    setImportLoading(true);
    setImportResult(null);
    setImportError(null);
    try {
      const data = await api<ImportResult>('/accounts/import/sms', {
        method: 'POST',
        json: { messages: smsText },
      });
      setImportResult(data);
      await fetchAccounts();
    } catch (e: any) {
      setImportError(e?.message ?? 'Failed to parse SMS messages');
    } finally {
      setImportLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleStatementUpload(file);
  };

  const loadTransactions = async (acctId: string) => {
    setTxnLoading(acctId);
    try {
      const res = await api<PaginatedTransactions>(`/accounts/${acctId}/transactions?limit=100`);
      setAccountTxns((prev) => ({ ...prev, [acctId]: res.data }));
      setTxnTotals((prev) => ({ ...prev, [acctId]: res.pagination.total }));
    } catch {
      setAccountTxns((prev) => ({ ...prev, [acctId]: [] }));
    } finally {
      setTxnLoading(null);
    }
  };

  const toggleExpand = (acctId: string) => {
    if (expandedAccount === acctId) {
      setExpandedAccount(null);
    } else {
      setExpandedAccount(acctId);
      setTxnSearch('');
      if (!accountTxns[acctId]) loadTransactions(acctId);
    }
  };

  const totalBalance = useMemo(() => {
    return accounts
      .filter((a) => a.status === 'active' && a.balance != null)
      .reduce((s, a) => s + (a.balance ?? 0), 0);
  }, [accounts]);

  const activeCount = accounts.filter((a) => a.status === 'active').length;

  const filteredTxns = useMemo(() => {
    if (!expandedAccount || !accountTxns[expandedAccount]) return [];
    const q = txnSearch.toLowerCase();
    if (!q) return accountTxns[expandedAccount];
    return accountTxns[expandedAccount].filter(
      (t) =>
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.bankRef?.toLowerCase().includes(q),
    );
  }, [expandedAccount, accountTxns, txnSearch]);

  const isRealProvider = activeProvider !== 'mock';

  return (
    <div className="p-4 lg:p-8 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl mb-1 text-foreground">Bank Accounts</h1>
          <p className="text-muted-foreground">
            Connect your bank accounts and UPI to auto-sync transactions.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={openImportModal}
            className="flex items-center gap-2 px-5 py-2.5 border border-border text-foreground rounded-xl font-medium hover:bg-muted/50 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Upload className="w-4 h-4" />
            Import
          </button>
          <button
            onClick={openLinkModal}
            className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#3b82f6] to-[#6366f1] text-white rounded-xl font-medium shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            Link Account
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 bg-card border border-[#f43f5e]/30 rounded-2xl p-4 text-sm text-[#f43f5e] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {linkResult && !showLinkModal && (
        <div className="mb-6 bg-card border border-[#10b981]/30 rounded-2xl p-4 text-sm text-[#10b981] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {linkResult}
          <button onClick={() => setLinkResult(null)} className="ml-auto text-muted-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
        <div className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10 hover:border-[#3b82f6]/30 transition-colors card-hover">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-[#3b82f6]/10 rounded-xl flex items-center justify-center">
              <Building2 className="w-6 h-6 text-[#3b82f6]" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Linked Accounts</p>
              <p className="text-2xl font-semibold text-foreground">{activeCount}</p>
            </div>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10 hover:border-[#10b981]/30 transition-colors card-hover">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-[#10b981]/10 rounded-xl flex items-center justify-center">
              <IndianRupee className="w-6 h-6 text-[#10b981]" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Balance</p>
              <p className="text-2xl font-semibold text-foreground">
                {loading ? '—' : formatCurrency(totalBalance, { maximumFractionDigits: 0 })}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 shadow-lg shadow-black/10 hover:border-[#6366f1]/30 transition-colors card-hover">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-[#6366f1]/10 rounded-xl flex items-center justify-center">
              <Smartphone className="w-6 h-6 text-[#6366f1]" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">UPI Linked</p>
              <p className="text-2xl font-semibold text-foreground">
                {accounts.filter((a) => a.upiId && a.status === 'active').length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Accounts List */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 text-[#3b82f6] animate-spin" />
        </div>
      ) : accounts.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-12 text-center shadow-lg shadow-black/10">
          <div className="w-16 h-16 bg-[#3b82f6]/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Link2 className="w-8 h-8 text-[#3b82f6]" />
          </div>
          <h3 className="text-lg font-medium text-foreground mb-2">No accounts linked yet</h3>
          <p className="text-muted-foreground text-sm mb-6 max-w-md mx-auto">
            Link your bank account or UPI to automatically import transactions and see your
            passbook in real time.
          </p>
          <button
            onClick={openLinkModal}
            className="px-6 py-2.5 bg-gradient-to-r from-[#3b82f6] to-[#6366f1] text-white rounded-xl font-medium shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-all"
          >
            Link Your First Account
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {accounts.map((account) => {
            const status = STATUS_CONFIG[account.status] ?? STATUS_CONFIG.active;
            const StatusIcon = status.icon;
            const isExpanded = expandedAccount === account.id;

            return (
              <div
                key={account.id}
                className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 overflow-hidden transition-all"
              >
                {/* Account Header */}
                <div className="p-5 flex items-center gap-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-[#3b82f6]/20 to-[#6366f1]/10 rounded-xl flex items-center justify-center shrink-0">
                    <Building2 className="w-6 h-6 text-[#3b82f6]" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-medium text-foreground truncate">{account.bankName}</h3>
                      <span className={`flex items-center gap-1 text-xs ${status.color}`}>
                        <StatusIcon className="w-3 h-3" />
                        {status.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-sm text-muted-foreground">
                      <span>{account.accountType} &bull; {account.accountNumberMasked}</span>
                      {account.upiId && (
                        <>
                          <span className="text-muted-foreground/40">&bull;</span>
                          <span className="flex items-center gap-1">
                            <Smartphone className="w-3 h-3" />
                            {account.upiId}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0 hidden sm:block">
                    {account.balance != null && (
                      <p className="text-lg font-semibold text-foreground">
                        {formatCurrency(account.balance, { maximumFractionDigits: 0 })}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Synced {timeAgo(account.lastSyncedAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {account.status === 'active' && (
                      <button
                        onClick={() => handleSync(account.id)}
                        disabled={syncingId === account.id}
                        className="p-2 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors disabled:opacity-50"
                        title="Sync now"
                      >
                        <RefreshCw
                          className={`w-4 h-4 ${syncingId === account.id ? 'animate-spin' : ''}`}
                        />
                      </button>
                    )}
                    {account.status !== 'revoked' && (
                      <button
                        onClick={() => handleUnlink(account.id)}
                        className={`p-2 rounded-lg border transition-colors ${
                          unlinkConfirm === account.id
                            ? 'border-[#f43f5e]/50 bg-[#f43f5e]/10 text-[#f43f5e]'
                            : 'border-border text-muted-foreground hover:text-[#f43f5e] hover:border-[#f43f5e]/30'
                        }`}
                        title={unlinkConfirm === account.id ? 'Click again to confirm' : 'Unlink account'}
                      >
                        <Unlink className="w-4 h-4" />
                      </button>
                    )}
                    {account.status === 'active' && (
                      <button
                        onClick={() => toggleExpand(account.id)}
                        className="p-2 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                        title="View passbook"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Pending consent banner */}
                {account.status === 'pending_consent' && (
                  <div className="mx-5 mb-4 p-3 bg-[#f59e0b]/5 border border-[#f59e0b]/20 rounded-xl">
                    <p className="text-xs text-[#f59e0b]">
                      Waiting for bank consent approval. Please check your bank&apos;s AA app or
                      complete the approval process.
                    </p>
                  </div>
                )}

                {/* Expanded Passbook */}
                {isExpanded && (
                  <div className="border-t border-border">
                    <div className="p-4 flex items-center gap-3 border-b border-border/50">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <input
                          type="text"
                          value={txnSearch}
                          onChange={(e) => setTxnSearch(e.target.value)}
                          placeholder="Search transactions..."
                          className="w-full pl-9 pr-4 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-[#3b82f6]/50"
                        />
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {filteredTxns.length}
                        {txnTotals[account.id] && txnTotals[account.id] > filteredTxns.length
                          ? ` of ${txnTotals[account.id]}`
                          : ''}{' '}
                        transactions
                      </span>
                    </div>

                    {txnLoading === account.id ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="w-5 h-5 text-[#3b82f6] animate-spin" />
                      </div>
                    ) : filteredTxns.length === 0 ? (
                      <div className="py-8 text-center text-sm text-muted-foreground">
                        No transactions found.
                      </div>
                    ) : (
                      <div className="max-h-[400px] overflow-y-auto">
                        {filteredTxns.map((tx) => (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between px-5 py-3 hover:bg-muted/30 transition-colors border-b border-border/30 last:border-0"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                  tx.type === 'income' ? 'bg-[#10b981]/10' : 'bg-[#f43f5e]/10'
                                }`}
                              >
                                {tx.type === 'income' ? (
                                  <TrendingUp className="w-4 h-4 text-[#10b981]" />
                                ) : (
                                  <TrendingDown className="w-4 h-4 text-[#f43f5e]" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">
                                  {tx.description}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-xs text-muted-foreground">{tx.category}</span>
                                  <span className="text-xs text-muted-foreground/40">&bull;</span>
                                  <span className="text-xs text-muted-foreground">{tx.date}</span>
                                  {tx.bankRef && (
                                    <>
                                      <span className="text-xs text-muted-foreground/40">&bull;</span>
                                      <span className="text-xs text-muted-foreground/60 font-mono truncate max-w-[120px]">
                                        {tx.bankRef}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div
                              className={`font-semibold text-sm shrink-0 ${
                                tx.type === 'income' ? 'text-[#10b981]' : 'text-[#f43f5e]'
                              }`}
                            >
                              {tx.type === 'income' ? '+' : '-'}
                              {formatCurrency(tx.amount, { maximumFractionDigits: 2 })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-overlay backdrop-blur-sm"
            onClick={() => setShowImportModal(false)}
          />
          <div className="relative bg-card border border-border rounded-2xl shadow-2xl w-full max-w-lg p-6 animate-fade-in-up">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-foreground">Import Transactions</h2>
              <button
                onClick={() => setShowImportModal(false)}
                className="p-1 rounded-lg text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 mb-5 bg-muted/30 rounded-xl p-1">
              <button
                onClick={() => { setImportTab('pdf'); setImportResult(null); setImportError(null); }}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  importTab === 'pdf'
                    ? 'bg-card text-foreground shadow-sm border border-border'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <FileText className="w-4 h-4" />
                PDF Statement
              </button>
              <button
                onClick={() => { setImportTab('sms'); setImportResult(null); setImportError(null); }}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  importTab === 'sms'
                    ? 'bg-card text-foreground shadow-sm border border-border'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <MessageSquareText className="w-4 h-4" />
                Bank SMS
              </button>
            </div>

            {/* PDF Tab */}
            {importTab === 'pdf' && (
              <div className="space-y-4">
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                    dragActive
                      ? 'border-[#3b82f6] bg-[#3b82f6]/5'
                      : 'border-border hover:border-[#3b82f6]/50 hover:bg-muted/20'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handleStatementUpload(e.target.files?.[0] ?? null)}
                  />
                  <Upload className={`w-8 h-8 mx-auto mb-3 ${dragActive ? 'text-[#3b82f6]' : 'text-muted-foreground'}`} />
                  <p className="text-sm font-medium text-foreground mb-1">
                    Drop your bank statement here
                  </p>
                  <p className="text-xs text-muted-foreground">
                    PDF, JPEG, or PNG — download from your net banking portal
                  </p>
                </div>
                <div className="bg-[#3b82f6]/5 border border-[#3b82f6]/20 rounded-xl p-3">
                  <p className="text-xs text-muted-foreground">
                    AI extracts every transaction from your statement. Supports all major Indian
                    banks. Your file is processed in memory and never stored on disk.
                  </p>
                </div>
              </div>
            )}

            {/* SMS Tab */}
            {importTab === 'sms' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">
                    Paste bank SMS messages
                  </label>
                  <textarea
                    value={smsText}
                    onChange={(e) => setSmsText(e.target.value)}
                    rows={8}
                    placeholder={`Paste your bank SMS messages here, separated by blank lines. Example:\n\nSBI: Rs.500.00 debited from A/c XX1234 on 15-04-26. UPI/412345678. Avl Bal Rs.25,430.50\n\nHDFC Bank: Rs.1,200.00 credited to A/c XX5678 on 14-04-26. NEFT Ref 123456. Bal: Rs.45,000.00`}
                    className="w-full px-4 py-3 bg-background border border-border rounded-xl text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-[#3b82f6]/50 transition-colors resize-none font-mono"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Supports SBI, HDFC, ICICI, Axis, Kotak, PNB, BOB, Canara, IndusInd, Yes Bank, Federal Bank
                  </p>
                </div>
                <button
                  onClick={handleSmsImport}
                  disabled={importLoading || !smsText.trim()}
                  className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#3b82f6] to-[#6366f1] text-white rounded-xl font-medium shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {importLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Parsing...
                    </>
                  ) : (
                    <>
                      <MessageSquareText className="w-4 h-4" />
                      Import SMS Transactions
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Loading */}
            {importLoading && importTab === 'pdf' && (
              <div className="flex items-center justify-center gap-3 py-4 mt-4">
                <Loader2 className="w-5 h-5 text-[#3b82f6] animate-spin" />
                <span className="text-sm text-muted-foreground">Parsing statement with AI...</span>
              </div>
            )}

            {/* Error */}
            {importError && (
              <div className="mt-4 rounded-xl p-3 text-sm bg-[#f43f5e]/10 text-[#f43f5e] border border-[#f43f5e]/20">
                {importError}
              </div>
            )}

            {/* Result */}
            {importResult && (
              <div className="mt-4 rounded-xl p-4 bg-[#10b981]/10 border border-[#10b981]/20 space-y-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#10b981]" />
                  <span className="text-sm font-medium text-[#10b981]">
                    {importResult.imported} transactions imported
                  </span>
                </div>
                <div className="text-xs text-muted-foreground space-y-1">
                  {importResult.bankName && (
                    <p>Bank: <span className="text-foreground">{importResult.bankName}</span></p>
                  )}
                  {importResult.accountNumberMasked && (
                    <p>Account: <span className="text-foreground">{importResult.accountNumberMasked}</span></p>
                  )}
                  <p>
                    Total parsed: {importResult.total} &bull; Imported: {importResult.imported} &bull; Skipped (duplicates): {importResult.skipped}
                  </p>
                  {importResult.closingBalance != null && (
                    <p>Closing balance: <span className="text-foreground font-medium">{formatCurrency(importResult.closingBalance)}</span></p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Link Account Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-overlay backdrop-blur-sm"
            onClick={() => setShowLinkModal(false)}
          />
          <div className="relative bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md p-6 animate-fade-in-up">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-foreground">Link Bank Account</h2>
              <button
                onClick={() => setShowLinkModal(false)}
                className="p-1 rounded-lg text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Bank</label>
                <select
                  value={linkBank}
                  onChange={(e) => setLinkBank(e.target.value)}
                  className="w-full px-4 py-2.5 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:border-[#3b82f6]/50 transition-colors"
                >
                  {supportedBanks.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">
                  UPI ID{' '}
                  <span className="text-muted-foreground font-normal">
                    ({isRealProvider ? 'required' : 'optional'})
                  </span>
                </label>
                <input
                  type="text"
                  value={linkUpi}
                  onChange={(e) => validateUpi(e.target.value)}
                  placeholder="yourname@bankhandle"
                  className={`w-full px-4 py-2.5 bg-background border rounded-xl text-foreground placeholder:text-muted-foreground/60 focus:outline-none transition-colors ${
                    linkUpiError
                      ? 'border-[#f43f5e]/50 focus:border-[#f43f5e]/70'
                      : 'border-border focus:border-[#3b82f6]/50'
                  }`}
                />
                {linkUpiError ? (
                  <p className="text-xs text-[#f43f5e] mt-1">{linkUpiError}</p>
                ) : (
                  <p className="text-xs text-muted-foreground mt-1">
                    {isRealProvider
                      ? 'Your VUA (Virtual User Address) used with your bank\'s Account Aggregator.'
                      : 'Enter your UPI ID to track UPI payments made from this account.'}
                  </p>
                )}
              </div>

              <div className="bg-[#3b82f6]/5 border border-[#3b82f6]/20 rounded-xl p-3 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#3b82f6] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-muted-foreground">
                    {isRealProvider ? (
                      <>
                        Connected via India&apos;s <strong>Account Aggregator</strong> framework (RBI-regulated).
                        You will be redirected to your bank to approve read-only access. We never
                        store your credentials or initiate payments.
                      </>
                    ) : (
                      <>
                        Running in <strong>demo mode</strong> with simulated bank data. Configure{' '}
                        <code className="text-[10px] bg-muted/50 px-1 rounded">SETU_CLIENT_ID</code>{' '}
                        and{' '}
                        <code className="text-[10px] bg-muted/50 px-1 rounded">SETU_CLIENT_SECRET</code>{' '}
                        for real bank connections.
                      </>
                    )}
                  </p>
                </div>
              </div>

              {linkResult && (
                <div
                  className={`rounded-xl p-3 text-sm ${
                    linkResult.startsWith('Error')
                      ? 'bg-[#f43f5e]/10 text-[#f43f5e] border border-[#f43f5e]/20'
                      : 'bg-[#10b981]/10 text-[#10b981] border border-[#10b981]/20'
                  }`}
                >
                  {linkResult}
                </div>
              )}

              <button
                onClick={handleLink}
                disabled={
                  linkLoading ||
                  !linkBank ||
                  !!linkUpiError ||
                  (isRealProvider && !linkUpi)
                }
                className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#3b82f6] to-[#6366f1] text-white rounded-xl font-medium shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {linkLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isRealProvider ? 'Initiating Consent...' : 'Connecting...'}
                  </>
                ) : isRealProvider ? (
                  <>
                    <ExternalLink className="w-4 h-4" />
                    Approve &amp; Connect
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4" />
                    Connect &amp; Sync
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
