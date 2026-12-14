import {
  Check,
  Download,
  ExternalLink,
  Film,
  Layers,
  PictureInPicture2,
  Share2,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { AdminMotionTemplateRecord, SavedExportRecord, StudioLang } from '../types/studio';
import { shareVideoFileToApps } from '../utils/galleryStore';

interface DocumentPipApi {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
}

const SUPPORTED_EDITORS = ['CapCut', 'InShot', 'VN Editor', 'Alight Motion', 'KineMaster', 'File Manager'];

export function OfflineIndicator({ lang }: { lang: StudioLang }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-16 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>
        {lang === 'bn'
          ? 'অফলাইন মোড — ক্যাশ করা ডেটা চালু আছে'
          : 'Offline Mode — Cached data active'}
      </span>
    </div>
  );
}

export function PWAInstallButton({ lang }: { lang: StudioLang }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#FF5733] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#E84926] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        <span>{lang === 'bn' ? 'অ্যাপ ইন্সটল' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#28303D] bg-[#141820] px-2.5 py-1 text-xs font-medium text-[#E6EDF3] hover:border-[#FF5733] whitespace-nowrap shrink-0"
        >
          <Smartphone className="h-3.5 w-3.5 text-[#FF5733]" />
          <span>{lang === 'bn' ? 'অ্যাপ ইন্সটল' : 'Install App'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[#28303D] bg-[#141820] p-6 shadow-2xl space-y-4">
              <h3 className="font-display text-base font-bold text-white">
                {lang === 'bn' ? 'iPhone / iPad-এ অ্যাপ ইন্সটল করুন' : 'Install on iPhone / iPad'}
              </h3>
              <p className="text-xs leading-relaxed text-[#C9D1D9]">
                {lang === 'bn'
                  ? '১. Safari ব্রাউজারের নিচে Share বাটনে ট্যাপ করুন।\n২. "Add to Home Screen"-এ ট্যাপ করুন।'
                  : '1. Tap Share in Safari toolbar.\n2. Scroll down and tap Add to Home Screen.'}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-[#FF5733] py-2.5 text-xs font-semibold text-white"
              >
                {lang === 'bn' ? 'বুঝেছি' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

interface FloatingCompanionHubProps {
  lang: StudioLang;
  open: boolean;
  floatingOrbEnabled: boolean;
  onToggleFloatingOrb: (enabled: boolean) => void;
  onClose: () => void;
  templates: AdminMotionTemplateRecord[];
  videos: SavedExportRecord[];
  onSelectTemplate: (tpl: AdminMotionTemplateRecord) => void;
}

export function FloatingCompanionHub({
  lang,
  open,
  floatingOrbEnabled,
  onToggleFloatingOrb,
  onClose,
  templates,
  videos,
  onSelectTemplate,
}: FloatingCompanionHubProps) {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [pipActive, setPipActive] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const pipWinRef = useRef<Window | null>(null);

  const supportsDocPip =
    typeof window !== 'undefined' &&
    'documentPictureInPicture' in window &&
    Boolean((window as unknown as { documentPictureInPicture?: DocumentPipApi }).documentPictureInPicture);

  useEffect(() => {
    return () => {
      if (pipWinRef.current && !pipWinRef.current.closed) {
        pipWinRef.current.close();
      }
    };
  }, []);

  if (!open) return null;

  const handleOpenFloatingWindow = async () => {
    setStatusMsg(null);
    const pipApi = (window as unknown as { documentPictureInPicture?: DocumentPipApi })
      .documentPictureInPicture;

    if (!pipApi) {
      onToggleFloatingOrb(true);
      setStatusMsg(
        lang === 'bn'
          ? 'মোবাইলে ভাসমান কুইক-বাটন চালু করা হয়েছে! আর যেকোনো অ্যাপের (CapCut) উপরে চালাতে ফোনের Split Screen / Floating Window ব্যবহার করুন।'
          : 'Floating Quick Orb enabled! For mobile overlay above CapCut, use Android Floating Window or Split Screen.',
      );
      return;
    }

    try {
      const pipWin = await pipApi.requestWindow({ width: 340, height: 420 });
      pipWinRef.current = pipWin;
      setPipActive(true);

      const doc = pipWin.document;
      doc.body.style.margin = '0';
      doc.body.style.background = '#0D1015';
      doc.body.style.color = '#F0F4F8';
      doc.body.style.fontFamily = 'system-ui, sans-serif';
      doc.body.style.padding = '14px';

      const header = doc.createElement('div');
      header.style.display = 'flex';
      header.style.justifyContent = 'space-between';
      header.style.alignItems = 'center';
      header.style.borderBottom = '1px solid #21262D';
      header.style.paddingBottom = '10px';
      header.style.marginBottom = '12px';

      const title = doc.createElement('strong');
      title.textContent = 'ChromaType Mini';
      title.style.fontSize = '14px';
      title.style.color = '#FF5733';
      header.appendChild(title);

      const focusBtn = doc.createElement('button');
      focusBtn.textContent = lang === 'bn' ? 'মূল উইন্ডো' : 'Open Full';
      focusBtn.style.background = '#252C38';
      focusBtn.style.color = '#fff';
      focusBtn.style.border = '0';
      focusBtn.style.borderRadius = '6px';
      focusBtn.style.padding = '5px 10px';
      focusBtn.style.fontSize = '11px';
      focusBtn.style.cursor = 'pointer';
      focusBtn.onclick = () => window.focus();
      header.appendChild(focusBtn);
      doc.body.appendChild(header);

      const listTitle = doc.createElement('div');
      listTitle.textContent =
        lang === 'bn' ? 'কুইক টেমপ্লেট (ক্লিক করে চালু করুন):' : 'Quick Launch Templates:';
      listTitle.style.fontSize = '11px';
      listTitle.style.color = '#8B949E';
      listTitle.style.marginBottom = '8px';
      doc.body.appendChild(listTitle);

      templates.slice(0, 6).forEach((tpl) => {
        const btn = doc.createElement('button');
        btn.textContent = tpl.title;
        btn.style.display = 'block';
        btn.style.width = '100%';
        btn.style.textAlign = 'left';
        btn.style.padding = '9px 10px';
        btn.style.marginBottom = '6px';
        btn.style.borderRadius = '8px';
        btn.style.border = '1px solid #28303D';
        btn.style.background = '#141820';
        btn.style.color = '#F0F4F8';
        btn.style.fontSize = '12px';
        btn.style.cursor = 'pointer';
        btn.onclick = () => {
          onSelectTemplate(tpl);
          window.focus();
        };
        doc.body.appendChild(btn);
      });

      if (videos.length > 0) {
        const latestVideo = videos[0];
        const dlBtn = doc.createElement('button');
        dlBtn.textContent = `${lang === 'bn' ? 'সর্বশেষ ভিডিও ডাউনলোড:' : 'Download Latest:'} ${latestVideo.title}`;
        dlBtn.style.width = '100%';
        dlBtn.style.padding = '10px';
        dlBtn.style.marginTop = '8px';
        dlBtn.style.borderRadius = '8px';
        dlBtn.style.border = '0';
        dlBtn.style.background = '#FF5733';
        dlBtn.style.color = '#fff';
        dlBtn.style.fontWeight = '600';
        dlBtn.style.fontSize = '12px';
        dlBtn.style.cursor = 'pointer';
        dlBtn.onclick = () => {
          const url = URL.createObjectURL(latestVideo.blob);
          const a = doc.createElement('a');
          a.href = url;
          a.download = `${latestVideo.title}.${latestVideo.format}`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
        };
        doc.body.appendChild(dlBtn);
      }

      pipWin.addEventListener('pagehide', () => {
        setPipActive(false);
        pipWinRef.current = null;
      });
    } catch {
      onToggleFloatingOrb(true);
      setStatusMsg(
        lang === 'bn'
          ? 'ভাসমান কুইক বাটন চালু করা হয়েছে!'
          : 'Floating Quick Orb enabled!',
      );
    }
  };

  const handleShareLatest = async () => {
    if (videos.length === 0) {
      setStatusMsg(
        lang === 'bn'
          ? 'প্রথমে যেকোনো একটি টেক্সট অ্যানিমেশন ভিডিও তৈরি করুন।'
          : 'Create or render a video first to send it to an editor.',
      );
      return;
    }
    const latest = videos[0];
    const res = await shareVideoFileToApps(
      latest.blob,
      `${latest.title}.${latest.format}`,
      latest.title,
    );
    if (res === 'shared') {
      setStatusMsg(
        lang === 'bn'
          ? 'ভিডিও এডিটর শেয়ার মেনু ওপেন হয়েছে — CapCut / InShot / VN বেছে নিন!'
          : 'Editor share sheet opened — choose CapCut, InShot, or VN!',
      );
    } else if (res === 'unsupported') {
      const url = URL.createObjectURL(latest.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${latest.title}.${latest.format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      setStatusMsg(
        lang === 'bn'
          ? 'ফাইলটি সরাসরি Downloads / File Manager-এ সেভ হয়েছে!'
          : 'Saved directly to Downloads / File Manager!',
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? 'অ্যাপ ও ভাসমান উইন্ডো কানেকশন' : 'App & Floating Mode'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-[600px] rounded-2xl border border-[#28303D] bg-[#0D1015] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-[#21262D] pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5733]">
              <PictureInPicture2 className="h-4 w-4" />
              <span>{lang === 'bn' ? 'গেমিং-স্টাইল ভাসমান মোড ও এডিটর কানেক্ট' : 'Floating Mode & Editor Connect'}</span>
            </div>
            <h2 className="font-display text-lg font-bold text-white">
              {lang === 'bn'
                ? 'অ্যাপ ইন্সটল, মিনি-উইন্ডো ও CapCut কানেকশন'
                : 'Install App, Floating Window & Editor Sync'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#28303D] bg-[#141820] text-[#8B949E] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. PWA App Install Permission */}
        <div className="rounded-xl border border-[#21262D] bg-[#141820] p-4 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white">
              {lang === 'bn' ? '১. ফোনে অ্যাপ ইন্সটল করুন' : '1. Install App on Device'}
            </div>
            <p className="text-[11px] text-[#8B949E]">
              {isInstalled
                ? lang === 'bn'
                  ? 'অ্যাপটি ইতোমধ্যে Standalone অ্যাপ হিসেবে ইন্সটল করা আছে।'
                  : 'App is installed and running in standalone mode.'
                : lang === 'bn'
                  ? 'হোম স্ক্রিনে ইন্সটল করলে সরাসরি অ্যাপ হিসেবে দ্রুত ওপেন হবে।'
                  : 'Install to home screen for instant native-like launch.'}
            </p>
          </div>
          {isInstalled ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 shrink-0">
              <Check className="h-4 w-4" />
              <span>{lang === 'bn' ? 'ইন্সটল্ড' : 'Installed'}</span>
            </span>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="rounded-lg bg-[#FF5733] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E84926] shrink-0"
            >
              {lang === 'bn' ? 'ইন্সটল করুন' : 'Install'}
            </button>
          ) : (
            <span className="text-[11px] text-[#8B949E] shrink-0">
              {lang === 'bn' ? 'ব্রাউজার মেনু → Add to Home' : 'Browser Menu → Install'}
            </span>
          )}
        </div>

        {/* 2. Floating Mini Window + Quick Orb */}
        <div className="rounded-xl border border-[#21262D] bg-[#141820] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-white">
                {lang === 'bn'
                  ? '২. ভাসমান মিনি-উইন্ডো ও কুইক বাটন (Overlay Mode)'
                  : '2. Floating Mini Window & Quick Orb'}
              </div>
              <p className="text-[11px] text-[#8B949E]">
                {supportsDocPip
                  ? lang === 'bn'
                    ? 'মিনি-উইন্ডো চালু করলে এটি অন্য উইন্ডোর উপরে ভাসমান থাকবে।'
                    : 'Opens an always-on-top mini window above other windows.'
                  : lang === 'bn'
                    ? 'ছোট ভাসমান বাটন চালু করুন — ১ ক্লিকেই টেমপ্লেট ও ডাউনলোড মেনু খুলবে।'
                    : 'Toggle floating quick orb for 1-tap access to templates & exports.'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFloatingOrb(!floatingOrbEnabled)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  floatingOrbEnabled
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#28303D] bg-[#0D1015] text-[#C9D1D9]'
                }`}
              >
                {floatingOrbEnabled
                  ? lang === 'bn'
                    ? 'কুইক বাটন: চালু'
                    : 'Orb: ON'
                  : lang === 'bn'
                    ? 'কুইক বাটন: বন্ধ'
                    : 'Orb: OFF'}
              </button>

              {supportsDocPip && (
                <button
                  type="button"
                  onClick={handleOpenFloatingWindow}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF5733] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#E84926]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>
                    {pipActive
                      ? lang === 'bn'
                        ? 'ভাসমান চলছে'
                        : 'PiP Active'
                      : lang === 'bn'
                        ? 'মিনি-উইন্ডো খুলুন'
                        : 'Pop Out'}
                  </span>
                </button>
              )}
            </div>
          </div>

          <p className="rounded-lg border border-[#242B36] bg-[#0D1015] p-2.5 text-[11px] leading-relaxed text-[#9DA7B3]">
            {lang === 'bn'
              ? 'নোট: Android-এ সরাসরি CapCut-এর ওপরে গেম-টার্বোর মতো সিস্টেম ওভারলে দিতে চাইলে ফোনের Recent Apps থেকে CapCut ও ChromaType-কে Split Screen / Floating Window-তে ওপেন করুন (ওয়েব অ্যাপ হিসেবে ব্রাউজারে সিস্টেম Accessibility পারমিশন থাকে না)।'
              : 'Note: Web PWAs run safely inside the browser sandbox (native Android Accessibility/Overlay above other apps requires an Android APK). On Android, open ChromaType + CapCut side-by-side via Split Screen or Floating Window.'}
          </p>
        </div>

        {/* 3. Direct Editor Connect */}
        <div className="rounded-xl border border-[#21262D] bg-[#141820] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white">
                {lang === 'bn'
                  ? '৩. ভিডিও এডিটর ও ফাইল ম্যানেজার কানেক্ট'
                  : '3. Connect Video Editors & File Manager'}
              </div>
              <p className="text-[11px] text-[#8B949E]">
                {lang === 'bn'
                  ? 'তৈরি করা ভিডিও সরাসরি সব ভিডিও এডিটিং অ্যাপে পাঠান।'
                  : 'Send rendered videos straight to your editing apps.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleShareLatest}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 shrink-0"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? 'এডিটরে পাঠান' : 'Send to Editor'}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {SUPPORTED_EDITORS.map((ed) => (
              <div
                key={ed}
                className="flex items-center gap-1.5 rounded-lg border border-[#242B36] bg-[#0D1015] px-2.5 py-2 text-[11px] font-medium text-[#E6EDF3]"
              >
                <Check className="h-3 w-3 text-emerald-400 shrink-0" />
                <span className="truncate">{ed}</span>
              </div>
            ))}
          </div>
        </div>

        {statusMsg && <p className="text-xs text-emerald-300">{statusMsg}</p>}
      </div>
    </div>
  );
}

interface FloatingQuickOrbProps {
  lang: StudioLang;
  visible: boolean;
  templates: AdminMotionTemplateRecord[];
  videos: SavedExportRecord[];
  onSelectTemplate: (tpl: AdminMotionTemplateRecord) => void;
  onOpenVideos: () => void;
  onOpenCompanionHub: () => void;
}

export function FloatingQuickOrb({
  lang,
  visible,
  templates,
  videos,
  onSelectTemplate,
  onOpenVideos,
  onOpenCompanionHub,
}: FloatingQuickOrbProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (!visible) return null;

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 z-40 flex flex-col items-end gap-2">
      {drawerOpen && (
        <div className="w-[260px] rounded-2xl border border-[#28303D] bg-[#0D1015]/95 p-3.5 shadow-2xl backdrop-blur-md space-y-3">
          <div className="flex items-center justify-between border-b border-[#21262D] pb-2">
            <span className="text-xs font-bold text-white">
              {lang === 'bn' ? 'কুইক এডিটর মেনু' : 'Quick Studio Menu'}
            </span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="text-[#8B949E] hover:text-white"
              aria-label="Close quick menu"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {templates.length > 0 && (
            <div className="space-y-1.5 max-h-[160px] overflow-y-auto">
              {templates.slice(0, 4).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onSelectTemplate(tpl);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg border border-[#21262D] bg-[#141820] px-2.5 py-2 text-left text-xs text-white hover:border-[#FF5733]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#FF5733] shrink-0" />
                  <span className="truncate">{tpl.title}</span>
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenVideos();
              }}
              className="flex items-center justify-center gap-1 rounded-lg border border-[#28303D] bg-[#141820] py-2 text-[11px] font-medium text-white hover:border-[#FF5733]"
            >
              <Film className="h-3.5 w-3.5 text-[#FF5733]" />
              <span>{lang === 'bn' ? `ভিডিও (${videos.length})` : `Videos (${videos.length})`}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenCompanionHub();
              }}
              className="flex items-center justify-center gap-1 rounded-lg bg-[#FF5733] py-2 text-[11px] font-semibold text-white hover:bg-[#E84926]"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? 'কানেক্ট' : 'Connect'}</span>
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setDrawerOpen((s) => !s)}
        aria-label={lang === 'bn' ? 'ভাসমান স্টুডিও বাটন' : 'Floating studio button'}
        className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#FF5733]/60 bg-[#0D1015]/95 text-[#FF5733] shadow-2xl backdrop-blur-md hover:scale-105 transition-transform"
      >
        <PictureInPicture2 className="h-5 w-5" />
      </button>
    </div>
  );
}
