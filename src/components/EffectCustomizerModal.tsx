import {
  Check,
  Code2,
  Download,
  Film,
  ImagePlus,
  Layers,
  RotateCcw,
  Share2,
  Sparkles,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import { ANIMATION_TEMPLATES, AUDIO_PRESETS, FONT_OPTIONS } from '../data/presets';
import {
  ExportProgress,
  ExportResult,
  exportHtmlEffectWithFfmpeg,
} from '../engine/videoExporter';
import {
  AdminMotionTemplateRecord,
  AnimationTemplateId,
  AspectRatio,
  AudioPresetId,
  BackgroundModelId,
  ExportFormatOption,
  ExportQuality,
  SavedExportRecord,
  StudioLang,
} from '../types/studio';
import {
  ALL_BACKGROUND_SWATCHES,
  getBackgroundModelById,
  ICONIC_BACKGROUND_MODELS,
} from '../utils/backgroundModels';
import { formatFileSize, shareVideoFileToApps } from '../utils/galleryStore';
import {
  buildCustomizableEffectDocument,
  extractDefaultTextFromHtml,
  extractEditableElementsFromHtml,
  extractEditableMediaSlotsFromHtml,
} from '../utils/htmlEffectBuilder';

interface EffectCustomizerModalProps {
  lang: StudioLang;
  effect: AdminMotionTemplateRecord | null;
  onClose: () => void;
  onSaveExportedRecord: (record: SavedExportRecord) => Promise<void>;
  onEditCodeInAdmin?: (effect: AdminMotionTemplateRecord) => void;
}

const TEXT_SWATCH_COLORS = ['#FFE600', '#FFFFFF', '#FF5733', '#00E5FF', '#FF3B8B', '#111827'];

export function EffectCustomizerModal({
  lang,
  effect,
  onClose,
  onSaveExportedRecord,
  onEditCodeInAdmin,
}: EffectCustomizerModalProps) {
  const [customText, setCustomText] = useState<string>('');
  const [slotTexts, setSlotTexts] = useState<Record<string, string>>({});
  const [slotMediaUrls, setSlotMediaUrls] = useState<Record<string, string>>({});
  const [fontId, setFontId] = useState<string>(FONT_OPTIONS[0].id);
  const [textColor, setTextColor] = useState<string>('#FFE600');
  const [fontSize, setFontSize] = useState<number>(64);
  const [motionModel, setMotionModel] = useState<'original' | AnimationTemplateId>('original');
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);

  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [durationSec, setDurationSec] = useState<number>(2);
  const [exportQuality, setExportQuality] = useState<ExportQuality>('720p');
  const [backgroundModel, setBackgroundModel] = useState<BackgroundModelId>('solid-color');
  const [customBgColor, setCustomBgColor] = useState<string>('#000000');
  const [audioPresetId, setAudioPresetId] = useState<Exclude<AudioPresetId, 'custom'>>('whoosh-pop');

  const [replaySeed, setReplaySeed] = useState<number>(0);

  const [isRendering, setIsRendering] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [renderResult, setRenderResult] = useState<ExportResult | null>(null);
  const [resultBlobUrl, setResultBlobUrl] = useState<string>('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!renderResult?.blob) {
      setResultBlobUrl('');
      return;
    }
    const url = URL.createObjectURL(renderResult.blob);
    setResultBlobUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [renderResult]);

  const editableSlots = useMemo(
    () => (effect ? extractEditableElementsFromHtml(effect.htmlCode) : []),
    [effect],
  );

  const editableMediaSlots = useMemo(
    () => (effect ? extractEditableMediaSlotsFromHtml(effect.htmlCode) : []),
    [effect],
  );

  useEffect(() => {
    if (!effect) return;
    const slots = extractEditableElementsFromHtml(effect.htmlCode);
    const initialSlots: Record<string, string> = {};
    slots.forEach((slot) => {
      initialSlots[slot.slotId] = '';
    });
    setSlotTexts(initialSlots);
    setSlotMediaUrls({});
    setCustomText('');
    setAspectRatio(effect.aspectRatio || '9:16');
    setMotionModel('original');
    setSpeedMultiplier(1);
    setRenderResult(null);
    setRenderError(null);
    setSaveFeedback(null);
    setReplaySeed((s) => s + 1);
  }, [effect]);

  const activeFont = useMemo(
    () => FONT_OPTIONS.find((f) => f.id === fontId) ?? FONT_OPTIONS[0],
    [fontId],
  );

  const activeBgModel = useMemo(() => getBackgroundModelById(backgroundModel), [backgroundModel]);

  const srcDoc = useMemo(() => {
    if (!effect) return '';
    return buildCustomizableEffectDocument(effect.htmlCode, effect.cssCode, effect.jsCode, {
      customText,
      slotTexts,
      slotMediaUrls,
      fontFamily: activeFont.family,
      textColor,
      fontSize: Math.max(24, Math.round(fontSize * 0.65)),
      photoUrl: null,
      motionModel,
      speedMultiplier,
    });
  }, [
    effect,
    customText,
    slotTexts,
    slotMediaUrls,
    activeFont.family,
    textColor,
    fontSize,
    motionModel,
    speedMultiplier,
  ]);

  if (!effect) return null;

  const handleUploadCodeMediaSlot = (slotId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        setSlotMediaUrls((prev) => ({ ...prev, [slotId]: dataUrl }));
        setReplaySeed((s) => s + 1);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRenderVideo = async () => {
    if (isRendering) return;
    const exportOption: ExportFormatOption =
      backgroundModel === 'alpha' ? 'webm-alpha' : 'mp4-custom';

    const targetFps = durationSec <= 2 ? 20 : 24;
    setIsRendering(true);
    setRenderError(null);
    setSaveFeedback(null);
    setRenderResult(null);
    setProgress({ phase: 'fonts', currentFrame: 0, totalFrames: Math.round(durationSec * targetFps) });

    const primarySlotId = editableSlots[0]?.slotId;
    const resolvedPrimaryText =
      customText.trim() || editableSlots[0]?.defaultText || extractDefaultTextFromHtml(effect.htmlCode);

    const resolvedMultiSectionText = (() => {
      if (editableSlots.length <= 1) return resolvedPrimaryText;
      const parts = editableSlots.map((slot, idx) => {
        if (idx === 0 && primarySlotId) {
          return (slotTexts[primarySlotId] ?? customText).trim() || slot.defaultText;
        }
        return (slotTexts[slot.slotId] ?? '').trim() || slot.defaultText;
      });
      return parts.join('\n');
    })();

    try {
      const { result, configSnapshot } = await exportHtmlEffectWithFfmpeg(
        {
          title: effect.title,
          text: resolvedMultiSectionText,
          customText,
          slotTexts,
          slotMediaUrls,
          fontId,
          textColor,
          fontSize,
          motionModel,
          speedMultiplier,
          aspectRatio,
          exportQuality,
          fps: targetFps,
          durationSec,
          exportOption,
          backgroundModel,
          customBgColor,
          photoUrl: null,
          audioPresetId,
          htmlCode: effect.htmlCode,
          cssCode: effect.cssCode,
          jsCode: effect.jsCode,
        },
        (prog) => setProgress(prog),
      );

      setRenderResult(result);

      try {
        const dlUrl = URL.createObjectURL(result.blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = result.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 60000);
        setSaveFeedback(
          lang === 'bn'
            ? `সম্পন্ন (${(result.renderMs / 1000).toFixed(1)}s) — ভিডিও সরাসরি ডাউনলোড হচ্ছে!`
            : `Done (${(result.renderMs / 1000).toFixed(1)}s) — Downloading directly!`,
        );
      } catch {
        // Fallback manual download button remains visible
      }

      const cleanTitle =
        (customText.split('\n')[0] || effect.title || 'HTML Effect').trim().slice(0, 32);

      const record: SavedExportRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: cleanTitle,
        createdAt: Date.now(),
        format: result.format,
        backgroundMode: result.backgroundUsed,
        width: result.width,
        height: result.height,
        fps: result.fps,
        durationSec: result.durationSec,
        sizeBytes: result.sizeBytes,
        renderMs: result.renderMs,
        hasAudio: result.hasAudio,
        blob: result.blob,
        configSnapshot,
      };

      await onSaveExportedRecord(record);
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Failed to render effect video.');
    } finally {
      setIsRendering(false);
    }
  };

  const handleShareToEditors = async () => {
    if (!renderResult) return;
    const status = await shareVideoFileToApps(
      renderResult.blob,
      renderResult.filename,
      effect.title,
    );
    if (status === 'shared') {
      setSaveFeedback(
        lang === 'bn'
          ? 'CapCut / InShot / VN শেয়ার মেনুতে পাঠানো হয়েছে!'
          : 'Sent to CapCut / InShot / VN share sheet!',
      );
    } else if (status === 'unsupported') {
      setSaveFeedback(
        lang === 'bn'
          ? 'সরাসরি ডাউনলোড বাটনে ট্যাপ করে সেভ করুন এবং যেকোনো ভিডিও এডিটরে ইমপোর্ট করুন।'
          : 'Tap Download and import into your video editing app.',
      );
    }
  };

  const pct =
    progress && progress.totalFrames > 0
      ? Math.round((progress.currentFrame / progress.totalFrames) * 100)
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={effect.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[94vh] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl border border-[#28303D] bg-[#0D1015] shadow-2xl">
        {/* Clean Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#21262D] bg-[#141820] px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2 className="truncate font-display text-base sm:text-lg font-bold text-white">
              {effect.title}
            </h2>
            <p className="text-xs text-[#8B949E]">
              {lang === 'bn'
                ? 'টেক্সট, আধুনিক ব্যাকগ্রাউন্ড মডেল ও ফন্ট ঠিক করে দ্রুত ভিডিও তৈরি করুন'
                : 'Customize text, iconic background models, and font, then export'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onEditCodeInAdmin && (
              <button
                type="button"
                onClick={() => onEditCodeInAdmin(effect)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-1.5 text-xs font-medium text-[#E6EDF3] hover:border-[#FF5733]"
              >
                <Code2 className="h-3.5 w-3.5 text-[#FF5733]" />
                <span className="hidden sm:inline">{lang === 'bn' ? 'কোড' : 'Code'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close customizer"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#28303D] bg-[#0D1015] text-[#C9D1D9] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-12 gap-5 overflow-y-auto p-4 sm:p-6">
          {/* Left: Live Stage */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#8B949E]">
                {lang === 'bn' ? 'লাইভ প্রিভিউ' : 'Live Preview'}
              </span>

              <button
                type="button"
                onClick={() => setReplaySeed((s) => s + 1)}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[#28303D] bg-[#141820] px-2.5 py-1 text-[11px] font-medium text-white hover:border-[#FF5733]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{lang === 'bn' ? 'রিপ্লে' : 'Replay'}</span>
              </button>
            </div>

            <div className="flex items-center justify-center rounded-xl border border-[#242B36] bg-[#080A0E] p-3">
              <div
                className={`relative overflow-hidden rounded-lg border border-[#30363D] ${
                  activeBgModel.isAlpha ? 'alpha-checkerboard' : ''
                }`}
                style={{
                  ...activeBgModel.getPreviewStyle(customBgColor),
                  aspectRatio:
                    aspectRatio === '9:16'
                      ? '9 / 16'
                      : aspectRatio === '16:9'
                        ? '16 / 9'
                        : '1 / 1',
                  height: aspectRatio === '16:9' ? 'auto' : '420px',
                  width: aspectRatio === '16:9' ? '100%' : 'auto',
                  maxWidth: '100%',
                }}
              >
                <iframe
                  key={`${effect.id}-${replaySeed}`}
                  title="Customized HTML Effect Live Preview"
                  sandbox="allow-scripts"
                  srcDoc={srcDoc}
                  className="h-full w-full border-0 bg-transparent"
                />
              </div>
            </div>
          </div>

          {/* Right: Clean 4-Step Controls */}
          <div className="lg:col-span-7 space-y-5">
            {/* 1. Text Customization */}
            <div className="rounded-xl border border-[#21262D] bg-[#141820] p-4 space-y-3">
              <label
                htmlFor="fx-custom-text-input"
                className="flex items-center gap-2 text-xs font-semibold text-white"
              >
                <Type className="h-4 w-4 text-[#FF5733]" />
                <span>{lang === 'bn' ? '১. টেক্সট লিখুন' : '1. Edit Text'}</span>
              </label>

              <textarea
                id="fx-custom-text-input"
                rows={2}
                value={customText}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomText(val);
                  const primaryId = editableSlots[0]?.slotId;
                  if (primaryId) {
                    setSlotTexts((prev) => ({ ...prev, [primaryId]: val }));
                  }
                }}
                placeholder={
                  editableSlots[0]?.defaultText ||
                  (lang === 'bn' ? 'আপনার টেক্সট লিখুন...' : 'Type your text...')
                }
                className="w-full resize-none rounded-lg border border-[#28303D] bg-[#0D1015] p-3 text-sm text-white placeholder-[#6E7681] focus:border-[#FF5733] focus:outline-none"
              />

              {editableSlots.slice(1).length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[200px] overflow-y-auto pr-1">
                  {editableSlots.slice(1).map((slot, idx) => (
                    <input
                      key={slot.slotId}
                      type="text"
                      value={slotTexts[slot.slotId] ?? ''}
                      onChange={(e) =>
                        setSlotTexts((prev) => ({
                          ...prev,
                          [slot.slotId]: e.target.value,
                        }))
                      }
                      placeholder={
                        lang === 'bn'
                          ? `সেকশন ${idx + 2}: ${slot.defaultText}`
                          : `${slot.label}: ${slot.defaultText}`
                      }
                      className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2 text-xs text-white placeholder-[#6E7681] focus:border-[#FF5733] focus:outline-none"
                    />
                  ))}
                </div>
              )}

              {editableMediaSlots.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {editableMediaSlots.map((media, idx) => {
                    const uploadedSrc = slotMediaUrls[media.slotId];
                    return (
                      <div
                        key={media.slotId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#28303D] bg-[#0D1015] p-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {uploadedSrc ? (
                            <img
                              src={uploadedSrc}
                              alt={media.label}
                              className="h-9 w-9 shrink-0 rounded object-cover"
                            />
                          ) : (
                            <ImagePlus className="h-4 w-4 shrink-0 text-[#8B949E]" />
                          )}
                          <span className="truncate text-xs text-[#E6EDF3]">
                            {lang === 'bn' ? `টেমপ্লেট মেটেরিয়াল ${idx + 1}` : media.label}
                          </span>
                        </div>
                        <label className="cursor-pointer rounded-md bg-[#252C38] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#313A4A]">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleUploadCodeMediaSlot(media.slotId, e)}
                            className="hidden"
                          />
                          <span>{uploadedSrc ? (lang === 'bn' ? 'বদলান' : 'Swap') : lang === 'bn' ? 'বসান' : 'Pick'}</span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Modern Background Studio (Iconic Models + Full All-Color Spectrum) */}
            <div className="rounded-xl border border-[#21262D] bg-[#141820] p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Layers className="h-4 w-4 text-[#FF5733]" />
                  <span>
                    {lang === 'bn'
                      ? '২. আধুনিক ব্যাকগ্রাউন্ড মডেল ও সব কালার'
                      : '2. Iconic Background Models & All Colors'}
                  </span>
                </div>
                <span className="font-mono-tabular text-[11px] text-[#8B949E]">
                  {activeBgModel.isAlpha
                    ? 'Alpha'
                    : backgroundModel === 'solid-color'
                      ? customBgColor.toUpperCase()
                      : lang === 'bn'
                        ? activeBgModel.nameBn
                        : activeBgModel.nameEn}
                </span>
              </div>

              {/* Iconic Models Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ICONIC_BACKGROUND_MODELS.map((model) => {
                  const selected = backgroundModel === model.id;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => setBackgroundModel(model.id)}
                      className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                        selected
                          ? 'border-[#FF5733] ring-1 ring-[#FF5733]'
                          : 'border-[#28303D] bg-[#0D1015] hover:border-[#3A4556]'
                      }`}
                    >
                      <div
                        className={`h-10 w-full border-b border-[#21262D] ${
                          model.isAlpha ? 'alpha-checkerboard' : ''
                        }`}
                        style={model.getPreviewStyle(customBgColor)}
                      />
                      <div className="flex items-center justify-between gap-1 bg-[#0D1015] px-2.5 py-1.5">
                        <span className="truncate text-[11px] font-semibold text-white">
                          {lang === 'bn' ? model.nameBn : model.nameEn}
                        </span>
                        <span className="font-mono-tabular text-[9px] text-[#8B949E]">
                          {model.badge}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Full Color Swatches + Rainbow Spectrum Picker */}
              <div className="rounded-lg border border-[#242B36] bg-[#0D1015] p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[#9DA7B3]">
                  <span>
                    {lang === 'bn'
                      ? 'সব কালার (রিমুভ করার জন্য গ্রিন/ব্লু বা যেকোনো ব্যাকগ্রাউন্ড কালার):'
                      : 'All Colors (Green/Blue Chroma or any solid background color):'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {ALL_BACKGROUND_SWATCHES.map((sw) => {
                    const isActiveSwatch =
                      backgroundModel === 'solid-color' &&
                      customBgColor.toUpperCase() === sw.hex;
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        title={lang === 'bn' ? sw.labelBn : sw.labelEn}
                        onClick={() => {
                          setCustomBgColor(sw.hex);
                          setBackgroundModel('solid-color');
                        }}
                        className={`h-7 w-7 rounded-md border transition-transform ${
                          isActiveSwatch
                            ? 'scale-110 border-white ring-2 ring-[#FF5733]'
                            : 'border-[#364152] hover:scale-105'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#364152] bg-[#141820] px-2 py-1 text-[11px] text-white hover:border-[#FF5733]">
                    <input
                      type="color"
                      value={customBgColor}
                      onChange={(e) => {
                        setCustomBgColor(e.target.value);
                        setBackgroundModel('solid-color');
                      }}
                      aria-label="Pick any color"
                      className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span>{lang === 'bn' ? 'সব রঙ' : 'Spectrum'}</span>
                  </label>
                </div>
              </div>
            </div>

            {/* 3. Animation Model, Font & Text Style */}
            <div className="rounded-xl border border-[#21262D] bg-[#141820] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-[#FF5733]" />
                  <span>{lang === 'bn' ? '৩. টেক্সট স্টাইল ও মোশন' : '3. Text Style & Motion'}</span>
                </div>
                <span className="font-mono-tabular text-xs text-[#8B949E]">
                  {speedMultiplier.toFixed(1)}x
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={motionModel}
                  onChange={(e) => {
                    setMotionModel(e.target.value as 'original' | AnimationTemplateId);
                    setReplaySeed((s) => s + 1);
                  }}
                  aria-label="Motion template"
                  className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2 text-xs text-white"
                >
                  <option value="original">
                    {lang === 'bn' ? 'অরিজিনাল HTML মোশন' : 'Original HTML Motion'}
                  </option>
                  {ANIMATION_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {lang === 'bn' ? tpl.nameBn : tpl.nameEn}
                    </option>
                  ))}
                </select>

                <select
                  value={fontId}
                  onChange={(e) => {
                    setFontId(e.target.value);
                    setReplaySeed((s) => s + 1);
                  }}
                  aria-label="Font family"
                  className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] px-3 py-2 text-xs text-white"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1.5">
                  {TEXT_SWATCH_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTextColor(c)}
                      aria-label={`Text color ${c}`}
                      className={`h-7 w-7 rounded-md border ${
                        textColor.toUpperCase() === c
                          ? 'border-white ring-2 ring-[#FF5733]'
                          : 'border-[#30363D]'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={textColor}
                    onChange={(e) => setTextColor(e.target.value)}
                    aria-label="Custom text color"
                    className="h-7 w-8 cursor-pointer rounded border border-[#30363D] bg-transparent"
                  />
                </div>

                <div className="flex items-center gap-2 min-w-[160px]">
                  <span className="text-xs text-[#8B949E]">
                    {lang === 'bn' ? 'সাইজ:' : 'Size:'}
                  </span>
                  <input
                    type="range"
                    min={36}
                    max={110}
                    step={2}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="flex-1 accent-[#FF5733]"
                  />
                  <span className="font-mono-tabular text-xs text-white w-10 text-right">
                    {fontSize}px
                  </span>
                </div>
              </div>
            </div>

            {/* 4. Render & Direct Connect */}
            <div className="rounded-xl border border-[#21262D] bg-[#141820] p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                  aria-label="Aspect Ratio"
                  className="rounded-lg border border-[#28303D] bg-[#0D1015] px-2.5 py-2 text-xs text-white"
                >
                  <option value="9:16">9:16</option>
                  <option value="1:1">1:1</option>
                  <option value="16:9">16:9</option>
                </select>

                <div className="flex gap-1">
                  <select
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    aria-label="Duration"
                    className="w-1/2 rounded-lg border border-[#28303D] bg-[#0D1015] px-2 py-2 text-xs text-white"
                  >
                    <option value={2}>2s</option>
                    <option value={3}>3s</option>
                    <option value={4}>4s</option>
                    <option value={5}>5s</option>
                  </select>
                  <select
                    value={exportQuality}
                    onChange={(e) => setExportQuality(e.target.value as ExportQuality)}
                    aria-label="Quality"
                    className="w-1/2 rounded-lg border border-[#28303D] bg-[#0D1015] px-2 py-2 text-xs text-white"
                  >
                    <option value="480p">480p</option>
                    <option value="720p">720p</option>
                    <option value="1080p">1080p</option>
                  </select>
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-[#28303D] bg-[#0D1015] px-2">
                  <Volume2 className="h-3.5 w-3.5 text-[#8B949E] shrink-0" />
                  <select
                    value={audioPresetId}
                    onChange={(e) =>
                      setAudioPresetId(e.target.value as Exclude<AudioPresetId, 'custom'>)
                    }
                    aria-label="Audio preset"
                    className="w-full bg-transparent py-2 text-xs text-white focus:outline-none"
                  >
                    {AUDIO_PRESETS.map((a) => (
                      <option key={a.id} value={a.id} className="bg-[#0D1015]">
                        {lang === 'bn' ? a.nameBn : a.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={isRendering}
                onClick={handleRenderVideo}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF5733] px-5 py-3 text-sm font-semibold text-white hover:bg-[#E84926] active:scale-[0.99] disabled:opacity-60"
              >
                {isRendering ? (
                  <>
                    <Film className="h-4 w-4 animate-pulse" />
                    <span>
                      {progress?.phase === 'encoding'
                        ? lang === 'bn'
                          ? 'ডাউনলোড প্রস্তুত হচ্ছে...'
                          : 'Preparing download...'
                        : `${lang === 'bn' ? 'রেন্ডার হচ্ছে' : 'Rendering'} ${pct}%`}
                    </span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>
                      {backgroundModel === 'alpha'
                        ? lang === 'bn'
                          ? `ব্যাকগ্রাউন্ড ছাড়া ডাউনলোড (${exportQuality})`
                          : `Download Transparent (${exportQuality})`
                        : lang === 'bn'
                          ? `ভিডিও ডাউনলোড (.MP4 · ${exportQuality})`
                          : `Download Video (.MP4 · ${exportQuality})`}
                    </span>
                  </>
                )}
              </button>

              {isRendering && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#0D1015]">
                  <div
                    className="h-full bg-[#FF5733] transition-all duration-150"
                    style={{ width: `${progress?.phase === 'encoding' ? 100 : pct}%` }}
                  />
                </div>
              )}

              {renderError && (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                  {renderError}
                </p>
              )}

              {renderResult && (
                <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <Check className="h-4 w-4" />
                      <span className="font-mono-tabular">
                        {renderResult.format.toUpperCase()} · {renderResult.width}×{renderResult.height} ·{' '}
                        {formatFileSize(renderResult.sizeBytes)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={resultBlobUrl}
                        download={renderResult.filename}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{lang === 'bn' ? 'ডাউনলোড' : 'Download'}</span>
                      </a>

                      <button
                        type="button"
                        onClick={handleShareToEditors}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-[#0D1015] px-3.5 py-1.5 text-xs font-semibold text-emerald-200 hover:border-emerald-300"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>{lang === 'bn' ? 'CapCut / এডিটর' : 'Send to Editor'}</span>
                      </button>
                    </div>
                  </div>

                  {resultBlobUrl && (
                    <video
                      src={resultBlobUrl}
                      controls
                      playsInline
                      loop
                      muted
                      className={`max-h-[190px] w-full rounded-lg border border-[#28303D] object-contain ${
                        renderResult.backgroundUsed === 'transparent'
                          ? 'alpha-checkerboard'
                          : 'bg-black'
                      }`}
                    />
                  )}
                </div>
              )}

              {saveFeedback && <p className="text-xs text-emerald-300">{saveFeedback}</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
