import { Download, Film, Share2, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SavedExportRecord, StudioLang } from '../types/studio';
import {
  downloadVideoSafely,
  formatFileSize,
  shareVideoFileToApps,
} from '../utils/galleryStore';

interface GalleryViewProps {
  lang: StudioLang;
  items: SavedExportRecord[];
  onDelete: (id: string) => void;
  onGoToEffects: () => void;
}

export function VideoGalleryCard({
  item,
  lang,
  onDelete,
}: {
  item: SavedExportRecord;
  lang: StudioLang;
  onDelete?: (id: string) => void;
}) {
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const filename = `chromatypestudio-${item.id.slice(0, 6)}.${item.format}`;

  useEffect(() => {
    const mime =
      item.format === 'webm'
        ? 'video/webm'
        : item.format === 'mov'
          ? 'video/quicktime'
          : 'video/mp4';
    const typed = item.blob.type === mime ? item.blob : new Blob([item.blob], { type: mime });
    const url = URL.createObjectURL(typed);
    setVideoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [item.blob, item.format]);

  const handleDownloadClick = () => {
    setStatusNote(
      lang === 'bn'
        ? `ডাউনলোড শুরু (${filename}) — Downloads ফোল্ডার দেখুন`
        : `Download started (${filename}) — check Downloads`,
    );
    setTimeout(() => setStatusNote(null), 3500);
  };

  const handleShareClick = async () => {
    const status = await shareVideoFileToApps(item.blob, filename, item.title);
    if (status === 'shared') {
      setStatusNote(lang === 'bn' ? 'CapCut / শেয়ার মেনুতে পাঠানো হয়েছে!' : 'Sent to Share / CapCut!');
    } else if (status === 'unsupported') {
      await downloadVideoSafely(item.blob, filename);
      setStatusNote(
        lang === 'bn'
          ? `ডাউনলোড শুরু (${filename}) — Downloads ফোল্ডার দেখুন`
          : `Download started (${filename}) — check Downloads`,
      );
    }
    setTimeout(() => setStatusNote(null), 3000);
  };

  return (
    <div className="flex flex-col justify-between rounded-xl border border-[#21262D] bg-[#141820] overflow-hidden">
      <div className="relative aspect-video bg-[#090B0E] flex items-center justify-center">
        {videoUrl ? (
          <video
            src={videoUrl}
            controls
            loop
            playsInline
            muted
            className="max-h-[260px] w-full object-contain"
          />
        ) : null}
      </div>

      <div className="p-4 space-y-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-white truncate">{item.title}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 font-mono-tabular text-xs text-[#8B949E]">
            <span>{item.format.toUpperCase()}</span>
            {item.width > 0 && item.height > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {item.width}×{item.height}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{formatFileSize(item.sizeBytes)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          {videoUrl ? (
            <a
              href={videoUrl}
              download={filename}
              onClick={handleDownloadClick}
              className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#FF5733] px-3 py-2 text-xs font-semibold text-white hover:bg-[#E84926] transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {lang === 'bn'
                  ? `ডাউনলোড (.${item.format.toUpperCase()})`
                  : `Download (.${item.format.toUpperCase()})`}
              </span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => {
                void downloadVideoSafely(item.blob, filename);
                handleDownloadClick();
              }}
              className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#FF5733] px-3 py-2 text-xs font-semibold text-white hover:bg-[#E84926] transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {lang === 'bn'
                  ? `ডাউনলোড (.${item.format.toUpperCase()})`
                  : `Download (.${item.format.toUpperCase()})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleShareClick}
            aria-label={lang === 'bn' ? 'ক্যাপকাটে পাঠান' : 'Share to CapCut'}
            className="flex min-h-[42px] items-center justify-center gap-1 rounded-lg border border-[#28303D] bg-[#191E28] px-3 py-2 text-xs font-medium text-[#E6EDF3] hover:border-emerald-400/50 hover:text-emerald-300"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'শেয়ার' : 'Share'}</span>
          </button>

          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(item.id)}
              aria-label={lang === 'bn' ? 'ভিডিও মুছুন' : 'Delete video'}
              className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-[#28303D] bg-[#191E28] text-[#8B949E] hover:border-red-500/40 hover:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>

        {statusNote && <p className="text-xs text-emerald-400">{statusNote}</p>}
      </div>
    </div>
  );
}

export function GalleryView({ lang, items, onDelete, onGoToEffects }: GalleryViewProps) {
  return (
    <div className="mx-auto max-w-[1240px] space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#21262D] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {lang === 'bn' ? 'ভিডিও গ্যালারি' : 'Video Gallery'}
          </h1>
          <p className="text-sm text-[#8B949E]">
            {lang === 'bn'
              ? 'শুধুমাত্র আপনার আপলোড ও রেন্ডার করা ভিডিওগুলো এখানে দেখা যাচ্ছে।'
              : 'Showing only your uploaded and rendered videos.'}
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[#21262D] bg-[#141820] px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#28303D] bg-[#191E28] text-[#8B949E]">
            <Film className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-white">
            {lang === 'bn' ? 'এখনো কোনো ভিডিও নেই' : 'No videos uploaded or rendered yet'}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-[#8B949E]">
            {lang === 'bn'
              ? 'যেকোনো ইফেক্টে ক্লিক করে ভিডিও তৈরি করুন অথবা অ্যাডমিন প্যানেল থেকে ভিডিও আপলোড করুন।'
              : 'Click any uploaded effect to customize and render a video, or upload a video from the Admin Panel.'}
          </p>
          <button
            type="button"
            onClick={onGoToEffects}
            className="mt-6 min-h-[44px] rounded-lg bg-[#FF5733] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E84926]"
          >
            {lang === 'bn' ? 'ইফেক্টস দেখুন' : 'Browse Effects'}
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((item) => (
              <VideoGalleryCard key={item.id} item={item} lang={lang} onDelete={onDelete} />
            ))}
          </div>

          <div className="rounded-xl border border-[#21262D] bg-[#141820] p-4 text-xs text-[#C9D1D9] space-y-1">
            <div className="font-semibold text-white">
              {lang === 'bn'
                ? 'CapCut / ভিডিও এডিটরে ইমপোর্ট করার নিয়ম:'
                : 'How to import into CapCut / video editors:'}
            </div>
            <p>
              {lang === 'bn'
                ? '১. ডাউনলোড (.MP4) বাটনে চাপলে ভিডিওটি .mp4 ফরম্যাটে Downloads ফোল্ডারে সেভ হবে (অথবা "শেয়ার" বাটন দিয়ে সরাসরি CapCut-এ পাঠান)।'
                : '1. Tap Download (.MP4) to save a real .mp4 file to Downloads (or tap Share to send straight into CapCut).'}
            </p>
            <p>
              {lang === 'bn'
                ? '২. CapCut > New Project > Overlay > Add Overlay থেকে ভিডিওটি নিন। গ্রিন স্ক্রিন হলে Cutout > Chroma Key দিয়ে সবুজ রঙ সরিয়ে দিন।'
                : '2. In CapCut: New Project > Overlay > Add Overlay > select the .mp4 clip. For Green Screen, use Cutout > Chroma Key.'}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
