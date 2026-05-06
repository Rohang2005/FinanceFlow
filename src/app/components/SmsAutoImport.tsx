import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  Info,
  Key,
  Loader2,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, API_BASE_URL } from '@/app/api/client';

const FDROID_URL = 'https://f-droid.org/packages/tech.bogomolov.incomingsmsgateway';
const GITHUB_URL = 'https://github.com/bogkonstantin/android_income_sms_gateway_webhook/releases';
const MACRODROID_URL = 'https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid';

const SUPPORTED_BANKS = [
  'State Bank of India (SBI)',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Punjab National Bank',
  'Bank of Baroda',
  'Canara Bank',
  'IndusInd Bank',
  'Yes Bank',
  'Federal Bank',
];

type ProfileResponse = {
  smsWebhookKey?: string | null;
};

export function SmsAutoImport() {
  const navigate = useNavigate();

  const [smsKey, setSmsKey] = useState<string | null>(null);
  const [smsKeyVisible, setSmsKeyVisible] = useState(false);
  const [smsKeyCopied, setSmsKeyCopied] = useState(false);
  const [webhookUrlCopied, setWebhookUrlCopied] = useState(false);
  const [smsKeyLoading, setSmsKeyLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedStep, setExpandedStep] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const profile = await api<ProfileResponse>('/me');
        if (!cancelled) setSmsKey(profile.smsWebhookKey ?? null);
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? 'Failed to load profile');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const webhookUrl = smsKey
    ? `${API_BASE_URL}/accounts/sms-auto?key=${smsKey}`
    : null;

  const generateSmsKey = useCallback(async () => {
    setSmsKeyLoading(true);
    setError(null);
    try {
      const res = await api<{ smsWebhookKey: string }>('/me/sms-key', { method: 'POST' });
      setSmsKey(res.smsWebhookKey);
      setSmsKeyVisible(true);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to generate key');
    } finally {
      setSmsKeyLoading(false);
    }
  }, []);

  const revokeSmsKey = useCallback(async () => {
    setSmsKeyLoading(true);
    setError(null);
    try {
      await api<void>('/me/sms-key', { method: 'DELETE' });
      setSmsKey(null);
      setSmsKeyVisible(false);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to revoke key');
    } finally {
      setSmsKeyLoading(false);
    }
  }, []);

  const copyText = useCallback(async (text: string, which: 'key' | 'url') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'key') {
        setSmsKeyCopied(true);
        setTimeout(() => setSmsKeyCopied(false), 2000);
      } else {
        setWebhookUrlCopied(true);
        setTimeout(() => setWebhookUrlCopied(false), 2000);
      }
    } catch { /* clipboard unavailable */ }
  }, []);

  const toggleStep = (step: number) =>
    setExpandedStep(expandedStep === step ? null : step);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 text-[#f59e0b] animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-8 animate-fade-in-up max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-2">
        <button
          onClick={() => navigate(-1)}
          className="p-2 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-3xl text-foreground flex items-center gap-3">
            SMS Auto-Import
            <Zap className="w-7 h-7 text-[#f59e0b]" />
          </h1>
        </div>
      </div>
      <p className="text-muted-foreground mb-8 ml-12">
        Automatically capture every bank SMS from your phone and turn it into a transaction — completely free.
      </p>

      {error && (
        <div className="mb-6 bg-card border border-[#f43f5e]/30 rounded-2xl p-4 text-sm text-[#f43f5e]">
          {error}
        </div>
      )}

      {/* How it Works */}
      <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 mb-6">
        <h2 className="text-lg font-medium text-foreground mb-4 flex items-center gap-2">
          <Info className="w-5 h-5 text-[#3b82f6]" />
          How It Works
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[
            { num: '1', title: 'Generate Key', desc: 'Create a personal API key from this page' },
            { num: '2', title: 'Install App', desc: 'Get a free SMS forwarder app on your phone' },
            { num: '3', title: 'Paste URL', desc: 'Configure the app with your webhook URL' },
            { num: '4', title: 'Done!', desc: 'Bank SMS auto-imports as transactions' },
          ].map((s) => (
            <div key={s.num} className="flex flex-col items-center text-center p-4 rounded-xl bg-muted/20">
              <div className="w-10 h-10 bg-gradient-to-br from-[#f59e0b] to-[#f97316] rounded-full flex items-center justify-center text-white font-bold mb-3">
                {s.num}
              </div>
              <p className="text-sm font-medium text-foreground mb-1">{s.title}</p>
              <p className="text-xs text-muted-foreground">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Step 1: API Key */}
      <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 mb-6">
        <h2 className="text-lg font-medium text-foreground mb-1 flex items-center gap-2">
          <Key className="w-5 h-5 text-[#f59e0b]" />
          Step 1 — Your API Key
        </h2>
        <p className="text-sm text-muted-foreground mb-5">
          This key authenticates your phone&apos;s SMS forwarder with FinanceFlow. Keep it private.
        </p>

        {!smsKey ? (
          <button
            onClick={generateSmsKey}
            disabled={smsKeyLoading}
            className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white rounded-xl font-medium shadow-lg shadow-orange-500/20 hover:shadow-orange-500/30 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
          >
            {smsKeyLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Key className="w-4 h-4" />
            )}
            Generate API Key
          </button>
        ) : (
          <div className="space-y-4">
            {/* Webhook URL */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5 uppercase tracking-wider">
                Webhook URL
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 px-4 py-3 bg-background border border-border rounded-xl text-sm font-mono text-foreground truncate select-all">
                  {webhookUrl}
                </div>
                <button
                  onClick={() => webhookUrl && copyText(webhookUrl, 'url')}
                  className="p-3 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors shrink-0"
                  title="Copy URL"
                >
                  {webhookUrlCopied ? (
                    <Check className="w-5 h-5 text-[#10b981]" />
                  ) : (
                    <ClipboardCopy className="w-5 h-5" />
                  )}
                </button>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">
                Copy this URL and paste it in the SMS forwarder app (Step 2 below).
              </p>
            </div>

            {/* API Key */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5 uppercase tracking-wider">
                API Key
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 px-4 py-3 bg-background border border-border rounded-xl text-sm font-mono text-foreground truncate select-all">
                  {smsKeyVisible ? smsKey : `${'•'.repeat(8)}...${smsKey.slice(-6)}`}
                </div>
                <button
                  onClick={() => setSmsKeyVisible(!smsKeyVisible)}
                  className="p-3 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors shrink-0"
                  title={smsKeyVisible ? 'Hide' : 'Show'}
                >
                  {smsKeyVisible ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
                <button
                  onClick={() => copyText(smsKey, 'key')}
                  className="p-3 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors shrink-0"
                  title="Copy key"
                >
                  {smsKeyCopied ? (
                    <Check className="w-5 h-5 text-[#10b981]" />
                  ) : (
                    <ClipboardCopy className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            {/* Key Actions */}
            <div className="flex items-center gap-3 pt-1">
              <button
                onClick={generateSmsKey}
                disabled={smsKeyLoading}
                className="flex items-center gap-2 px-4 py-2 border border-border rounded-xl text-sm text-foreground hover:bg-muted/50 transition-all disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${smsKeyLoading ? 'animate-spin' : ''}`} />
                Regenerate Key
              </button>
              <button
                onClick={revokeSmsKey}
                disabled={smsKeyLoading}
                className="flex items-center gap-2 px-4 py-2 border border-[#f43f5e]/30 rounded-xl text-sm text-[#f43f5e] hover:bg-[#f43f5e]/5 transition-all disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Revoke Key
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Step 2: Install App */}
      <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 mb-6">
        <h2 className="text-lg font-medium text-foreground mb-1 flex items-center gap-2">
          <Download className="w-5 h-5 text-[#3b82f6]" />
          Step 2 — Install an SMS Forwarder
        </h2>
        <p className="text-sm text-muted-foreground mb-5">
          Choose one of these free Android apps that will forward bank SMS to FinanceFlow.
        </p>

        <div className="space-y-4">
          {/* App 1 - SMS to URL Forwarder */}
          <div className="border border-border rounded-xl overflow-hidden">
            <button
              onClick={() => toggleStep(1)}
              className="w-full flex items-center gap-4 p-5 text-left hover:bg-muted/20 transition-colors"
            >
              <div className="w-12 h-12 bg-gradient-to-br from-[#3b82f6] to-[#2563eb] rounded-xl flex items-center justify-center shrink-0 shadow-sm">
                <MessageSquareText className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <h3 className="font-medium text-foreground">SMS to URL Forwarder</h3>
                  <span className="text-[10px] px-2 py-0.5 bg-[#10b981]/10 text-[#10b981] rounded-full font-medium">
                    Recommended
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Free &amp; open-source. No account needed. Available on F-Droid &amp; GitHub.
                </p>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-muted-foreground shrink-0 transition-transform ${
                  expandedStep === 1 ? 'rotate-180' : ''
                }`}
              />
            </button>

            {expandedStep === 1 && (
              <div className="px-5 pb-5 space-y-5">
                {/* Download links */}
                <div className="flex flex-wrap gap-3">
                  <a
                    href={FDROID_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#3b82f6] text-white rounded-xl text-sm font-medium hover:bg-[#2563eb] transition-colors shadow-sm"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Download from F-Droid
                  </a>
                  <a
                    href={GITHUB_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 border border-border text-foreground rounded-xl text-sm font-medium hover:bg-muted/50 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    GitHub Releases (APK)
                  </a>
                </div>

                {/* Step-by-step */}
                <div className="space-y-4">
                  <h4 className="text-sm font-medium text-foreground">Setup Instructions</h4>

                  <div className="space-y-3">
                    <div className="flex gap-3">
                      <div className="w-7 h-7 bg-[#3b82f6]/10 text-[#3b82f6] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        1
                      </div>
                      <div>
                        <p className="text-sm text-foreground font-medium">Install the app</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Download from F-Droid or grab the APK from GitHub. Grant SMS permission when prompted.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <div className="w-7 h-7 bg-[#3b82f6]/10 text-[#3b82f6] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        2
                      </div>
                      <div>
                        <p className="text-sm text-foreground font-medium">Paste your Webhook URL</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Open the app and paste the <strong>Webhook URL</strong> from Step 1 above into the
                          &quot;Server URL&quot; field.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <div className="w-7 h-7 bg-[#3b82f6]/10 text-[#3b82f6] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        3
                      </div>
                      <div>
                        <p className="text-sm text-foreground font-medium">Set sender filter (optional)</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          To only forward bank SMS, add sender filters. Common bank SMS senders:
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {['AD-SBIINB', 'VM-HDFCBK', 'AD-ICICIB', 'VM-AXISBK', 'AD-KOTAKB'].map((s) => (
                            <code
                              key={s}
                              className="text-[11px] bg-muted/50 px-2 py-0.5 rounded-md text-foreground border border-border"
                            >
                              {s}
                            </code>
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1.5">
                          Or use <code className="bg-muted/50 px-1 rounded text-[11px]">*</code> to forward all SMS
                          (non-bank messages will be safely ignored by FinanceFlow).
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <div className="w-7 h-7 bg-[#3b82f6]/10 text-[#3b82f6] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        4
                      </div>
                      <div>
                        <p className="text-sm text-foreground font-medium">Tap &quot;Start&quot;</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          The app runs in the background. Every incoming bank SMS will be forwarded to FinanceFlow
                          and auto-parsed into a transaction. Use the &quot;Test&quot; button in the app to verify.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* App features */}
                <div className="bg-muted/20 rounded-xl p-4">
                  <p className="text-xs font-medium text-foreground/80 mb-2">App Features</p>
                  <ul className="text-xs text-muted-foreground space-y-1">
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#10b981] shrink-0 mt-0.5" />
                      Fully open-source — no accounts, no tracking, no ads
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#10b981] shrink-0 mt-0.5" />
                      Auto-retries up to 10 times if network is down
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#10b981] shrink-0 mt-0.5" />
                      Runs silently in the background, starts on boot
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#10b981] shrink-0 mt-0.5" />
                      Built-in test message and error log viewer
                    </li>
                  </ul>
                </div>
              </div>
            )}
          </div>

          {/* App 2 - MacroDroid */}
          <div className="border border-border rounded-xl overflow-hidden">
            <button
              onClick={() => toggleStep(2)}
              className="w-full flex items-center gap-4 p-5 text-left hover:bg-muted/20 transition-colors"
            >
              <div className="w-12 h-12 bg-gradient-to-br from-[#6366f1] to-[#8b5cf6] rounded-xl flex items-center justify-center shrink-0 shadow-sm">
                <Smartphone className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <h3 className="font-medium text-foreground">MacroDroid</h3>
                  <span className="text-[10px] px-2 py-0.5 bg-muted/50 text-muted-foreground rounded-full font-medium border border-border">
                    Alternative
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Free on Google Play (up to 5 macros). More flexible automation.
                </p>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-muted-foreground shrink-0 transition-transform ${
                  expandedStep === 2 ? 'rotate-180' : ''
                }`}
              />
            </button>

            {expandedStep === 2 && (
              <div className="px-5 pb-5 space-y-5">
                <a
                  href={MACRODROID_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#6366f1] text-white rounded-xl text-sm font-medium hover:bg-[#4f46e5] transition-colors shadow-sm"
                >
                  <ExternalLink className="w-4 h-4" />
                  Download from Google Play
                </a>

                <div className="space-y-3">
                  <h4 className="text-sm font-medium text-foreground">Setup Instructions</h4>

                  <div className="flex gap-3">
                    <div className="w-7 h-7 bg-[#6366f1]/10 text-[#6366f1] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      1
                    </div>
                    <div>
                      <p className="text-sm text-foreground font-medium">Install MacroDroid</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Download from the Play Store link above. The free version supports up to 5 macros.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <div className="w-7 h-7 bg-[#6366f1]/10 text-[#6366f1] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      2
                    </div>
                    <div>
                      <p className="text-sm text-foreground font-medium">Create a new Macro</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Tap the <strong>+</strong> button to create a new macro. Name it something
                        like &quot;Bank SMS to FinanceFlow&quot;.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <div className="w-7 h-7 bg-[#6366f1]/10 text-[#6366f1] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      3
                    </div>
                    <div>
                      <p className="text-sm text-foreground font-medium">Add Trigger: &quot;SMS Received&quot;</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Go to Triggers &rarr; Phone/SMS &rarr; SMS Received.
                        Optionally filter by sender (bank SMS senders) or leave it as &quot;Any&quot;.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <div className="w-7 h-7 bg-[#6366f1]/10 text-[#6366f1] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      4
                    </div>
                    <div>
                      <p className="text-sm text-foreground font-medium">Add Action: &quot;HTTP Request&quot;</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Go to Actions &rarr; Connectivity &rarr; HTTP Request. Configure:
                      </p>
                      <div className="mt-2 bg-muted/30 rounded-lg p-3 space-y-2">
                        <div className="flex items-start gap-2 text-xs">
                          <span className="text-muted-foreground shrink-0 w-16 font-medium">Method:</span>
                          <code className="text-foreground bg-muted/50 px-1.5 rounded">POST</code>
                        </div>
                        <div className="flex items-start gap-2 text-xs">
                          <span className="text-muted-foreground shrink-0 w-16 font-medium">URL:</span>
                          <span className="text-foreground font-mono text-[11px] break-all">
                            Your Webhook URL from Step 1
                          </span>
                        </div>
                        <div className="flex items-start gap-2 text-xs">
                          <span className="text-muted-foreground shrink-0 w-16 font-medium">Header:</span>
                          <code className="text-foreground bg-muted/50 px-1.5 rounded text-[11px]">
                            Content-Type: application/json
                          </code>
                        </div>
                        <div className="flex items-start gap-2 text-xs">
                          <span className="text-muted-foreground shrink-0 w-16 font-medium">Body:</span>
                          <code className="text-foreground bg-muted/50 px-1.5 rounded text-[11px] break-all">
                            {'{"text":"[sms_text]","from":"[sms_number]"}'}
                          </code>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1.5">
                        Replace <code className="bg-muted/50 px-1 rounded text-[10px]">[sms_text]</code> and{' '}
                        <code className="bg-muted/50 px-1 rounded text-[10px]">[sms_number]</code> with
                        MacroDroid&apos;s built-in SMS variables (use the magic wand button).
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <div className="w-7 h-7 bg-[#6366f1]/10 text-[#6366f1] rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      5
                    </div>
                    <div>
                      <p className="text-sm text-foreground font-medium">Save &amp; Enable</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Save the macro and make sure it&apos;s enabled. Test it by sending yourself a sample
                        bank SMS format.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Supported Banks */}
      <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 mb-6">
        <h2 className="text-lg font-medium text-foreground mb-4 flex items-center gap-2">
          <MessageSquareText className="w-5 h-5 text-[#10b981]" />
          Supported Banks
        </h2>
        <p className="text-sm text-muted-foreground mb-4">
          FinanceFlow auto-recognizes SMS from these banks. Other banks with standard debit/credit format also work.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {SUPPORTED_BANKS.map((bank) => (
            <div
              key={bank}
              className="flex items-center gap-2 px-3 py-2.5 bg-muted/20 rounded-xl text-sm text-foreground"
            >
              <Check className="w-3.5 h-3.5 text-[#10b981] shrink-0" />
              <span className="truncate">{bank}</span>
            </div>
          ))}
          <div className="flex items-center gap-2 px-3 py-2.5 bg-[#f59e0b]/5 border border-[#f59e0b]/20 rounded-xl text-sm text-[#f59e0b]">
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">+ any standard format</span>
          </div>
        </div>
      </div>

      {/* Privacy & Security */}
      <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6 mb-6">
        <h2 className="text-lg font-medium text-foreground mb-4 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#3b82f6]" />
          Privacy &amp; Security
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              title: 'SMS never stored raw',
              desc: 'The SMS text is parsed in memory. Only the extracted transaction (amount, type, date) is saved.',
            },
            {
              title: 'API key is personal',
              desc: 'Your key is unique to your account. Regenerate or revoke it at any time from this page.',
            },
            {
              title: 'Rate limited',
              desc: 'The endpoint accepts up to 30 messages per minute to prevent abuse.',
            },
            {
              title: 'Non-bank SMS ignored',
              desc: 'If the SMS is not a bank transaction (promo, OTP, etc.), it is silently discarded.',
            },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3 p-4 bg-muted/20 rounded-xl">
              <ShieldCheck className="w-4 h-4 text-[#3b82f6] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">{item.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* FAQ */}
      <div className="bg-card border border-border rounded-2xl shadow-lg shadow-black/10 p-6">
        <h2 className="text-lg font-medium text-foreground mb-4">Frequently Asked Questions</h2>
        <div className="space-y-4">
          {[
            {
              q: 'Does this work on iPhone?',
              a: 'iOS does not allow apps to read or forward SMS. This feature is Android-only. For iOS, use the PDF statement import or manual SMS paste on the Bank Accounts page.',
            },
            {
              q: 'Will it drain my battery?',
              a: 'No. Both recommended apps run a lightweight background service that only activates when an SMS arrives. Battery impact is negligible.',
            },
            {
              q: 'What if I\'m offline when an SMS arrives?',
              a: 'SMS to URL Forwarder queues failed messages and auto-retries up to 10 times with exponential backoff. Once you\'re back online, it catches up.',
            },
            {
              q: 'Can I stop it later?',
              a: 'Yes — either disable/uninstall the forwarder app on your phone, or click "Revoke Key" above to deactivate the endpoint server-side.',
            },
            {
              q: 'Why not connect directly to GPay/Paytm/PhonePe?',
              a: 'These apps do not provide any API for third-party consumer apps to read transaction history. The bank SMS approach captures the same data since your bank sends an SMS for every UPI transaction.',
            },
          ].map((faq) => (
            <div key={faq.q} className="border-b border-border/50 pb-4 last:border-0 last:pb-0">
              <p className="text-sm font-medium text-foreground mb-1">{faq.q}</p>
              <p className="text-xs text-muted-foreground">{faq.a}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
