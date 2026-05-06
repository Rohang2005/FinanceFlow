import { useState, useCallback } from 'react';
import { Calendar, FileText, Tag, CheckCircle, ScanLine, Loader2, Upload, Receipt } from 'lucide-react';
import { api, scanReceipt } from '@/app/api/client';
import { useNavigate } from 'react-router-dom';
import { useCurrency } from '@/app/currency-context';
import { getCurrencySymbol } from '@/app/currency';
import { formatLocalDate } from '@/app/lib/date';

function todayIso() {
  return formatLocalDate(new Date());
}

const EXPENSE_CATEGORIES = [
  'Housing',
  'Food & Dining',
  'Transportation',
  'Entertainment',
  'Healthcare',
  'Shopping',
  'Utilities',
  'Other',
] as const;

const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Investment', 'Gift', 'Other'] as const;

function pickCategory(raw: string, type: 'income' | 'expense'): string {
  const list = type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const t = raw.trim();
  if (list.includes(t as (typeof list)[number])) return t;
  return 'Other';
}

export function AddTransaction() {
  const { currency } = useCurrency();
  const [transactionType, setTransactionType] = useState<'income' | 'expense'>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState(todayIso());
  const [description, setDescription] = useState('');
  const [recurring, setRecurring] = useState(false);

  const [loading, setLoading] = useState(false);
  const [scanLoading, setScanLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [scanHint, setScanHint] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const navigate = useNavigate();

  const applyScanPreview = (preview: {
    type: 'income' | 'expense';
    category: string;
    amount: number;
    date: string;
    description: string;
  }) => {
    setTransactionType(preview.type);
    setAmount(preview.amount > 0 ? String(preview.amount) : '');
    setCategory(pickCategory(preview.category, preview.type));
    setDate(preview.date.slice(0, 10));
    setDescription(preview.description || '');
    setScanHint(
      preview.amount > 0
        ? 'Receipt scanned with AI — review the fields, then save.'
        : 'Receipt scanned — total was unclear; please enter the amount.',
    );
  };

  const handleScanFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setSuccess(null);
    setScanHint(null);
    try {
      setScanLoading(true);
      const res = await scanReceipt(file, { dryRun: true });
      if (res.dryRun && res.preview) applyScanPreview(res.preview);
    } catch (e: unknown) {
      setError((e as Error)?.message ?? 'Could not read this receipt.');
    } finally {
      setScanLoading(false);
    }
  };

  const handleScanAndSave = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setSuccess(null);
    setScanHint(null);
    try {
      setScanLoading(true);
      const res = await scanReceipt(file, { dryRun: false });
      if ('id' in res && res.preview) {
        setSuccess('Transaction saved from receipt.');
        navigate('/dashboard', { replace: true });
      }
    } catch (e: unknown) {
      setError((e as Error)?.message ?? 'Could not save from receipt.');
    } finally {
      setScanLoading(false);
    }
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) {
      void handleScanFile(e.dataTransfer.files[0]);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setScanHint(null);

    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) {
      setError('Please enter a valid amount.');
      return;
    }
    if (!category) {
      setError('Please select a category.');
      return;
    }
    if (!date) {
      setError('Please select a date.');
      return;
    }

    try {
      setLoading(true);
      await api<{ id: string }>('/transactions', {
        method: 'POST',
        json: {
          type: transactionType,
          category,
          amount: n,
          date,
          description: description.trim() || null,
          recurring,
        },
      });
      setSuccess('Transaction added.');
      navigate('/dashboard', { replace: true });
    } catch (e: unknown) {
      setError((e as Error)?.message ?? 'Failed to add transaction.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 animate-fade-in-up">
      <div className="mb-8">
        <h1 className="text-3xl mb-1 text-foreground">Add Transaction</h1>
        <p className="text-muted-foreground">Record a new income or expense transaction.</p>
      </div>

      <div className="max-w-2xl mx-auto space-y-6">
        {/* Receipt Upload Zone */}
        <div
          className={`relative bg-card border-2 border-dashed rounded-2xl p-8 shadow-lg shadow-black/10 transition-all duration-200 animate-fade-in-up stagger-1 ${
            dragActive
              ? 'border-[#3b82f6] bg-[#3b82f6]/5'
              : scanLoading
                ? 'border-[#6366f1]/40'
                : 'border-border hover:border-border'
          }`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          {scanLoading ? (
            <div className="flex flex-col items-center justify-center py-4">
              <div className="w-16 h-16 bg-gradient-to-br from-[#3b82f6]/20 to-[#6366f1]/20 rounded-2xl flex items-center justify-center mb-4">
                <Loader2 className="w-8 h-8 text-[#3b82f6] animate-spin" />
              </div>
              <p className="text-foreground font-medium mb-1">Analyzing with AI...</p>
              <p className="text-sm text-muted-foreground">Gemini Vision is extracting receipt data</p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center">
              <div className="w-16 h-16 bg-gradient-to-br from-[#3b82f6]/10 to-[#6366f1]/10 rounded-2xl flex items-center justify-center mb-4">
                <Receipt className="w-8 h-8 text-[#3b82f6]" />
              </div>
              <p className="text-foreground font-medium mb-1">Scan a receipt</p>
              <p className="text-sm text-muted-foreground text-center mb-5 max-w-sm">
                Drag & drop a receipt image here, or click below to upload. AI will extract the data automatically.
              </p>
              <div className="flex flex-wrap gap-3 justify-center">
                <label className="inline-flex cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={scanLoading || loading}
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      void handleScanFile(f);
                      e.target.value = '';
                    }}
                  />
                  <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border bg-input-background text-sm font-medium text-foreground/80 hover:bg-muted/50 hover:text-foreground transition-all">
                    <Upload className="w-4 h-4" />
                    Autofill form
                  </span>
                </label>
                <label className="inline-flex cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={scanLoading || loading}
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      void handleScanAndSave(f);
                      e.target.value = '';
                    }}
                  />
                  <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#3b82f6] to-[#6366f1] text-sm font-medium text-white hover:scale-[1.02] active:scale-[0.98] transition-all shadow-lg shadow-blue-500/20">
                    <ScanLine className="w-4 h-4" />
                    Scan & save
                  </span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Transaction Type Selector */}
        <div className="bg-card border border-border rounded-2xl p-1.5 inline-flex shadow-lg shadow-black/10">
          <button
            type="button"
            onClick={() => {
              setTransactionType('expense');
              setCategory('');
            }}
            className={`px-6 py-2.5 rounded-xl transition-all font-medium text-sm ${
              transactionType === 'expense'
                ? 'bg-[#f43f5e] text-white shadow-lg shadow-rose-500/20'
                : 'text-muted-foreground hover:text-slate-200'
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => {
              setTransactionType('income');
              setCategory('');
            }}
            className={`px-6 py-2.5 rounded-xl transition-all font-medium text-sm ${
              transactionType === 'income'
                ? 'bg-[#10b981] text-white shadow-lg shadow-emerald-500/20'
                : 'text-muted-foreground hover:text-slate-200'
            }`}
          >
            Income
          </button>
        </div>

        <div className="bg-card border border-border rounded-2xl p-8 shadow-lg shadow-black/10">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label htmlFor="amount" className="block mb-2 text-sm text-foreground/80">
                Amount
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 min-w-[1.25rem] text-center text-sm font-medium text-muted-foreground">
                  {getCurrencySymbol(currency)}
                </span>
                <input
                  id="amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-input-background rounded-xl border border-border text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40 focus:border-[#3b82f6]/40"
                />
              </div>
            </div>

            <div>
              <label htmlFor="category" className="block mb-2 text-sm text-foreground/80">
                Category
              </label>
              <div className="relative">
                <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <select
                  id="category"
                  name="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-input-background rounded-xl border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40 focus:border-[#3b82f6]/40"
                >
                  <option value="">Select a category</option>
                  {transactionType === 'expense'
                    ? EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))
                    : INCOME_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="date" className="block mb-2 text-sm text-foreground/80">
                Date
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                  id="date"
                  name="date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-input-background rounded-xl border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40 focus:border-[#3b82f6]/40"
                />
              </div>
            </div>

            <div>
              <label htmlFor="description" className="block mb-2 text-sm text-foreground/80">
                Description
              </label>
              <div className="relative">
                <FileText className="absolute left-3 top-3 w-5 h-5 text-muted-foreground" />
                <textarea
                  id="description"
                  name="description"
                  rows={4}
                  placeholder="Add a note about this transaction..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-input-background rounded-xl border border-border text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/40 focus:border-[#3b82f6]/40 resize-none"
                />
              </div>
            </div>

            <div className="bg-inner-card border border-border rounded-xl p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  name="recurring"
                  type="checkbox"
                  checked={recurring}
                  onChange={(e) => setRecurring(e.target.checked)}
                  className="w-5 h-5 mt-0.5 rounded bg-input-background border-border"
                />
                <div>
                  <p className="font-medium text-foreground">Recurring Transaction</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    This transaction repeats on a regular schedule
                  </p>
                </div>
              </label>
            </div>

            {scanHint && <p className="text-sm text-[#3b82f6]">{scanHint}</p>}
            {error && <p className="text-sm text-[#f43f5e]">{error}</p>}
            {success && <p className="text-sm text-[#10b981]">{success}</p>}

            <div className="flex gap-4 pt-4">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="flex-1 px-6 py-3 border border-border rounded-xl text-foreground/80 hover:bg-muted/50 transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || scanLoading}
                className={`flex-1 px-6 py-3 rounded-xl text-white font-medium transition-all flex items-center justify-center gap-2 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60 shadow-lg ${
                  transactionType === 'income'
                    ? 'bg-[#10b981] shadow-emerald-500/20'
                    : 'bg-[#f43f5e] shadow-rose-500/20'
                }`}
              >
                <CheckCircle className="w-5 h-5" />
                {loading ? 'Saving...' : `Add ${transactionType === 'income' ? 'Income' : 'Expense'}`}
              </button>
            </div>
          </form>
        </div>

        <div className="mt-8">
          <h3 className="text-sm mb-4 text-muted-foreground">Quick Add</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(
              [
                { label: 'Groceries', category: 'Food & Dining' as const },
                { label: 'Gas', category: 'Transportation' as const },
                { label: 'Coffee', category: 'Food & Dining' as const },
                { label: 'Lunch', category: 'Food & Dining' as const },
              ] as const
            ).map(({ label, category: cat }) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setTransactionType('expense');
                  setCategory(cat);
                  setDescription(label);
                }}
                className="bg-card border border-border rounded-xl p-4 hover:bg-muted/50 hover:border-border transition-all text-center card-hover"
              >
                <p className="text-sm text-foreground/80">{label}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
