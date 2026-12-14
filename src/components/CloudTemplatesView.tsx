import { Cloud, CloudUpload, Code2, LogIn, LogOut, RefreshCw, Sparkles } from 'lucide-react';
import { User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import {
  AdminMotionTemplateRecord,
  CloudTemplateRecord,
  StudioLang,
  TextProjectConfig,
} from '../types/studio';
import { buildCustomizableEffectDocument } from '../utils/htmlEffectBuilder';

const LOCAL_HTML_EFFECTS_KEY = 'chromatypestudio_admin_motion_local_v1';

interface CloudTemplatesViewProps {
  lang: StudioLang;
  user: User | null;
  authReady: boolean;
  cloudTemplates: CloudTemplateRecord[];
  builtinTemplates: CloudTemplateRecord[];
  adminMotionTemplates: AdminMotionTemplateRecord[];
  syncStatus: 'connecting' | 'synced' | 'offline';
  syncError: string | null;
  currentConfig: TextProjectConfig;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onApplyTemplate: (tpl: CloudTemplateRecord) => void;
  onSelectHtmlEffect: (item: AdminMotionTemplateRecord) => void;
  onOpenAdminPanel: () => void;
  onPublishTemplate: (title: string, category: CloudTemplateRecord['category']) => Promise<void>;
  onSeedStarters: () => Promise<void>;
}

const SHOWCASE_HTML_EFFECTS: AdminMotionTemplateRecord[] = [
  {
    id: 'showcase-kinetic-bn',
    title: 'বাংলা কাইনেটিক হুক (HTML ইফেক্ট)',
    category: 'reels',
    aspectRatio: '9:16',
    htmlCode: `<div class="stage"><h1 id="fx-main-text" class="motion-title">স্বপ্ন দেখো বড়,<br>শুরু করো আজই!</h1></div>`,
    cssCode: `body { margin:0; height:100vh; display:grid; place-items:center; background:transparent; font-family: var(--fx-font-family, 'Baloo Da 2', sans-serif); }
.motion-title { margin:0; text-align:center; font-size: var(--fx-font-size, 28px); line-height:1.25; color: var(--fx-text-color, #ffe600); -webkit-text-stroke: 1.5px #0b0d12; animation: fxFloat 1.8s ease-in-out infinite; }
@keyframes fxFloat { 0%,100% { transform: scale(1) translateY(0); } 50% { transform: scale(1.05) translateY(-6px); } }`,
    jsCode: '',
    isPublic: true,
    authorId: 'studio',
    source: 'local',
  },
  {
    id: 'showcase-neon-promo',
    title: 'নিয়ন গ্লো প্রোমো (HTML ইফেক্ট)',
    category: 'promo',
    aspectRatio: '1:1',
    htmlCode: `<div class="neon-wrap"><div id="fx-main-text" class="neon-title">SUPER MOTION</div><div class="neon-bar"></div></div>`,
    cssCode: `body { margin:0; height:100vh; display:grid; place-items:center; background:transparent; font-family: var(--fx-font-family, 'Oswald', sans-serif); }
.neon-wrap { text-align:center; }
.neon-title { font-size: var(--fx-font-size, 32px); font-weight:700; letter-spacing:0.08em; color: var(--fx-text-color, #ffffff); text-shadow: 0 0 12px #00e5ff, 0 0 28px #00e5ff; animation: pulseNeon 2s infinite alternate; }
.neon-bar { height:4px; width:80%; margin:10px auto 0; background:linear-gradient(90deg,#ff5733,#00e5ff); border-radius:4px; }
@keyframes pulseNeon { 0% { opacity:0.75; transform:scale(0.98); } 100% { opacity:1; transform:scale(1.04); } }`,
    jsCode: '',
    isPublic: true,
    authorId: 'studio',
    source: 'local',
  },
];

export function CloudTemplatesView({
  lang,
  user,
  authReady,
  cloudTemplates,
  builtinTemplates,
  adminMotionTemplates,
  syncStatus,
  syncError,
  currentConfig,
  onSignIn,
  onSignOut,
  onApplyTemplate,
  onSelectHtmlEffect,
  onOpenAdminPanel,
  onPublishTemplate,
  onSeedStarters,
}: CloudTemplatesViewProps) {
  const [filter, setFilter] = useState<'all' | CloudTemplateRecord['category']>('all');
  const [pubTitle, setPubTitle] = useState('');
  const [pubCategory, setPubCategory] = useState<CloudTemplateRecord['category']>('reels');
  const [publishing, setPublishing] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [localHtmlEffects, setLocalHtmlEffects] = useState<AdminMotionTemplateRecord[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LOCAL_HTML_EFFECTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AdminMotionTemplateRecord[];
        if (Array.isArray(parsed)) setLocalHtmlEffects(parsed);
      }
    } catch {
      // ignore localStorage read errors
    }
  }, [adminMotionTemplates.length]);

  const liveHtmlEffects: AdminMotionTemplateRecord[] = [
    ...adminMotionTemplates,
    ...localHtmlEffects.filter((l) => !adminMotionTemplates.some((c) => c.id === l.id)),
  ];
  const displayedHtmlEffects =
    liveHtmlEffects.length > 0 ? liveHtmlEffects : SHOWCASE_HTML_EFFECTS;

  const mergedTemplates: CloudTemplateRecord[] = [
    ...cloudTemplates,
    ...builtinTemplates.filter(
      (b) => !cloudTemplates.some((c) => c.id === `starter_${b.id}` || c.title === b.title),
    ),
  ];

  const filtered =
    filter === 'all'
      ? mergedTemplates
      : mergedTemplates.filter((t) => t.category === filter);

  const handlePublish = async () => {
    if (!pubTitle.trim()) return;
    setPublishing(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      await onPublishTemplate(pubTitle.trim(), pubCategory);
      setPubTitle('');
      setActionMsg(
        lang === 'bn'
          ? 'টেম্পলেট Firestore ক্লাউডে পাবলিশ হয়েছে!'
          : 'Template published to Firestore Cloud!',
      );
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Failed to publish template.');
    } finally {
      setPublishing(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      await onSeedStarters();
      setActionMsg(
        lang === 'bn'
          ? 'স্টার্টার টেম্পলেটগুলো Firestore-এ সিঙ্ক হয়েছে!'
          : 'Starter templates synced to Firestore!',
      );
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Failed to seed templates.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1240px] space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#21262D] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {lang === 'bn' ? 'ক্লাউড টেম্পলেট লাইব্রেরি' : 'Cloud Template Library'}
            </h1>
          </div>
          <p className="text-sm text-[#8B949E]">
            {lang === 'bn'
              ? 'Firebase Firestore থেকে সরাসরি নতুন টেম্পলেট সিঙ্ক হয় — অ্যাপ আপডেট ছাড়াই।'
              : 'Synced live from Firebase Firestore so new templates arrive without app updates.'}
            {' · '}
            <span className="font-mono-tabular text-xs text-[#C9D1D9]">
              {syncStatus === 'synced'
                ? lang === 'bn'
                  ? `Firestore লাইভ (${cloudTemplates.length}টি ক্লাউড)`
                  : `Firestore Live (${cloudTemplates.length} cloud)`
                : syncStatus === 'connecting'
                  ? lang === 'bn'
                    ? 'সিঙ্ক হচ্ছে...'
                    : 'Syncing...'
                  : lang === 'bn'
                    ? 'অফলাইন বিল্ট-ইন'
                    : 'Offline Built-in'}
            </span>
          </p>
        </div>

        {/* Auth Control */}
        <div className="flex items-center gap-3">
          {!authReady ? (
            <span className="text-xs text-[#8B949E]">...</span>
          ) : user ? (
            <div className="flex items-center gap-3">
              <span className="text-xs text-[#C9D1D9] truncate max-w-[180px]">
                {user.displayName || user.email}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#28303D] bg-[#141820] px-3 py-2 text-xs font-medium text-[#E6EDF3] hover:bg-[#1D232E]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{lang === 'bn' ? 'লগআউট' : 'Sign Out'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#FF5733] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E84926]"
            >
              <LogIn className="h-4 w-4" />
              <span>{lang === 'bn' ? 'Google দিয়ে সাইন ইন করুন' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </div>

      {syncError && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          {syncError}
        </div>
      )}

      {/* Live HTML Effects (Click any running effect to customize photo gallery, text, model, font & render video) */}
      <section className="rounded-xl border border-[#28303D] bg-[#141820] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-white">
              <Sparkles className="h-4 w-4 text-[#FF5733]" />
              <span>
                {lang === 'bn'
                  ? 'লাইভ HTML ভিডিও ইফেক্ট (ক্লিক করে সবকিছু কাস্টমাইজ করুন)'
                  : 'Live HTML Video Effects (Click Any Effect to Customize)'}
              </span>
            </div>
            <p className="text-xs text-[#8B949E]">
              {lang === 'bn'
                ? 'যেকোনো চলমান ইফেক্টে ক্লিক করে ফটো গ্যালারি, টেক্সট, টেক্সটের মডেল ও ফন্ট বদলে ভিডিও রেন্ডার করুন।'
                : 'Click any running effect to change photo gallery backdrop, text, motion model, font, and export video.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAdminPanel}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-1.5 text-xs font-medium text-[#E6EDF3] hover:border-[#FF5733]"
          >
            <Code2 className="h-3.5 w-3.5 text-[#FF5733]" />
            <span>
              {lang === 'bn' ? '+ নতুন HTML ইফেক্ট আপলোড' : '+ Upload HTML Effect'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedHtmlEffects.map((fx) => {
            const previewDoc = buildCustomizableEffectDocument(fx.htmlCode, fx.cssCode, fx.jsCode, {
              fontSize: 28,
            });
            return (
              <button
                key={`${fx.source}-${fx.id}`}
                type="button"
                onClick={() => onSelectHtmlEffect(fx)}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#242B36] bg-[#0D1015] text-left transition-all hover:border-[#FF5733] hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-[#FF5733]"
              >
                <div className="relative h-[180px] w-full overflow-hidden bg-[#090B0E] border-b border-[#21262D]">
                  <iframe
                    title={`Live preview of ${fx.title}`}
                    sandbox="allow-scripts"
                    srcDoc={previewDoc}
                    className="pointer-events-none h-full w-full border-0 bg-transparent"
                  />
                  <div className="absolute inset-0 flex items-end justify-end bg-gradient-to-t from-black/55 via-transparent to-transparent p-2.5 opacity-90 group-hover:opacity-100">
                    <span className="rounded-md bg-[#FF5733] px-2.5 py-1 text-[11px] font-semibold text-white shadow">
                      {lang === 'bn' ? 'কাস্টমাইজ করুন' : 'Customize & Render'}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-white">{fx.title}</span>
                    <span className="font-mono-tabular text-[11px] text-[#8B949E] shrink-0">
                      {fx.aspectRatio}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#8B949E]">
                    {lang === 'bn'
                      ? 'ফটো গ্যালারি · টেক্সট · মডেল · ফন্ট পরিবর্তনযোগ্য'
                      : 'Editable photo gallery · text · model · font'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Publish Current Studio Design to Cloud */}
      <div className="rounded-xl border border-[#21262D] bg-[#141820] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <CloudUpload className="h-4 w-4 text-[#FF5733]" />
            <span>
              {lang === 'bn'
                ? 'বর্তমান স্টুডিও ডিজাইনটি Firestore ক্লাউডে সেভ ও পাবলিশ করুন'
                : 'Publish Current Studio Design to Firestore Cloud'}
            </span>
          </div>

          {user && cloudTemplates.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#28303D] bg-[#191E28] px-3 py-1.5 text-xs font-medium text-[#E6EDF3] hover:bg-[#232A38] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${seeding ? 'animate-spin' : ''}`} />
              <span>
                {lang === 'bn' ? 'স্টার্টার প্যাক ক্লাউডে সিঙ্ক করুন' : 'Sync Starter Pack to Cloud'}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={pubTitle}
            onChange={(e) => setPubTitle(e.target.value)}
            maxLength={80}
            placeholder={
              lang === 'bn'
                ? `টেম্পলেটের নাম (যেমন: "${currentConfig.text.split('\n')[0].slice(0, 18)}")`
                : 'Template title (e.g. Viral Bengali Hook)'
            }
            className="flex-1 rounded-lg border border-[#28303D] bg-[#0D1015] px-3.5 py-2.5 text-sm text-white placeholder-[#6E7681] focus:border-[#FF5733] focus:outline-none"
          />

          <select
            value={pubCategory}
            onChange={(e) => setPubCategory(e.target.value as CloudTemplateRecord['category'])}
            className="rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2.5 text-xs font-medium text-white focus:border-[#FF5733] focus:outline-none"
          >
            <option value="reels">Reels</option>
            <option value="vlog">Vlog</option>
            <option value="lyrics">Lyrics</option>
            <option value="promo">Promo</option>
            <option value="quotes">Quotes</option>
          </select>

          <button
            type="button"
            disabled={!user || publishing || !pubTitle.trim()}
            onClick={handlePublish}
            className="min-h-[44px] rounded-lg bg-[#FF5733] px-5 py-2 text-xs font-semibold text-white hover:bg-[#E84926] disabled:opacity-50 whitespace-nowrap"
          >
            {publishing
              ? '...'
              : user
                ? lang === 'bn'
                  ? 'ক্লাউডে পাবলিশ করুন'
                  : 'Publish to Cloud'
                : lang === 'bn'
                  ? 'পাবলিশ করতে সাইন ইন করুন'
                  : 'Sign In to Publish'}
          </button>
        </div>

        {actionMsg && <p className="text-xs text-emerald-400">{actionMsg}</p>}
        {actionErr && <p className="text-xs text-red-300">{actionErr}</p>}
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(['all', 'reels', 'vlog', 'lyrics', 'promo', 'quotes'] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
              filter === cat
                ? 'bg-[#252C38] text-white'
                : 'border border-[#21262D] bg-[#141820] text-[#8B949E] hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((tpl) => (
          <div
            key={tpl.id}
            className="flex flex-col justify-between rounded-xl border border-[#21262D] bg-[#141820] p-4 space-y-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-white truncate">{tpl.title}</span>
                <span className="flex items-center gap-1 font-mono-tabular text-[11px] text-[#8B949E] shrink-0">
                  <Cloud className="h-3 w-3" />
                  {tpl.source === 'cloud' ? 'Cloud' : 'Built-in'}
                </span>
              </div>

              <div className="rounded-lg border border-[#242B36] bg-[#0D1015] p-3 text-center">
                <p
                  className="whitespace-pre-line text-base font-bold leading-snug"
                  style={{ color: tpl.textColor }}
                >
                  {tpl.text}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[11px] text-[#8B949E]">
                <span>{tpl.aspectRatio}</span>
                <span aria-hidden="true">·</span>
                <span>{tpl.animationId}</span>
                <span aria-hidden="true">·</span>
                <span>{tpl.durationSec}s</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onApplyTemplate(tpl)}
              className="min-h-[42px] w-full rounded-lg bg-[#252C38] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FF5733] transition-colors"
            >
              {lang === 'bn' ? 'স্টুডিওতে ব্যবহার করুন' : 'Apply in Studio'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
