import { Download, Film, Image as ImageIcon, Lock, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  AdminMotionTemplateRecord,
  MaterialAssetRecord,
  SavedExportRecord,
  StudioLang,
} from '../types/studio';
import { buildCustomizableEffectDocument } from '../utils/htmlEffectBuilder';
import { VideoGalleryCard } from './GalleryView';

const LOCAL_HTML_EFFECTS_KEY = 'chromatypestudio_admin_motion_local_v1';

interface ShowcaseHomeViewProps {
  lang: StudioLang;
  adminMotionTemplates: AdminMotionTemplateRecord[];
  materials: MaterialAssetRecord[];
  videos: SavedExportRecord[];
  isAdmin?: boolean;
  onSelectHtmlEffect: (item: AdminMotionTemplateRecord) => void;
  onDeleteVideo: (id: string) => void;
  onOpenAdmin: () => void;
}

export function ShowcaseHomeView({
  lang,
  adminMotionTemplates,
  materials,
  videos,
  isAdmin = false,
  onSelectHtmlEffect,
  onDeleteVideo,
  onOpenAdmin,
}: ShowcaseHomeViewProps) {
  const [localEffects, setLocalEffects] = useState<AdminMotionTemplateRecord[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LOCAL_HTML_EFFECTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AdminMotionTemplateRecord[];
        if (Array.isArray(parsed)) setLocalEffects(parsed);
      }
    } catch {
      // ignore storage read errors
    }
  }, [adminMotionTemplates.length]);

  const uploadedEffects: AdminMotionTemplateRecord[] = [
    ...adminMotionTemplates,
    ...localEffects.filter((l) => !adminMotionTemplates.some((c) => c.id === l.id)),
  ];

  const hasNothing =
    uploadedEffects.length === 0 && materials.length === 0 && videos.length === 0;

  if (hasNothing) {
    return (
      <div className="mx-auto max-w-[720px] py-12">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#21262D] bg-[#141820] px-6 py-16 text-center space-y-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#28303D] bg-[#0D1015] text-[#FF5733]">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              {lang === 'bn'
                ? 'এখনো কোনো টেক্সট অ্যানিমেশন, মেটেরিয়াল বা ভিডিও নেই'
                : 'No Text Animations, Materials, or Videos Yet'}
            </h1>
            <p className="max-w-md text-sm text-[#8B949E]">
              {lang === 'bn'
                ? 'অ্যাডমিন প্যানেল থেকে টেক্সট অ্যানিমেশন, ফটো/মেটেরিয়াল অথবা ভিডিও আপলোড করলে প্রতিটি সেকশনে আলাদাভাবে দেখা যাবে।'
                : 'Upload text animations, materials, or videos from the Admin Panel to display them in separated sections here.'}
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FF5733] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E84926] transition-colors"
            >
              <Lock className="h-4 w-4" />
              <span>{lang === 'bn' ? 'অ্যাডমিন প্যানেল খুলুন' : 'Open Admin Panel'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1320px] space-y-12">
      {/* SECTION 1: TEXT ANIMATION TEMPLATES */}
      {uploadedEffects.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#21262D] pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#FF5733]" />
              <h1 className="font-display text-lg sm:text-xl font-bold text-white">
                {lang === 'bn'
                  ? `টেক্সট অ্যানিমেশন (${uploadedEffects.length})`
                  : `Text Animations (${uploadedEffects.length})`}
              </h1>
            </div>
            <span className="text-xs text-[#8B949E]">
              {lang === 'bn'
                ? 'ক্লিক করে পছন্দের ব্যাকগ্রাউন্ড কালার ও টেক্সট দিয়ে ভিডিও বানান'
                : 'Click any animation to customize background color & download video'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {uploadedEffects.map((fx) => {
              const previewDoc = buildCustomizableEffectDocument(fx.htmlCode, fx.cssCode, fx.jsCode, {
                fontSize: 28,
              });
              return (
                <button
                  key={`${fx.source}-${fx.id}`}
                  type="button"
                  onClick={() => onSelectHtmlEffect(fx)}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#242B36] bg-[#141820] text-left transition-all hover:border-[#FF5733] hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-[#FF5733]"
                >
                  <div className="relative h-[210px] w-full overflow-hidden bg-[#090B0E] border-b border-[#21262D]">
                    <iframe
                      title={fx.title}
                      sandbox="allow-scripts"
                      srcDoc={previewDoc}
                      className="pointer-events-none h-full w-full border-0 bg-transparent"
                    />
                    <div className="absolute inset-0 flex items-end justify-end bg-gradient-to-t from-black/60 via-transparent to-transparent p-3 opacity-90 group-hover:opacity-100">
                      <span className="rounded-lg bg-[#FF5733] px-3 py-1.5 text-xs font-semibold text-white shadow">
                        {lang === 'bn' ? 'কাস্টমাইজ করুন' : 'Customize'}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-white">{fx.title}</span>
                    <span className="font-mono-tabular text-[11px] text-[#8B949E] shrink-0">
                      {fx.aspectRatio}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 2: PHOTO & MATERIALS */}
      {materials.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#21262D] pb-3">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-[#FF5733]" />
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                {lang === 'bn'
                  ? `ফটো ও মেটেরিয়াল (${materials.length})`
                  : `Photos & Materials (${materials.length})`}
              </h2>
            </div>
            <span className="text-xs text-[#8B949E]">
              {lang === 'bn'
                ? 'এক ক্লিকে ফটো ও মেটেরিয়াল ডাউনলোড করুন'
                : 'Download photos and materials in one click'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {materials.map((mat) => (
              <div
                key={mat.id}
                className="overflow-hidden rounded-xl border border-[#242B36] bg-[#141820] flex flex-col"
              >
                <div className="h-44 w-full overflow-hidden bg-[#090B0E] border-b border-[#21262D]">
                  <img
                    src={mat.imageDataUrl}
                    alt={mat.title}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{mat.title}</div>
                    <div className="font-mono-tabular text-[10px] text-[#8B949E]">
                      {mat.kind === 'material'
                        ? lang === 'bn'
                          ? 'মেটেরিয়াল'
                          : 'Material'
                        : lang === 'bn'
                          ? 'ফটো'
                          : 'Photo'}{' '}
                      · {mat.aspectRatio}
                    </div>
                  </div>
                  <a
                    href={mat.imageDataUrl}
                    download={`${mat.title.toLowerCase().replace(/\s+/g, '-') || 'material'}.jpg`}
                    aria-label={`Download ${mat.title}`}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#28303D] bg-[#0D1015] text-[#E6EDF3] hover:border-[#FF5733]"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 3: VIDEOS */}
      {videos.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#21262D] pb-3">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 text-[#FF5733]" />
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                {lang === 'bn' ? `ভিডিও সমূহ (${videos.length})` : `Videos (${videos.length})`}
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {videos.map((item) => (
              <VideoGalleryCard key={item.id} item={item} lang={lang} onDelete={onDeleteVideo} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
