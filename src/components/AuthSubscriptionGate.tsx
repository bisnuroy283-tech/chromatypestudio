import {
  Check,
  Clock,
  Copy,
  LogIn,
  LogOut,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  buildWhatsAppPurchaseUrl,
  getRemainingDays,
  SUBSCRIPTION_PLANS,
  SubscriptionPlanOption,
  WHATSAPP_NUMBER_DISPLAY,
} from '../firebase/userSubscriptionService';
import { StudioLang, UserSubscriptionRecord } from '../types/studio';

interface AuthGateScreenProps {
  lang: StudioLang;
  onGoogleSignIn: () => Promise<void>;
  onChangeLang: (lang: StudioLang) => void;
}

export function AuthGateScreen({ lang, onGoogleSignIn, onChangeLang }: AuthGateScreenProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'Google সাইনআপ সফল হয়নি। পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
            : 'Google sign-in failed. Allow popups and try again.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D1015] text-[#F0F4F8] flex flex-col">
      <header className="h-14 border-b border-[#21262D] px-4 sm:px-6 flex items-center justify-between">
        <span className="font-display text-lg font-bold tracking-tight text-white">
          ChromaType
        </span>
        <div className="flex items-center gap-1 rounded-lg border border-[#21262D] bg-[#141820] p-1">
          <button
            type="button"
            onClick={() => onChangeLang('bn')}
            className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium ${
              lang === 'bn' ? 'bg-[#252C38] text-white' : 'text-[#8B949E] hover:text-white'
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => onChangeLang('en')}
            className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium ${
              lang === 'en' ? 'bg-[#252C38] text-white' : 'text-[#8B949E] hover:text-white'
            }`}
          >
            EN
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-[820px] rounded-2xl border border-[#21262D] bg-[#141820] p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#21262D] pb-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FF5733]">
                <Sparkles className="h-4 w-4" />
                <span>
                  {lang === 'bn'
                    ? '৭ দিনের ফ্রি ট্রায়ালসহ শুরু করুন'
                    : 'Start with a 7-Day Free Trial'}
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {lang === 'bn'
                  ? 'Google অ্যাকাউন্ট দিয়ে সাইনআপ করুন'
                  : 'Sign up with Google to Enter'}
              </h1>
              <p className="max-w-xl text-sm text-[#8B949E]">
                {lang === 'bn'
                  ? 'যেকোনো রঙের ব্যাকগ্রাউন্ড, আইকনিক মডেল বা ব্যাকগ্রাউন্ড ছাড়াই কাস্টম টেক্সট অ্যানিমেশন ভিডিও তৈরি করতে আপনার Gmail দিয়ে লগইন করুন।'
                  : 'Sign in with your Gmail to unlock custom any-color, iconic model, or transparent animated text videos with an instant 7-day free trial.'}
              </p>
            </div>

            <button
              type="button"
              disabled={signingIn}
              onClick={handleLogin}
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2.5 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-[#0D1015] hover:bg-[#E6EDF3] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <LogIn className="h-4 w-4" />
              <span>
                {signingIn
                  ? lang === 'bn'
                    ? 'সাইন ইন হচ্ছে...'
                    : 'Signing in...'
                  : lang === 'bn'
                    ? 'Google দিয়ে এগিয়ে যান'
                    : 'Continue with Google'}
              </span>
            </button>
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
              {error}
            </p>
          )}

          {/* Trial + Monthly Plan Summary */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9DA7B3]">
              <span className="font-semibold text-white">
                {lang === 'bn'
                  ? 'ফ্রি ট্রায়াল ও মাসিক প্যাকেজসমূহ'
                  : 'Free Trial & Monthly Packages'}
              </span>
              <span className="font-mono-tabular">
                {lang === 'bn'
                  ? `পেমেন্ট WhatsApp: ${WHATSAPP_NUMBER_DISPLAY}`
                  : `Payment WhatsApp: ${WHATSAPP_NUMBER_DISPLAY}`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-emerald-500/30 bg-[#0D1015] p-4 space-y-1">
                <div className="text-xs font-semibold text-emerald-300">
                  {lang === 'bn' ? 'ফ্রি ট্রায়াল' : 'Free Trial'}
                </div>
                <div className="font-mono-tabular text-xl font-bold text-white">
                  {lang === 'bn' ? '৭ দিন ফ্রি' : '7 Days Free'}
                </div>
                <p className="text-[11px] text-[#8B949E]">
                  {lang === 'bn'
                    ? 'সাইনআপ করলেই সাথে সাথে চালু'
                    : 'Active immediately on signup'}
                </p>
              </div>

              {SUBSCRIPTION_PLANS.map((plan) => (
                <div
                  key={plan.id}
                  className="rounded-xl border border-[#21262D] bg-[#0D1015] p-4 space-y-1"
                >
                  <div className="text-xs font-semibold text-[#C9D1D9]">
                    {lang === 'bn' ? plan.labelBn : plan.labelEn}
                  </div>
                  <div className="font-mono-tabular text-xl font-bold text-white">
                    ৳{plan.priceBdt}
                  </div>
                  <p className="text-[11px] text-[#8B949E]">
                    {lang === 'bn' ? `${plan.days} দিন অ্যাক্সেস` : `${plan.days} days access`}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

interface UpgradePlanModalProps {
  lang: StudioLang;
  userEmail: string;
  profile: UserSubscriptionRecord | null;
  blocking: boolean;
  onClose?: () => void;
  onSignOut: () => Promise<void>;
}

export function UpgradePlanModal({
  lang,
  userEmail,
  profile,
  blocking,
  onClose,
  onSignOut,
}: UpgradePlanModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanOption>(SUBSCRIPTION_PLANS[0]);
  const [copied, setCopied] = useState(false);

  const remainingDays = profile ? getRemainingDays(profile.expiresAtMs) : 0;

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(WHATSAPP_NUMBER_DISPLAY);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? 'সাবস্ক্রিপশন ও WhatsApp পেমেন্ট' : 'Subscription & WhatsApp'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-[680px] rounded-2xl border border-[#28303D] bg-[#0D1015] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-[#21262D] pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5733]">
              <Clock className="h-3.5 w-3.5" />
              <span>
                {blocking
                  ? lang === 'bn'
                    ? 'আপনার ফ্রি ট্রায়াল বা মেয়াদ শেষ হয়েছে'
                    : 'Your Free Trial or Plan Has Expired'
                  : lang === 'bn'
                    ? `বর্তমান মেয়াদ বাকি: ${remainingDays} দিন`
                    : `Active Plan: ${remainingDays} days remaining`}
              </span>
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              {lang === 'bn'
                ? 'মাসিক প্ল্যান নিন ও অ্যাডমিন পারমিশন চালু করুন'
                : 'Choose a Monthly Plan'}
            </h2>
            <p className="text-xs text-[#8B949E]">
              {lang === 'bn' ? 'লগইন করা Gmail:' : 'Signed-in Gmail:'}{' '}
              <span className="font-mono-tabular text-white">{userEmail}</span>
            </p>
          </div>

          {!blocking && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#28303D] bg-[#141820] text-[#8B949E] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* 3 Plan Options */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const active = selectedPlan.id === plan.id;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setSelectedPlan(plan)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-[#FF5733] bg-[#FF5733]/10'
                    : 'border-[#21262D] bg-[#141820] hover:border-[#364152]'
                }`}
              >
                <div className="text-xs font-medium text-[#9DA7B3]">
                  {lang === 'bn' ? plan.labelBn : plan.labelEn}
                </div>
                <div className="mt-1 font-mono-tabular text-2xl font-bold text-white">
                  ৳{plan.priceBdt}
                </div>
                <div className="mt-1 text-[11px] text-[#8B949E]">
                  {lang === 'bn' ? `${plan.days} দিন আনলিমিটেড ব্যবহার` : `${plan.days} days full access`}
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact Phone-Friendly WhatsApp Contact */}
        <div className="rounded-xl border border-[#21262D] bg-[#141820] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-white">
                {lang === 'bn'
                  ? `পেমেন্ট ও পারমিশন (WhatsApp: ${WHATSAPP_NUMBER_DISPLAY})`
                  : `Activate via WhatsApp (${WHATSAPP_NUMBER_DISPLAY})`}
              </div>
              <p className="text-[11px] text-[#8B949E]">
                {lang === 'bn'
                  ? 'আপনার Gmail পাঠালে অ্যাডমিন প্যানেল থেকে প্ল্যান চালু করে দেওয়া হবে।'
                  : 'Send your Gmail on WhatsApp to activate your plan.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyNumber}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#28303D] bg-[#0D1015] px-2.5 text-xs font-medium text-[#E6EDF3] hover:border-emerald-400"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span className="font-mono-tabular">
                {copied ? (lang === 'bn' ? 'কপি হয়েছে' : 'Copied') : WHATSAPP_NUMBER_DISPLAY}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <a
              href={buildWhatsAppPurchaseUrl(userEmail, selectedPlan)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
              <span>
                {lang === 'bn'
                  ? `WhatsApp (৳${selectedPlan.priceBdt})`
                  : `WhatsApp (৳${selectedPlan.priceBdt})`}
              </span>
            </a>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#28303D] bg-[#0D1015] px-3 text-xs font-medium text-[#C9D1D9] hover:text-white whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? 'অ্যাকাউন্ট বদলান' : 'Switch Account'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#8B949E]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>
            {lang === 'bn'
              ? 'অ্যাডমিন প্যানেল থেকে আপনার Gmail অনুমোদন করার সাথে সাথে স্বয়ংক্রিয়ভাবে আনলক হয়ে যাবে।'
              : 'Once the admin grants permission to your Gmail, access unlocks automatically.'}
          </span>
        </div>
      </div>
    </div>
  );
}
