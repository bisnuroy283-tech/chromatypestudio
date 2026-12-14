import { DEFAULT_PROJECT_CONFIG, FONT_OPTIONS, getExportDimensions } from '../data/presets';
import { getBackgroundModelById } from '../utils/backgroundModels';
import { synthesizePresetWavBytes } from './audioSynth';
import { renderAnimationFrame } from './canvasRenderer';
import { createDomFrameCaptureSession, DomFrameCaptureSession } from './domFrameRenderer';
import {
  AnimationTemplateId,
  AspectRatio,
  AudioPresetId,
  BackgroundMode,
  BackgroundModelId,
  ExportFormatOption,
  ExportQuality,
  TextProjectConfig,
} from '../types/studio';

export interface ExportProgress {
  phase: 'fonts' | 'frames' | 'encoding';
  currentFrame: number;
  totalFrames: number;
}

export interface ExportResult {
  blob: Blob;
  format: 'mp4' | 'webm' | 'mov';
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  sizeBytes: number;
  renderMs: number;
  backgroundUsed: BackgroundMode;
  hasAudio: boolean;
  filename: string;
}

export interface HtmlEffectRenderParams {
  title: string;
  text: string;
  customText?: string;
  slotTexts?: Record<string, string>;
  slotMediaUrls?: Record<string, string>;
  fontId: string;
  textColor: string;
  fontSize: number;
  motionModel: 'original' | AnimationTemplateId;
  speedMultiplier: number;
  aspectRatio: AspectRatio;
  exportQuality: ExportQuality;
  fps: number;
  durationSec: number;
  exportOption: ExportFormatOption;
  backgroundModel?: BackgroundModelId;
  customBgColor?: string;
  photoUrl: string | null;
  audioPresetId: Exclude<AudioPresetId, 'custom'>;
  htmlCode?: string;
  cssCode?: string;
  jsCode?: string;
}

export function sanitizeHexColor(hex?: string): string {
  const candidate = (hex || '#000000').trim();
  return /^#[0-9a-fA-F]{6}$/.test(candidate) ? candidate : '#000000';
}

function canvasToFrameBytes(
  canvas: HTMLCanvasElement,
  frameFormat: 'png' | 'jpeg',
): Promise<Uint8Array> {
  const mime = frameFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = frameFormat === 'jpeg' ? 0.84 : undefined;
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode canvas frame.'));
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      },
      mime,
      quality,
    );
  });
}

function getAudioExt(file: File): 'wav' | 'mp3' | 'm4a' | 'ogg' {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.mp3')) return 'mp3';
  if (lower.endsWith('.m4a') || lower.endsWith('.aac')) return 'm4a';
  if (lower.endsWith('.ogg')) return 'ogg';
  return 'wav';
}

function inferMotionFromCode(htmlCode = '', cssCode = '', jsCode = ''): AnimationTemplateId {
  const combined = `${htmlCode}\n${cssCode}\n${jsCode}`.toLowerCase();
  if (combined.includes('neon') || combined.includes('flicker')) return 'neon-pulse';
  if (combined.includes('glitch')) return 'glitch-cut';
  if (combined.includes('typewriter') || combined.includes('typing')) return 'typewriter';
  if (combined.includes('wave') || combined.includes('bounce')) return 'wave-bounce';
  if (combined.includes('zoom')) return 'zoom-blur';
  if (combined.includes('slide') || combined.includes('rotatex')) return 'slide-up';
  return 'kinetic-pop';
}

async function loadPhotoElement(photoUrl: string): Promise<{ img: HTMLImageElement; revoke?: () => void }> {
  const res = await fetch(photoUrl);
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ img, revoke: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not load selected gallery photo for rendering.'));
    };
    img.src = objectUrl;
  });
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const targetRatio = targetW / Math.max(1, targetH);
  let drawW = targetW;
  let drawH = targetH;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > targetRatio) {
    drawH = targetH;
    drawW = targetH * imgRatio;
    offsetX = (targetW - drawW) / 2;
  } else {
    drawW = targetW;
    drawH = targetW / Math.max(0.01, imgRatio);
    offsetY = (targetH - drawH) / 2;
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(0, 0, targetW, targetH);
}

async function encodeFramesWithBrowserFallback(
  frameChunks: Uint8Array[],
  audioBytes: Uint8Array | null,
  params: {
    fps: number;
    width: number;
    height: number;
    format: 'mp4' | 'webm' | 'mov';
    frameFormat: 'png' | 'jpeg';
    durationSec: number;
    bgOverride: BackgroundMode;
    filenamePrefix: string;
  },
): Promise<ExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video rendering unavailable on both server and browser.');
  }

  const startedAt = performance.now();
  const canvas = document.createElement('canvas');
  canvas.width = params.width;
  canvas.height = params.height;
  const ctx = canvas.getContext('2d', { alpha: params.bgOverride === 'transparent' });
  if (!ctx) {
    throw new Error('Could not initialize fallback canvas.');
  }

  const candidateTypes =
    params.format === 'webm' || params.bgOverride === 'transparent'
      ? [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=vp9',
          'video/webm',
        ]
      : [
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/mp4',
          'video/webm;codecs=h264',
          'video/webm;codecs=vp9',
          'video/webm',
        ];

  const chosenMime =
    candidateTypes.find((type) => MediaRecorder.isTypeSupported(type)) || 'video/webm';
  const actualFormat: 'mp4' | 'webm' = chosenMime.includes('mp4') ? 'mp4' : 'webm';

  const stream = canvas.captureStream(params.fps);
  let audioCtx: AudioContext | null = null;

  if (audioBytes) {
    try {
      audioCtx = new AudioContext();
      const copyBuf = audioBytes.buffer.slice(
        audioBytes.byteOffset,
        audioBytes.byteOffset + audioBytes.byteLength,
      ) as ArrayBuffer;
      const decoded = await audioCtx.decodeAudioData(copyBuf);
      const dest = audioCtx.createMediaStreamDestination();
      const src = audioCtx.createBufferSource();
      src.buffer = decoded;
      src.connect(dest);
      dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      src.start();
    } catch {
      // Proceed silently without audio if WebAudio decode fails
    }
  }

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType: chosenMime,
    videoBitsPerSecond: 4_000_000,
  });
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime }));
    recorder.onerror = () => reject(new Error('Browser video encoder failed.'));
  });

  const frameMime = params.frameFormat === 'png' ? 'image/png' : 'image/jpeg';
  const frameIntervalMs = Math.max(16, Math.round(1000 / Math.max(12, params.fps)));

  recorder.start(100);
  try {
    for (let i = 0; i < frameChunks.length; i++) {
      const frameBytes = frameChunks[i];
      const safeFrameBuf = frameBytes.buffer.slice(
        frameBytes.byteOffset,
        frameBytes.byteOffset + frameBytes.byteLength,
      ) as ArrayBuffer;
      const bitmap = await createImageBitmap(new Blob([safeFrameBuf], { type: frameMime }));
      ctx.clearRect(0, 0, params.width, params.height);
      ctx.drawImage(bitmap, 0, 0, params.width, params.height);
      bitmap.close();
      await new Promise((r) => setTimeout(r, frameIntervalMs));
    }
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    stream.getTracks().forEach((t) => t.stop());
    if (audioCtx) {
      audioCtx.close().catch(() => {});
    }
  }

  const blob = await stoppedPromise;
  const timestamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
  return {
    blob,
    format: actualFormat,
    width: params.width,
    height: params.height,
    fps: params.fps,
    durationSec: params.durationSec,
    sizeBytes: blob.size,
    renderMs: Math.round(performance.now() - startedAt),
    backgroundUsed: params.bgOverride,
    hasAudio: Boolean(audioBytes),
    filename: `chromatypestudio-${params.filenamePrefix}-${timestamp}.${actualFormat}`,
  };
}

async function sendFramesToFfmpeg(
  frameChunks: Uint8Array[],
  totalFrameBytes: number,
  audioBytes: Uint8Array | null,
  audioExt: 'wav' | 'mp3' | 'm4a' | 'ogg',
  params: {
    fps: number;
    width: number;
    height: number;
    format: 'mp4' | 'webm' | 'mov';
    frameFormat: 'png' | 'jpeg';
    totalFrames: number;
    durationSec: number;
    bgOverride: BackgroundMode;
    filenamePrefix: string;
  },
): Promise<ExportResult> {
  const headerBytes = new TextEncoder().encode(
    JSON.stringify({
      fps: params.fps,
      width: params.width,
      height: params.height,
      format: params.format,
      frameFormat: params.frameFormat,
      frameCount: params.totalFrames,
      audioExt: audioBytes ? audioExt : undefined,
      audioSize: audioBytes ? audioBytes.byteLength : 0,
    }),
  );

  const payload = new Uint8Array(
    4 + headerBytes.byteLength + totalFrameBytes + (audioBytes ? audioBytes.byteLength : 0),
  );
  const view = new DataView(payload.buffer);

  view.setUint32(0, headerBytes.byteLength, true);
  payload.set(headerBytes, 4);

  let offset = 4 + headerBytes.byteLength;
  for (const frameBytes of frameChunks) {
    view.setUint32(offset, frameBytes.byteLength, true);
    offset += 4;
    payload.set(frameBytes, offset);
    offset += frameBytes.byteLength;
  }

  if (audioBytes) {
    payload.set(audioBytes, offset);
  }

  const startedAt = performance.now();

  try {
    const response = await fetch('/api/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: payload,
    });

    if (!response.ok) {
      let errText = 'Video encoding failed on server.';
      try {
        const errJson = (await response.json()) as { error?: string };
        if (errJson.error) errText = errJson.error;
      } catch {
        // ignore JSON parse error
      }
      throw new Error(errText);
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      throw new Error('Server returned HTML instead of video.');
    }

    const rawBlob = await response.blob();
    const mimeType =
      params.format === 'webm'
        ? 'video/webm'
        : params.format === 'mov'
          ? 'video/quicktime'
          : 'video/mp4';
    const blob = rawBlob.type === mimeType ? rawBlob : new Blob([rawBlob], { type: mimeType });
    if (blob.size < 128) {
      throw new Error('Rendered video file is empty.');
    }

    const serverRenderHeader = response.headers.get('X-Render-Duration-Ms');
    const serverFilename = response.headers.get('X-Download-Filename');
    const renderMs = serverRenderHeader
      ? Number(serverRenderHeader)
      : Math.round(performance.now() - startedAt);

    const timestamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
    const filename =
      serverFilename || `chromatypestudio-${params.filenamePrefix}-${timestamp}.${params.format}`;

    return {
      blob,
      format: params.format,
      width: params.width,
      height: params.height,
      fps: params.fps,
      durationSec: params.durationSec,
      sizeBytes: blob.size,
      renderMs,
      backgroundUsed: params.bgOverride,
      hasAudio: Boolean(audioBytes),
      filename,
    };
  } catch {
    return encodeFramesWithBrowserFallback(frameChunks, audioBytes, params);
  }
}

export async function exportProjectWithFfmpeg(
  config: TextProjectConfig,
  exportOption: ExportFormatOption,
  customAudioFile: File | null,
  onProgress: (progress: ExportProgress) => void,
): Promise<ExportResult> {
  const { width, height } = getExportDimensions(config.aspectRatio, config.exportQuality);
  const fps = config.fps;
  const totalFrames = Math.max(15, Math.round(config.durationSec * fps));

  const format: 'mp4' | 'webm' | 'mov' =
    exportOption === 'webm-alpha' ? 'webm' : exportOption === 'mov-alpha' ? 'mov' : 'mp4';

  const bgOverride: BackgroundMode =
    exportOption === 'mp4-custom'
      ? 'custom'
      : exportOption === 'mp4-green'
        ? 'green'
        : exportOption === 'mp4-blue'
          ? 'blue'
          : 'transparent';

  onProgress({ phase: 'fonts', currentFrame: 0, totalFrames });
  await document.fonts.ready;

  const fontOpt = FONT_OPTIONS.find((f) => f.id === config.fontId) ?? FONT_OPTIONS[0];
  try {
    await document.fonts.load(`${fontOpt.weight} 64px ${fontOpt.family}`);
  } catch {
    // Font already loaded or fallback ready
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: bgOverride === 'transparent' });
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  const frameFormat: 'png' | 'jpeg' = bgOverride === 'transparent' ? 'png' : 'jpeg';
  const frameChunks: Uint8Array[] = [];
  let totalFrameBytes = 0;

  for (let i = 0; i < totalFrames; i++) {
    const progress01 = totalFrames === 1 ? 0 : i / (totalFrames - 1);
    renderAnimationFrame(ctx, width, height, config, progress01, {
      overrideBackground: bgOverride,
    });
    const bytes = await canvasToFrameBytes(canvas, frameFormat);
    frameChunks.push(bytes);
    totalFrameBytes += 4 + bytes.byteLength;
    onProgress({ phase: 'frames', currentFrame: i + 1, totalFrames });

    if (i % 6 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  let audioBytes: Uint8Array | null = null;
  let audioExt: 'wav' | 'mp3' | 'm4a' | 'ogg' = 'wav';

  if (config.audioPresetId === 'custom' && customAudioFile) {
    audioBytes = new Uint8Array(await customAudioFile.arrayBuffer());
    audioExt = getAudioExt(customAudioFile);
  } else if (config.audioPresetId !== 'none' && config.audioPresetId !== 'custom') {
    audioBytes = await synthesizePresetWavBytes(config.audioPresetId, config.durationSec);
    audioExt = 'wav';
  }

  onProgress({ phase: 'encoding', currentFrame: totalFrames, totalFrames });

  const prefix =
    exportOption === 'webm-alpha' || exportOption === 'mov-alpha'
      ? 'alpha'
      : exportOption === 'mp4-custom'
        ? 'custom-bg'
        : exportOption === 'mp4-blue'
          ? 'bluescreen'
          : 'greenscreen';

  return sendFramesToFfmpeg(frameChunks, totalFrameBytes, audioBytes, audioExt, {
    fps,
    width,
    height,
    format,
    frameFormat,
    totalFrames,
    durationSec: config.durationSec,
    bgOverride,
    filenamePrefix: prefix,
  });
}

export async function exportHtmlEffectWithFfmpeg(
  params: HtmlEffectRenderParams,
  onProgress: (progress: ExportProgress) => void,
): Promise<{ result: ExportResult; configSnapshot: TextProjectConfig }> {
  const { width, height } = getExportDimensions(params.aspectRatio, params.exportQuality);
  const fps = params.fps;
  const totalFrames = Math.max(12, Math.round(params.durationSec * fps));

  const format: 'mp4' | 'webm' | 'mov' =
    params.exportOption === 'webm-alpha'
      ? 'webm'
      : params.exportOption === 'mov-alpha'
        ? 'mov'
        : 'mp4';

  const isAlphaExport =
    params.backgroundModel === 'alpha' ||
    params.exportOption === 'webm-alpha' ||
    params.exportOption === 'mov-alpha';

  const bgOverride: BackgroundMode = isAlphaExport
    ? 'transparent'
    : params.photoUrl
      ? 'capcut-test'
      : params.exportOption === 'mp4-blue'
        ? 'blue'
        : params.exportOption === 'mp4-green'
          ? 'green'
          : 'custom';

  const safeCustomBg = sanitizeHexColor(params.customBgColor);
  const activeBgModel: BackgroundModelId = isAlphaExport
    ? 'alpha'
    : params.backgroundModel || (bgOverride === 'green' || bgOverride === 'blue' ? 'solid-color' : 'solid-color');

  const frameFormat: 'png' | 'jpeg' = bgOverride === 'transparent' ? 'png' : 'jpeg';

  onProgress({ phase: 'fonts', currentFrame: 0, totalFrames });
  await document.fonts.ready;

  const fontOpt = FONT_OPTIONS.find((f) => f.id === params.fontId) ?? FONT_OPTIONS[0];
  try {
    await document.fonts.load(`${fontOpt.weight} 64px ${fontOpt.family}`);
  } catch {
    // ignore font fallback
  }

  let loadedPhoto: { img: HTMLImageElement; revoke?: () => void } | null = null;
  if (params.photoUrl && !isAlphaExport) {
    loadedPhoto = await loadPhotoElement(params.photoUrl);
  }

  const resolvedAnimationId: AnimationTemplateId =
    params.motionModel === 'original'
      ? inferMotionFromCode(params.htmlCode, params.cssCode, params.jsCode)
      : params.motionModel;

  const renderConfig: TextProjectConfig = {
    ...DEFAULT_PROJECT_CONFIG,
    text: params.text || 'স্বপ্ন দেখো বড়',
    fontId: params.fontId,
    fontSize: params.fontSize,
    textColor: params.textColor,
    animationId: resolvedAnimationId,
    durationSec: params.durationSec,
    fps,
    aspectRatio: params.aspectRatio,
    exportQuality: params.exportQuality,
    backgroundMode: bgOverride,
    customBgColor: safeCustomBg,
    audioPresetId: params.audioPresetId,
  };

  let domSession: DomFrameCaptureSession | null = null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: bgOverride === 'transparent' });
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context.');
    }

    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = width;
    fgCanvas.height = height;
    const fgCtx = fgCanvas.getContext('2d', { alpha: true });
    if (!fgCtx) {
      throw new Error('Could not initialize foreground canvas context.');
    }

    if (params.htmlCode && params.htmlCode.trim()) {
      try {
        const mergedMediaSlots: Record<string, string> = {
          ...(params.slotMediaUrls ?? {}),
        };
        if (
          params.photoUrl &&
          params.htmlCode.includes('fx-photo-bg') &&
          !mergedMediaSlots['fx-photo-bg']
        ) {
          mergedMediaSlots['fx-photo-bg'] = params.photoUrl;
        }

        domSession = await createDomFrameCaptureSession({
          htmlCode: params.htmlCode,
          cssCode: params.cssCode || '',
          jsCode: params.jsCode || '',
          customText: params.customText ?? '',
          slotTexts: params.slotTexts,
          slotMediaUrls: mergedMediaSlots,
          fontId: params.fontId,
          fontSize: params.fontSize,
          textColor: params.textColor,
          motionModel: params.motionModel,
          speedMultiplier: params.speedMultiplier,
          aspectRatio: params.aspectRatio,
        });
      } catch {
        domSession = null;
      }
    }

    let bgCanvas: HTMLCanvasElement | null = null;
    if (!isAlphaExport) {
      bgCanvas = document.createElement('canvas');
      bgCanvas.width = width;
      bgCanvas.height = height;
      const bgCtx = bgCanvas.getContext('2d');
      if (bgCtx) {
        if (loadedPhoto) {
          drawImageCover(bgCtx, loadedPhoto.img, width, height);
        } else {
          const effectiveSolid =
            bgOverride === 'green' ? '#00FF00' : bgOverride === 'blue' ? '#0000FF' : safeCustomBg;
          getBackgroundModelById(activeBgModel).drawOnCanvas(bgCtx, width, height, effectiveSolid);
        }
      }
    }

    const frameChunks: Uint8Array[] = [];
    let totalFrameBytes = 0;

    for (let i = 0; i < totalFrames; i++) {
      const rawProgress = totalFrames === 1 ? 0 : i / (totalFrames - 1);
      const speedAdjusted = Math.min(1, rawProgress * Math.max(0.4, params.speedMultiplier));
      const elapsedMs = rawProgress * params.durationSec * 1000;

      if (bgCanvas) {
        ctx.drawImage(bgCanvas, 0, 0);
      } else {
        ctx.clearRect(0, 0, width, height);
      }

      let renderedViaDom = false;
      if (domSession) {
        try {
          await domSession.renderFrameAt(fgCtx, width, height, elapsedMs);
          renderedViaDom = true;
        } catch {
          renderedViaDom = false;
        }
      }

      if (!renderedViaDom) {
        renderAnimationFrame(fgCtx, width, height, renderConfig, speedAdjusted, {
          overrideBackground: 'transparent',
        });
      }

      ctx.drawImage(fgCanvas, 0, 0);

      const bytes = await canvasToFrameBytes(canvas, frameFormat);
      frameChunks.push(bytes);
      totalFrameBytes += 4 + bytes.byteLength;
      onProgress({ phase: 'frames', currentFrame: i + 1, totalFrames });

      if (i % 8 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    let audioBytes: Uint8Array | null = null;
    if (params.audioPresetId !== 'none') {
      audioBytes = await synthesizePresetWavBytes(params.audioPresetId, params.durationSec);
    }

    onProgress({ phase: 'encoding', currentFrame: totalFrames, totalFrames });

    const prefix = params.photoUrl
      ? 'photo-fx'
      : params.exportOption === 'webm-alpha' || params.exportOption === 'mov-alpha'
        ? 'alpha-fx'
        : 'chroma-fx';

    const result = await sendFramesToFfmpeg(frameChunks, totalFrameBytes, audioBytes, 'wav', {
      fps,
      width,
      height,
      format,
      frameFormat,
      totalFrames,
      durationSec: params.durationSec,
      bgOverride,
      filenamePrefix: prefix,
    });

    return { result, configSnapshot: renderConfig };
  } finally {
    if (domSession) {
      domSession.dispose();
    }
    if (loadedPhoto?.revoke) {
      loadedPhoto.revoke();
    }
  }
}

