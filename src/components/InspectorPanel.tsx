import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Download,
  Film,
  Music,
  Palette,
  Share2,
  Sliders,
  Sparkles,
  Type,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { ChangeEvent, useRef, useState } from 'react';
import {
  ANIMATION_TEMPLATES,
  AUDIO_PRESETS,
  FONT_OPTIONS,
  QUICK_TEXT_PRESETS,
  UI_COPY,
  getExportDimensions,
} from '../data/presets';
import { previewAudioPreset } from '../engine/audioSynth';
import { ExportProgress, ExportResult } from '../engine/videoExporter';
import {
  AspectRatio,
  AudioPresetId,
  ExportFormatOption,
  ExportQuality,
  StudioLang,
  TextAlign,
  TextProjectConfig,
} from '../types/studio';
import { formatFileSize, shareOrSaveToDeviceGallery } from '../utils/galleryStore';

export type InspectorTab = 'text' | 'animation' | 'style' | 'export';

interface ScriptIdea {
  title: string;
  overlayText: string;
  recommendedAnimation: TextProjectConfig['animationId'];
  recommendedAudio: AudioPresetId;
  hookNote: string;
}

interface InspectorPanelProps {
  config: TextProjectConfig;
  lang: StudioLang;
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  onUpdateConfig: (patch: Partial<TextProjectConfig>, restartAnimation?: boolean) => void;
  onRenderVideo: (exportOption: ExportFormatOption) => void;
  isRendering: boolean;
  exportProgress: ExportProgress | null;
  lastExport: ExportResult | null;
  renderError: string | null;
  onOpenCapCutGuide: () => void;
  customAudioFile: File | null;
  onChangeCustomAudio: (file: File | null) => void;
}

const COLOR_SWATCHES = ['#FFFFFF', '#FFE600', '#FF5733', '#00E5FF', '#FF3B8B', '#111827'];

export function InspectorPanel({
  config,
  lang,
  activeTab,
  onChangeTab,
  onUpdateConfig,
  onRenderVideo,
  isRendering,
  exportProgress,
  lastExport,
  renderError,
  onOpenCapCutGuide,
  customAudioFile,
  onChangeCustomAudio,
}: InspectorPanelProps) {
  const copy = UI_COPY[lang];
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const stopPreviewRef = useRef<(() => void) | null>(null);

  const [exportFormatOption, setExportFormatOption] = useState<ExportFormatOption>(
    config.backgroundMode === 'blue'
      ? 'mp4-blue'
      : config.backgroundMode === 'green'
        ? 'mp4-green'
        : 'webm-alpha',
  );
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // AI Script Generator state
  const [aiTopic, setAiTopic] = useState('');
  const [aiTone, setAiTone] = useState('Viral Reels Hook');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiIdeas, setAiIdeas] = useState<ScriptIdea[]>([]);

  const tabs: Array<{ id: InspectorTab; label: string; icon: typeof Type }> = [
    { id: 'text', label: copy.tabText, icon: Type },
    { id: 'animation', label: copy.tabAnim, icon: Sparkles },
    { id: 'style', label: copy.tabStyle, icon: Palette },
    { id: 'export', label: copy.tabExport, icon: Sliders },
  ];

  const { width: outW, height: outH } = getExportDimensions(
    config.aspectRatio,
    config.exportQuality,
  );

  const handleSaveExport = async () => {
    if (!lastExport) return;
    const outcome = await shareOrSaveToDeviceGallery(lastExport.blob, lastExport.filename);
    setSaveFeedback(
      outcome === 'shared'
        ? lang === 'bn'
          ? 'ফোনের শেয়ার / গ্যালারি অপশন খোলা হয়েছে'
          : 'Opened device save/share sheet'
        : lang === 'bn'
          ? 'ভিডিও ফাইল ডাউনলোড হয়েছে'
          : 'Video downloaded to device',
    );
    setTimeout(() => setSaveFeedback(null), 3500);
  };

  const handleGenerateAiScript = async () => {
    if (!aiTopic.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: aiTopic.trim(),
          language: lang,
          tone: aiTone,
        }),
      });
      const data = (await res.json()) as { ideas?: ScriptIdea[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI script.');
      }
      setAiIdeas(data.ideas ?? []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate AI script.');
    } finally {
      setAiLoading(false);
    }
  };

  const handlePreviewAudio = async () => {
    if (stopPreviewRef.current) {
      stopPreviewRef.current();
      stopPreviewRef.current = null;
    }
    stopPreviewRef.current = await previewAudioPreset(
      config.audioPresetId,
      Math.min(3, config.durationSec),
      customAudioFile,
    );
  };

  const handleUploadCustomAudio = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onChangeCustomAudio(file);
    onUpdateConfig({ audioPresetId: 'custom' });
  };

  return (
    <aside className="flex flex-col rounded-xl border border-[#21262D] bg-[#141820]">
      {/* Segmented Inspector Tabs */}
      <div className="grid grid-cols-4 border-b border-[#21262D] p-1.5 gap-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`flex min-h-[44px] flex-col sm:flex-row items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#252C38] text-white'
                  : 'text-[#8B949E] hover:bg-[#1B202A] hover:text-[#E6EDF3]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 p-4 sm:p-5 space-y-6">
        {activeTab === 'text' && (
          <>
            {/* AI Script Generator */}
            <div className="rounded-xl border border-[#28303D] bg-[#0D1015] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Wand2 className="h-3.5 w-3.5 text-[#FF5733]" />
                  {lang === 'bn' ? 'AI স্ক্রিপ্ট জেনারেটর' : 'AI Script Generator'}
                </span>
                <select
                  value={aiTone}
                  onChange={(e) => setAiTone(e.target.value)}
                  className="rounded-md border border-[#28303D] bg-[#141820] px-2 py-1 text-[11px] text-[#C9D1D9] focus:outline-none"
                >
                  <option value="Viral Reels Hook">Reels Hook</option>
                  <option value="Storytelling Vlog">Vlog Story</option>
                  <option value="Tech Review">Tech Review</option>
                  <option value="Motivational Quote">Quote</option>
                </select>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'বিষয় লিখুন (যেমন: চায়ের ভ্লগ, মোবাইল টিপস)...'
                      : 'Topic (e.g. street food vlog, camera tips)...'
                  }
                  className="flex-1 rounded-lg border border-[#28303D] bg-[#141820] px-3 py-2 text-xs text-white placeholder-[#6E7681] focus:border-[#FF5733] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={aiLoading || !aiTopic.trim()}
                  onClick={handleGenerateAiScript}
                  className="min-h-[38px] rounded-lg bg-[#FF5733] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E84926] disabled:opacity-50 whitespace-nowrap"
                >
                  {aiLoading ? '...' : lang === 'bn' ? 'তৈরি করুন' : 'Generate'}
                </button>
              </div>

              {aiError && <p className="text-[11px] text-red-300">{aiError}</p>}

              {aiIdeas.length > 0 && (
                <div className="space-y-2 pt-1">
                  {aiIdeas.map((idea, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        onUpdateConfig(
                          {
                            text: idea.overlayText,
                            animationId: idea.recommendedAnimation,
                            audioPresetId: idea.recommendedAudio,
                          },
                          true,
                        )
                      }
                      className="w-full rounded-lg border border-[#242B36] bg-[#141820] p-2.5 text-left hover:border-[#FF5733] transition-colors"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#FF5733]">
                        <span>{idea.title}</span>
                        <span className="font-mono-tabular text-[#8B949E]">
                          {idea.recommendedAnimation}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-line text-xs text-white">
                        {idea.overlayText}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#8B949E]">{idea.hookNote}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Presets */}
            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-[#8B949E]">
                {copy.presetsLabel}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {QUICK_TEXT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdateConfig(preset.patch, true)}
                    className="min-h-[40px] rounded-lg border border-[#28303D] bg-[#191E28] px-3 py-2 text-left text-xs font-medium text-[#E6EDF3] transition-colors hover:border-[#FF5733]/60 hover:bg-[#202734] truncate"
                  >
                    {lang === 'bn' ? preset.labelBn : preset.labelEn}
                  </button>
                ))}
              </div>
            </div>

            {/* Text Input */}
            <div className="space-y-2">
              <label htmlFor="overlay-text-input" className="block text-xs font-medium text-[#8B949E]">
                {copy.textInputLabel}
              </label>
              <textarea
                id="overlay-text-input"
                rows={3}
                value={config.text}
                onChange={(e) => onUpdateConfig({ text: e.target.value })}
                placeholder={lang === 'bn' ? 'এখানে টেক্সট লিখুন...' : 'Type your text...'}
                className="w-full rounded-lg border border-[#28303D] bg-[#0D1015] px-3.5 py-2.5 text-base text-white placeholder-[#6E7681] focus:border-[#FF5733] focus:outline-none"
              />
            </div>

            {/* Font Selection */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#8B949E]">{copy.fontLabel}</span>
                <span className="text-[11px] text-[#6E7681]">
                  {lang === 'bn' ? 'বাংলা + English' : 'Bengali + Latin'}
                </span>
              </div>
              <div className="grid max-h-[210px] grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto pr-1">
                {FONT_OPTIONS.map((font) => {
                  const selected = config.fontId === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => onUpdateConfig({ fontId: font.id })}
                      className={`flex min-h-[54px] flex-col justify-center rounded-lg border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-[#FF5733] bg-[#FF5733]/10 text-white'
                          : 'border-[#28303D] bg-[#191E28] text-[#C9D1D9] hover:border-[#3A4454]'
                      }`}
                    >
                      <span
                        className="truncate text-sm leading-tight"
                        style={{ fontFamily: font.family, fontWeight: font.weight }}
                      >
                        {font.sample}
                      </span>
                      <span className="mt-0.5 text-[11px] text-[#8B949E] truncate">
                        {font.name} · {font.category === 'bengali' ? 'BN' : 'EN'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size & Alignment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-[#21262D]">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8B949E]">{copy.fontSizeLabel}</span>
                  <span className="font-mono-tabular text-white">{config.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={36}
                  max={130}
                  value={config.fontSize}
                  onChange={(e) => onUpdateConfig({ fontSize: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs text-[#8B949E]">{copy.alignLabel}</span>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#28303D] bg-[#0D1015] p-1">
                  {(
                    [
                      { id: 'left', icon: AlignLeft },
                      { id: 'center', icon: AlignCenter },
                      { id: 'right', icon: AlignRight },
                    ] as Array<{ id: TextAlign; icon: typeof AlignLeft }>
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = config.align === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onUpdateConfig({ align: item.id })}
                        aria-label={`Align ${item.id}`}
                        className={`flex min-h-[36px] items-center justify-center rounded-md transition-colors ${
                          active ? 'bg-[#252C38] text-white' : 'text-[#8B949E] hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'animation' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ANIMATION_TEMPLATES.map((tpl) => {
                const selected = config.animationId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onUpdateConfig({ animationId: tpl.id }, true)}
                    className={`flex flex-col justify-between rounded-lg border p-3 text-left transition-colors ${
                      selected
                        ? 'border-[#FF5733] bg-[#FF5733]/10'
                        : 'border-[#28303D] bg-[#191E28] hover:border-[#3A4454]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">
                        {lang === 'bn' ? tpl.nameBn : tpl.nameEn}
                      </span>
                      <span className="text-[11px] font-medium text-[#8B949E] shrink-0">
                        {lang === 'bn' ? tpl.tagBn : tpl.tagEn}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#8B949E]">
                      {lang === 'bn' ? tpl.descBn : tpl.descEn}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-4 pt-3 border-t border-[#21262D]">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8B949E]">{copy.durationLabel}</span>
                  <span className="font-mono-tabular text-white">{config.durationSec.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={6}
                  step={0.5}
                  value={config.durationSec}
                  onChange={(e) => onUpdateConfig({ durationSec: Number(e.target.value) }, true)}
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8B949E]">{copy.posYLabel}</span>
                  <span className="font-mono-tabular text-white">{config.positionY}%</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={82}
                  step={1}
                  value={config.positionY}
                  onChange={(e) => onUpdateConfig({ positionY: Number(e.target.value) })}
                  className="studio-slider w-full"
                />
              </div>
            </div>
          </>
        )}

        {activeTab === 'style' && (
          <div className="space-y-5">
            {/* Text Color */}
            <div className="space-y-2.5">
              <span className="block text-xs font-medium text-[#8B949E]">{copy.textColorLabel}</span>
              <div className="flex flex-wrap items-center gap-2.5">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Color ${hex}`}
                    onClick={() => onUpdateConfig({ textColor: hex })}
                    className={`h-9 w-9 rounded-lg border-2 transition-transform active:scale-95 ${
                      config.textColor.toUpperCase() === hex
                        ? 'border-[#FF5733] scale-105'
                        : 'border-[#30363D]'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <label className="flex h-9 items-center gap-2 rounded-lg border border-[#28303D] bg-[#0D1015] px-2.5 text-xs text-[#C9D1D9] cursor-pointer">
                  <input
                    type="color"
                    value={config.textColor}
                    onChange={(e) => onUpdateConfig({ textColor: e.target.value })}
                    className="h-5 w-5 cursor-pointer bg-transparent border-0 p-0"
                  />
                  <span className="font-mono-tabular">{config.textColor.toUpperCase()}</span>
                </label>
              </div>
            </div>

            {/* Outline Stroke */}
            <div className="space-y-3 pt-4 border-t border-[#21262D]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#8B949E]">{copy.strokeWidthLabel}</span>
                <span className="font-mono-tabular text-xs text-white">{config.strokeWidth}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={18}
                step={1}
                value={config.strokeWidth}
                onChange={(e) => onUpdateConfig({ strokeWidth: Number(e.target.value) })}
                className="studio-slider w-full"
              />
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-[#8B949E]">{copy.strokeColorLabel}</span>
                <label className="flex h-9 items-center gap-2 rounded-lg border border-[#28303D] bg-[#0D1015] px-2.5 text-xs text-[#C9D1D9] cursor-pointer">
                  <input
                    type="color"
                    value={config.strokeColor}
                    onChange={(e) => onUpdateConfig({ strokeColor: e.target.value })}
                    className="h-5 w-5 cursor-pointer bg-transparent border-0 p-0"
                  />
                  <span className="font-mono-tabular">{config.strokeColor.toUpperCase()}</span>
                </label>
              </div>
            </div>

            {/* Background Music & Transition SFX */}
            <div className="space-y-2.5 pt-4 border-t border-[#21262D]">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-[#8B949E]">
                  <Music className="h-3.5 w-3.5 text-[#FF5733]" />
                  {copy.audioLabel}
                </span>
                <button
                  type="button"
                  disabled={config.audioPresetId === 'none'}
                  onClick={handlePreviewAudio}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[#28303D] bg-[#191E28] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#222936] disabled:opacity-40"
                >
                  <Volume2 className="h-3 w-3" />
                  <span>{lang === 'bn' ? 'শুনুন' : 'Preview'}</span>
                </button>
              </div>

              <div className="space-y-1.5">
                {AUDIO_PRESETS.map((preset) => {
                  const selected = config.audioPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateConfig({ audioPresetId: preset.id })}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-[#FF5733] bg-[#FF5733]/10 text-white'
                          : 'border-[#28303D] bg-[#191E28] text-[#C9D1D9] hover:border-[#3A4454]'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold">
                          {lang === 'bn' ? preset.nameBn : preset.nameEn}
                        </div>
                        <div className="text-[11px] text-[#8B949E]">
                          {lang === 'bn' ? preset.descBn : preset.descEn}
                        </div>
                      </div>
                      {selected && <Check className="h-4 w-4 text-[#FF5733] shrink-0" />}
                    </button>
                  );
                })}

                {/* Custom Audio Upload */}
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleUploadCustomAudio}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className={`flex min-h-[42px] w-full items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                    config.audioPresetId === 'custom'
                      ? 'border-[#FF5733] bg-[#FF5733]/10 text-white'
                      : 'border-dashed border-[#30363D] bg-[#0D1015] text-[#C9D1D9] hover:border-[#FF5733]/60'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Upload className="h-3.5 w-3.5 text-[#FF5733] shrink-0" />
                    <span className="truncate">
                      {customAudioFile
                        ? customAudioFile.name
                        : lang === 'bn'
                          ? 'নিজের MP3 / WAV মিউজিক যুক্ত করুন'
                          : 'Upload Custom MP3 / WAV Audio'}
                    </span>
                  </span>
                </button>
              </div>
            </div>

            {/* Line Spacing & Toggles */}
            <div className="space-y-3 pt-4 border-t border-[#21262D]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8B949E]">{copy.lineHeightLabel}</span>
                <span className="font-mono-tabular text-white">{config.lineHeight.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={1.05}
                max={1.85}
                step={0.05}
                value={config.lineHeight}
                onChange={(e) => onUpdateConfig({ lineHeight: Number(e.target.value) })}
                className="studio-slider w-full"
              />

              <div className="flex items-center justify-between min-h-[40px] pt-1">
                <span className="text-sm text-[#E6EDF3]">{copy.shadowToggle}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.shadowEnabled}
                  onClick={() => onUpdateConfig({ shadowEnabled: !config.shadowEnabled })}
                  className={`relative h-7 w-12 rounded-full transition-colors ${
                    config.shadowEnabled ? 'bg-[#FF5733]' : 'bg-[#28303D]'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 translate-y-1 rounded-full bg-white transition-transform ${
                      config.shadowEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between min-h-[40px]">
                <span className="text-sm text-[#E6EDF3]">{copy.bgBoxToggle}</span>
                <div className="flex items-center gap-3">
                  {config.bgBoxEnabled && (
                    <input
                      type="color"
                      value={config.bgBoxColor}
                      onChange={(e) => onUpdateConfig({ bgBoxColor: e.target.value })}
                      aria-label="Caption box color"
                      className="h-7 w-7 cursor-pointer rounded border border-[#30363D] bg-transparent p-0"
                    />
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.bgBoxEnabled}
                    onClick={() => onUpdateConfig({ bgBoxEnabled: !config.bgBoxEnabled })}
                    className={`relative h-7 w-12 rounded-full transition-colors ${
                      config.bgBoxEnabled ? 'bg-[#FF5733]' : 'bg-[#28303D]'
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 translate-y-1 rounded-full bg-white transition-transform ${
                        config.bgBoxEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'export' && (
          <div className="space-y-5">
            {/* Aspect Ratio */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#8B949E]">{copy.ratioLabel}</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: '9:16', label: '9:16 Reels' },
                    { id: '1:1', label: '1:1 Square' },
                    { id: '16:9', label: '16:9 Wide' },
                  ] as Array<{ id: AspectRatio; label: string }>
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onUpdateConfig({ aspectRatio: r.id })}
                    className={`min-h-[42px] rounded-lg border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      config.aspectRatio === r.id
                        ? 'border-[#FF5733] bg-[#FF5733]/10 text-white'
                        : 'border-[#28303D] bg-[#191E28] text-[#C9D1D9] hover:border-[#3A4454]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Render Background & Format (Alpha WebM, Alpha MOV, Green MP4, Blue MP4) */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#8B949E]">
                {lang === 'bn' ? 'আউটপুট ফরম্যাট (FFmpeg)' : 'FFmpeg Output Format'}
              </span>
              <div className="space-y-2">
                {(
                  [
                    {
                      id: 'webm-alpha',
                      bg: 'transparent' as const,
                      title:
                        lang === 'bn'
                          ? 'স্বচ্ছ Alpha WebM (VP9 yuva420p)'
                          : 'Transparent Alpha WebM (VP9)',
                      sub:
                        lang === 'bn'
                          ? 'ক্রোম-কী ছাড়াই সরাসরি স্বচ্ছ ওভারলে (সবচেয়ে ছোট ফাইল)'
                          : 'Direct alpha transparency without Chroma Key',
                    },
                    {
                      id: 'mov-alpha',
                      bg: 'transparent' as const,
                      title:
                        lang === 'bn'
                          ? 'স্বচ্ছ Alpha MOV (RGBA Codec)'
                          : 'Transparent Alpha MOV (RGBA)',
                      sub:
                        lang === 'bn'
                          ? 'লসলেস আলফা চ্যানেল — CapCut ডেস্কটপ ও iOS এর জন্য'
                          : 'Lossless RGBA alpha channel for CapCut Desktop & iOS',
                    },
                    {
                      id: 'mp4-green',
                      bg: 'green' as const,
                      title:
                        lang === 'bn'
                          ? 'গ্রিন স্ক্রিন MP4 (#00FF00)'
                          : 'Green Screen MP4 (#00FF00)',
                      sub:
                        lang === 'bn'
                          ? 'Android ও iPhone CapCut মোবাইল ক্রোম-কী এর জন্য'
                          : 'Universal H.264 MP4 for mobile CapCut Chroma Key',
                    },
                    {
                      id: 'mp4-blue',
                      bg: 'blue' as const,
                      title:
                        lang === 'bn'
                          ? 'ব্লু স্ক্রিন MP4 (#0000FF)'
                          : 'Blue Screen MP4 (#0000FF)',
                      sub:
                        lang === 'bn'
                          ? 'টেক্সটে সবুজ রং থাকলে ব্লু স্ক্রিন ব্যবহার করুন'
                          : 'Use when your text uses green shades',
                    },
                  ] as const
                ).map((opt) => {
                  const selected = exportFormatOption === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setExportFormatOption(opt.id);
                        onUpdateConfig({ backgroundMode: opt.bg });
                      }}
                      className={`flex w-full items-start justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                        selected
                          ? 'border-[#FF5733] bg-[#FF5733]/10'
                          : 'border-[#28303D] bg-[#191E28] hover:border-[#3A4454]'
                      }`}
                    >
                      <div>
                        <div className="text-xs sm:text-sm font-semibold text-white">{opt.title}</div>
                        <div className="mt-0.5 text-xs text-[#8B949E]">{opt.sub}</div>
                      </div>
                      {selected && <Check className="h-4 w-4 shrink-0 text-[#FF5733] mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quality & FPS */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#21262D]">
              <div className="space-y-2">
                <span className="block text-xs text-[#8B949E]">{copy.qualityLabel}</span>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#28303D] bg-[#0D1015] p-1">
                  {(['720p', '1080p'] as ExportQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onUpdateConfig({ exportQuality: q })}
                      className={`min-h-[36px] rounded-md text-xs font-medium ${
                        config.exportQuality === q
                          ? 'bg-[#252C38] text-white'
                          : 'text-[#8B949E] hover:text-white'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs text-[#8B949E]">{copy.fpsLabel}</span>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#28303D] bg-[#0D1015] p-1">
                  {[30, 60].map((fpsVal) => (
                    <button
                      key={fpsVal}
                      type="button"
                      onClick={() => onUpdateConfig({ fps: fpsVal })}
                      className={`min-h-[36px] rounded-md font-mono-tabular text-xs font-medium ${
                        config.fps === fpsVal
                          ? 'bg-[#252C38] text-white'
                          : 'text-[#8B949E] hover:text-white'
                      }`}
                    >
                      {fpsVal}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-xs text-[#8B949E]">
              <span>
                {outW} × {outH} px · {Math.round(config.durationSec * config.fps)}f
              </span>
              <span>
                Audio:{' '}
                {config.audioPresetId === 'custom' && customAudioFile
                  ? customAudioFile.name.slice(0, 16)
                  : config.audioPresetId}
              </span>
            </div>

            {/* Render CTA */}
            <button
              type="button"
              disabled={isRendering}
              onClick={() => onRenderVideo(exportFormatOption)}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF5733] px-4 py-3 text-sm font-semibold text-white transition-all hover:bg-[#E84926] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Film className="h-4 w-4" />
              <span>{isRendering ? copy.encodingFfmpeg : copy.renderAction}</span>
            </button>

            {/* Progress Bar */}
            {isRendering && exportProgress && (
              <div className="space-y-2 rounded-lg border border-[#28303D] bg-[#0D1015] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#E6EDF3]">
                    {exportProgress.phase === 'encoding'
                      ? copy.encodingFfmpeg
                      : `${copy.renderingFrames} (${exportProgress.currentFrame}/${exportProgress.totalFrames})`}
                  </span>
                  <span className="font-mono-tabular text-[#FF5733]">
                    {exportProgress.phase === 'encoding'
                      ? '95%'
                      : `${Math.round((exportProgress.currentFrame / exportProgress.totalFrames) * 90)}%`}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#21262D]">
                  <div
                    className="h-full bg-[#FF5733] transition-all duration-150"
                    style={{
                      width:
                        exportProgress.phase === 'encoding'
                          ? '95%'
                          : `${Math.round((exportProgress.currentFrame / exportProgress.totalFrames) * 90)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Render Error */}
            {renderError && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
              >
                {renderError}
              </div>
            )}

            {/* Rendered Result Card */}
            {lastExport && !isRendering && (
              <div className="space-y-3 rounded-xl border border-[#2D3643] bg-[#0D1015] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-400">
                    {lang === 'bn' ? 'রেন্ডার সম্পন্ন হয়েছে' : 'Render Complete'}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#8B949E]">
                    {lastExport.format.toUpperCase()} · {formatFileSize(lastExport.sizeBytes)} ·{' '}
                    {(lastExport.renderMs / 1000).toFixed(1)}s
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleSaveExport}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                  >
                    <Download className="h-4 w-4" />
                    <span>{copy.saveToGallery}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenCapCutGuide}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#28303D] bg-[#191E28] px-3 py-2 text-xs font-medium text-[#E6EDF3] hover:bg-[#222936] transition-colors"
                  >
                    <Share2 className="h-4 w-4" />
                    <span>{lang === 'bn' ? 'ক্যাপকাট স্টেপস' : 'CapCut Steps'}</span>
                  </button>
                </div>

                {saveFeedback && <p className="text-xs text-emerald-300">{saveFeedback}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
