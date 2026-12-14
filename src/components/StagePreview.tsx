import { ImagePlus, Pause, Play, Repeat, RotateCcw } from 'lucide-react';
import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { CAPCUT_SCENES, UI_COPY } from '../data/presets';
import { renderAnimationFrame } from '../engine/canvasRenderer';
import { BackgroundMode, StudioLang, TextProjectConfig } from '../types/studio';

interface StagePreviewProps {
  config: TextProjectConfig;
  lang: StudioLang;
  isPlaying: boolean;
  loopEnabled: boolean;
  progress01: number;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (val: number) => void;
  onToggleLoop: () => void;
  onChangeBgMode: (mode: BackgroundMode) => void;
}

export function StagePreview({
  config,
  lang,
  isPlaying,
  loopEnabled,
  progress01,
  onTogglePlay,
  onRestart,
  onSeek,
  onToggleLoop,
  onChangeBgMode,
}: StagePreviewProps) {
  const copy = UI_COPY[lang];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedSceneId, setSelectedSceneId] = useState<string>('street-reel');
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | null>(null);
  const [fontsLoadedTick, setFontsLoadedTick] = useState(0);

  // Preview resolution keeps 60fps smooth while preserving exact aspect ratio
  const previewDims =
    config.aspectRatio === '9:16'
      ? { width: 540, height: 960 }
      : config.aspectRatio === '16:9'
        ? { width: 960, height: 540 }
        : { width: 720, height: 720 };

  // Re-render once Google fonts finish loading
  useEffect(() => {
    let active = true;
    document.fonts.ready.then(() => {
      if (active) setFontsLoadedTick((n) => n + 1);
    });
    return () => {
      active = false;
    };
  }, [config.fontId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderAnimationFrame(ctx, previewDims.width, previewDims.height, config, progress01);
  }, [config, progress01, previewDims.width, previewDims.height, fontsLoadedTick]);

  // Auto-match default CapCut sample scene to aspect ratio when user hasn't uploaded custom photo
  const activeScene =
    CAPCUT_SCENES.find((s) => s.id === selectedSceneId) ??
    CAPCUT_SCENES.find((s) => s.aspectHint === config.aspectRatio) ??
    CAPCUT_SCENES[0];

  const backdropUrl = customPhotoUrl ?? activeScene.imageUrl;

  const handleUploadCustomBackdrop = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCustomPhotoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    onChangeBgMode('capcut-test');
  };

  const formatTime = (sec: number) => {
    const clamped = Math.max(0, sec);
    const whole = Math.floor(clamped);
    const centis = Math.floor((clamped - whole) * 100);
    return `00:${String(whole).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
  };

  const currentSec = progress01 * config.durationSec;

  const bgTabs: Array<{ id: BackgroundMode; label: string }> = [
    { id: 'green', label: copy.bgGreen },
    { id: 'blue', label: copy.bgBlue },
    { id: 'transparent', label: copy.bgTransparent },
    { id: 'capcut-test', label: copy.bgCapcutTest },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Background / CapCut Test Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={copy.bgModeLabel}
          className="flex flex-wrap items-center gap-1 rounded-lg border border-[#21262D] bg-[#141820] p-1"
        >
          {bgTabs.map((tab) => {
            const active = config.backgroundMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeBgMode(tab.id)}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  active
                    ? 'bg-[#252C38] text-white'
                    : 'text-[#8B949E] hover:text-[#E6EDF3]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <span className="font-mono-tabular text-xs text-[#8B949E]">
          {config.aspectRatio} · {config.fps} FPS · {config.exportQuality}
        </span>
      </div>

      {/* Main Viewport Stage */}
      <div className="relative flex min-h-[340px] sm:min-h-[460px] lg:min-h-[540px] items-center justify-center rounded-xl border border-[#21262D] bg-[#090B0E] p-4 sm:p-6">
        <div
          className={`relative overflow-hidden rounded-lg border border-[#28303D] shadow-2xl transition-all duration-200 ${
            config.backgroundMode === 'transparent' || config.backgroundMode === 'capcut-test'
              ? 'alpha-checkerboard'
              : ''
          }`}
          style={{
            aspectRatio:
              config.aspectRatio === '9:16'
                ? '9 / 16'
                : config.aspectRatio === '16:9'
                  ? '16 / 9'
                  : '1 / 1',
            height: config.aspectRatio === '16:9' ? 'auto' : 'min(52vh, 490px)',
            width: config.aspectRatio === '16:9' ? 'min(100%, 720px)' : 'auto',
            maxWidth: '100%',
          }}
        >
          {/* CapCut Overlay Simulator Backdrop */}
          {config.backgroundMode === 'capcut-test' && (
            <>
              <img
                src={backdropUrl}
                alt={lang === 'bn' ? 'ক্যাপকাট ওভারলে টেস্ট ব্যাকগ্রাউন্ড' : 'CapCut overlay test backdrop'}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/30"
              />
            </>
          )}

          {/* Animated Text Canvas */}
          <canvas
            ref={canvasRef}
            width={previewDims.width}
            height={previewDims.height}
            className="relative z-10 h-full w-full block"
          />
        </div>
      </div>

      {/* CapCut Scene Selector (visible only when CapCut Overlay Test mode is active) */}
      {config.backgroundMode === 'capcut-test' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#21262D] bg-[#141820] px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#8B949E]">
              {lang === 'bn' ? 'স্যাম্পল ভিডিও দৃশ্য:' : 'Test Scene:'}
            </span>
            {CAPCUT_SCENES.map((scene) => {
              const active = !customPhotoUrl && selectedSceneId === scene.id;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => {
                    setCustomPhotoUrl(null);
                    setSelectedSceneId(scene.id);
                  }}
                  className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#FF5733] text-white'
                      : 'bg-[#1D232E] text-[#C9D1D9] hover:bg-[#272F3D]'
                  }`}
                >
                  {lang === 'bn' ? scene.labelBn : scene.labelEn}
                </button>
              );
            })}
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadCustomBackdrop}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#30363D] bg-[#1D232E] px-3 py-1 text-xs font-medium text-[#E6EDF3] hover:bg-[#272F3D] whitespace-nowrap"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? 'নিজের ছবি দিয়ে টেস্ট করুন' : 'Upload Own Photo'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Playback Transport Bar */}
      <div className="flex items-center gap-3 rounded-xl border border-[#21262D] bg-[#141820] px-3 py-2.5 sm:px-4">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#FF5733] text-white transition-transform hover:bg-[#E84926] active:scale-95"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
        </button>

        <button
          type="button"
          onClick={onRestart}
          aria-label="Restart animation"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#28303D] bg-[#1B202A] text-[#C9D1D9] transition-colors hover:text-white"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <div className="flex flex-1 flex-col gap-1 px-1">
          <input
            type="range"
            min={0}
            max={1}
            step={0.005}
            value={progress01}
            onChange={(e) => onSeek(parseFloat(e.target.value))}
            aria-label="Timeline scrubber"
            className="studio-slider w-full"
          />
          <div className="flex items-center justify-between font-mono-tabular text-[11px] text-[#8B949E]">
            <span>{formatTime(currentSec)}</span>
            <span>{formatTime(config.durationSec)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleLoop}
          aria-label="Toggle loop"
          aria-pressed={loopEnabled}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            loopEnabled
              ? 'border-[#FF5733]/60 bg-[#FF5733]/15 text-[#FF5733]'
              : 'border-[#28303D] bg-[#1B202A] text-[#8B949E] hover:text-white'
          }`}
        >
          <Repeat className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
