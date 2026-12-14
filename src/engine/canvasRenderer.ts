import { FONT_OPTIONS } from '../data/presets';
import { BackgroundMode, TextProjectConfig } from '../types/studio';

const graphemeSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('bn', { granularity: 'grapheme' })
    : null;

function splitGraphemes(text: string): string[] {
  if (!graphemeSegmenter) {
    return Array.from(text);
  }
  return Array.from(graphemeSegmenter.segment(text), (s) => s.segment);
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function easeOutCubic(t: number): number {
  const p = clamp01(t);
  return 1 - Math.pow(1 - p, 3);
}

function easeOutBack(t: number): number {
  const p = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
}

function easeInOutQuad(t: number): number {
  const p = clamp01(t);
  return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number,
): string[] {
  const paragraphs = (rawText || ' ').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) {
      lines.push(current);
    }
  }
  return lines.length ? lines : [' '];
}

export interface RenderOptions {
  overrideBackground?: BackgroundMode;
  chromaTolerance?: number; // used in CapCut simulation info only
}

function drawStyledText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  config: TextProjectConfig,
  scaleFactor: number,
  overrideColor?: string,
  overrideAlpha = 1,
) {
  if (!text) return;
  ctx.save();
  ctx.globalAlpha *= clamp01(overrideAlpha);

  if (config.shadowEnabled) {
    ctx.shadowColor = config.shadowColor;
    ctx.shadowBlur = 16 * scaleFactor;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6 * scaleFactor;
  } else {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }

  if (config.strokeWidth > 0) {
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = config.strokeWidth * scaleFactor * 1.4;
    ctx.strokeStyle = config.strokeColor;
    ctx.strokeText(text, x, y);
  }

  ctx.fillStyle = overrideColor ?? config.textColor;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawCaptionBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  textWidth: number,
  fontPx: number,
  align: TextProjectConfig['align'],
  boxColor: string,
  scaleFactor: number,
  alpha = 1,
) {
  if (textWidth <= 1) return;
  const padX = 28 * scaleFactor;
  const padY = 14 * scaleFactor;
  const boxW = textWidth + padX * 2;
  const boxH = fontPx * 1.18 + padY;

  let boxX = x - boxW / 2;
  if (align === 'left') boxX = x - padX;
  if (align === 'right') boxX = x - textWidth - padX;
  const boxY = y - boxH / 2;
  const radius = 16 * scaleFactor;

  ctx.save();
  ctx.globalAlpha *= clamp01(alpha) * 0.9;
  ctx.fillStyle = boxColor;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, radius);
  ctx.fill();
  ctx.restore();
}

export function renderAnimationFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: TextProjectConfig,
  progress01: number,
  options: RenderOptions = {},
) {
  const bgMode = options.overrideBackground ?? config.backgroundMode;
  const t = clamp01(progress01);

  // 1. Paint canvas background
  ctx.clearRect(0, 0, width, height);
  if (bgMode === 'custom') {
    ctx.fillStyle = config.customBgColor || '#000000';
    ctx.fillRect(0, 0, width, height);
  } else if (bgMode === 'green') {
    ctx.fillStyle = '#00FF00';
    ctx.fillRect(0, 0, width, height);
  } else if (bgMode === 'blue') {
    ctx.fillStyle = '#0000FF';
    ctx.fillRect(0, 0, width, height);
  }

  // Scale typography relative to a 1080px reference width/height short edge
  const shortEdge = Math.min(width, height);
  const scaleFactor = shortEdge / 720;
  const fontOpt = FONT_OPTIONS.find((f) => f.id === config.fontId) ?? FONT_OPTIONS[0];
  const fontPx = Math.round(config.fontSize * scaleFactor);
  const linePx = fontPx * config.lineHeight;

  ctx.save();
  ctx.font = `${fontOpt.weight} ${fontPx}px ${fontOpt.family}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = config.align;

  const maxLineWidth = width * 0.84;
  const lines = wrapLines(ctx, config.text, maxLineWidth);
  const totalBlockHeight = lines.length * linePx;

  const centerY = (config.positionY / 100) * height;
  const firstLineY = centerY - totalBlockHeight / 2 + linePx / 2;

  const anchorX =
    config.align === 'left'
      ? width * 0.08
      : config.align === 'right'
        ? width * 0.92
        : width / 2;

  // Global gentle exit fade on the final 8% so loops look clean
  const exitAlpha = t > 0.92 ? 1 - easeInOutQuad((t - 0.92) / 0.08) : 1;

  switch (config.animationId) {
    case 'typewriter': {
      const lineGraphemes = lines.map((l) => splitGraphemes(l));
      const totalChars = Math.max(
        1,
        lineGraphemes.reduce((sum, arr) => sum + arr.length, 0),
      );
      const revealProgress = clamp01(t / 0.58);
      const visibleCount = Math.floor(revealProgress * totalChars + 0.001);
      const cursorOn = Math.floor(t * config.durationSec * 3.5) % 2 === 0;

      let remaining = visibleCount;
      let activeLineIdx = -1;
      for (let i = 0; i < lineGraphemes.length; i++) {
        if (remaining > 0 || i === 0) activeLineIdx = i;
        remaining -= lineGraphemes[i].length;
      }

      let consumed = 0;
      lines.forEach((_, idx) => {
        const glyphs = lineGraphemes[idx];
        const take = Math.max(0, Math.min(glyphs.length, visibleCount - consumed));
        consumed += glyphs.length;
        const partial = glyphs.slice(0, take).join('');
        const y = firstLineY + idx * linePx;

        if (config.bgBoxEnabled && partial.length > 0) {
          drawCaptionBox(
            ctx,
            anchorX,
            y,
            ctx.measureText(partial).width,
            fontPx,
            config.align,
            config.bgBoxColor,
            scaleFactor,
            exitAlpha,
          );
        }

        const displayLine =
          idx === activeLineIdx && revealProgress < 1 && cursorOn ? `${partial}|` : partial;

        drawStyledText(ctx, displayLine, anchorX, y, config, scaleFactor, undefined, exitAlpha);
      });
      break;
    }

    case 'kinetic-pop': {
      lines.forEach((line, idx) => {
        const delay = idx * 0.1;
        const localT = clamp01((t - delay) / 0.34);
        const scale = localT <= 0 ? 0.01 : easeOutBack(localT);
        const alpha = clamp01(localT * 3) * exitAlpha;
        const y = firstLineY + idx * linePx;

        ctx.save();
        ctx.translate(anchorX, y);
        ctx.scale(scale, scale);

        if (config.bgBoxEnabled) {
          drawCaptionBox(
            ctx,
            0,
            0,
            ctx.measureText(line).width,
            fontPx,
            config.align,
            config.bgBoxColor,
            scaleFactor,
            alpha,
          );
        }

        drawStyledText(ctx, line, 0, 0, config, scaleFactor, undefined, alpha);
        ctx.restore();
      });
      break;
    }

    case 'slide-up': {
      lines.forEach((line, idx) => {
        const delay = idx * 0.11;
        const localT = clamp01((t - delay) / 0.32);
        const eased = easeOutCubic(localT);
        const y = firstLineY + idx * linePx;
        const clipTop = y - linePx * 0.62;
        const clipHeight = linePx * 1.24;
        const offsetY = (1 - eased) * linePx * 0.95;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, clipTop, width, clipHeight);
        ctx.clip();

        if (config.bgBoxEnabled) {
          drawCaptionBox(
            ctx,
            anchorX,
            y + offsetY,
            ctx.measureText(line).width,
            fontPx,
            config.align,
            config.bgBoxColor,
            scaleFactor,
            eased * exitAlpha,
          );
        }

        drawStyledText(
          ctx,
          line,
          anchorX,
          y + offsetY,
          config,
          scaleFactor,
          undefined,
          eased * exitAlpha,
        );
        ctx.restore();
      });
      break;
    }

    case 'neon-pulse': {
      const flickerWindow = t < 0.25 ? t / 0.25 : 1;
      const flicker =
        t < 0.25
          ? [0.15, 0.95, 0.3, 1.0, 0.6, 1.0][Math.min(5, Math.floor(flickerWindow * 6))]
          : 1;
      const pulse = 0.85 + 0.15 * Math.sin(t * Math.PI * 6);
      const alpha = flicker * exitAlpha;

      lines.forEach((line, idx) => {
        const y = firstLineY + idx * linePx;
        if (config.bgBoxEnabled) {
          drawCaptionBox(
            ctx,
            anchorX,
            y,
            ctx.measureText(line).width,
            fontPx,
            config.align,
            config.bgBoxColor,
            scaleFactor,
            alpha,
          );
        }

        // Glow bloom layer
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.shadowColor = config.textColor;
        ctx.shadowBlur = (28 + 18 * pulse) * scaleFactor;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = config.textColor;
        ctx.fillText(line, anchorX, y);
        ctx.restore();

        drawStyledText(ctx, line, anchorX, y, config, scaleFactor, undefined, alpha);
      });
      break;
    }

    case 'wave-bounce': {
      lines.forEach((line, lineIdx) => {
        const words = line.trim().split(/\s+/).filter(Boolean);
        const yBase = firstLineY + lineIdx * linePx;
        const spaceW = ctx.measureText(' ').width;
        const wordWidths = words.map((w) => ctx.measureText(w).width);
        const totalLineW =
          wordWidths.reduce((s, w) => s + w, 0) + Math.max(0, words.length - 1) * spaceW;

        let cursorX =
          config.align === 'center'
            ? anchorX - totalLineW / 2
            : config.align === 'right'
              ? anchorX - totalLineW
              : anchorX;

        if (config.bgBoxEnabled) {
          drawCaptionBox(
            ctx,
            anchorX,
            yBase,
            totalLineW,
            fontPx,
            config.align,
            config.bgBoxColor,
            scaleFactor,
            exitAlpha,
          );
        }

        ctx.save();
        ctx.textAlign = 'left';
        words.forEach((word, wIdx) => {
          const globalIdx = lineIdx * 4 + wIdx;
          const entryT = clamp01((t - globalIdx * 0.06) / 0.25);
          const entryScale = entryT <= 0 ? 0.01 : easeOutBack(entryT);
          const waveY =
            Math.sin(t * Math.PI * 4 - globalIdx * 0.85) * 10 * scaleFactor * clamp01(t * 4);
          const wWidth = wordWidths[wIdx];
          const wx = cursorX + wWidth / 2;

          ctx.save();
          ctx.translate(wx, yBase + waveY);
          ctx.scale(entryScale, entryScale);
          ctx.textAlign = 'center';
          drawStyledText(ctx, word, 0, 0, config, scaleFactor, undefined, clamp01(entryT * 3) * exitAlpha);
          ctx.restore();

          cursorX += wWidth + spaceW;
        });
        ctx.restore();
      });
      break;
    }

    case 'glitch-cut': {
      const inEntry = t < 0.24;
      const inMidPulse = t > 0.56 && t < 0.66;
      const glitchIntensity = inEntry
        ? 1 - t / 0.24
        : inMidPulse
          ? Math.sin(((t - 0.56) / 0.1) * Math.PI) * 0.7
          : 0;

      const jitterX = glitchIntensity > 0 ? Math.sin(t * 170) * 18 * scaleFactor * glitchIntensity : 0;
      const splitOffset = glitchIntensity * 11 * scaleFactor;

      lines.forEach((line, idx) => {
        const y = firstLineY + idx * linePx;
        if (config.bgBoxEnabled) {
          drawCaptionBox(
            ctx,
            anchorX + jitterX,
            y,
            ctx.measureText(line).width,
            fontPx,
            config.align,
            config.bgBoxColor,
            scaleFactor,
            exitAlpha,
          );
        }

        if (glitchIntensity > 0.05) {
          ctx.save();
          ctx.globalAlpha = 0.72 * exitAlpha;
          ctx.fillStyle = '#FF2A6D';
          ctx.fillText(line, anchorX + jitterX - splitOffset, y - 2 * scaleFactor);
          ctx.fillStyle = '#05D9E8';
          ctx.fillText(line, anchorX + jitterX + splitOffset, y + 2 * scaleFactor);
          ctx.restore();
        }

        drawStyledText(ctx, line, anchorX + jitterX, y, config, scaleFactor, undefined, exitAlpha);
      });
      break;
    }

    case 'zoom-blur': {
      const entryT = clamp01(t / 0.28);
      const eased = easeOutCubic(entryT);
      const scale = 1.95 - 0.95 * eased;
      const alpha = clamp01(entryT * 2.2) * exitAlpha;

      lines.forEach((line, idx) => {
        const y = firstLineY + idx * linePx;
        ctx.save();
        ctx.translate(anchorX, y);

        if (entryT < 0.95) {
          // Subtle ghost scale echoes during slam-in
          for (let echo = 2; echo >= 1; echo--) {
            const echoScale = scale + echo * 0.12 * (1 - eased);
            ctx.save();
            ctx.scale(echoScale, echoScale);
            drawStyledText(ctx, line, 0, 0, config, scaleFactor, undefined, alpha * 0.18);
            ctx.restore();
          }
        }

        ctx.scale(scale, scale);
        if (config.bgBoxEnabled) {
          drawCaptionBox(
            ctx,
            0,
            0,
            ctx.measureText(line).width,
            fontPx,
            config.align,
            config.bgBoxColor,
            scaleFactor,
            alpha,
          );
        }
        drawStyledText(ctx, line, 0, 0, config, scaleFactor, undefined, alpha);
        ctx.restore();
      });
      break;
    }

    case 'karaoke-highlight': {
      const lineWords = lines.map((l) => l.trim().split(/\s+/).filter(Boolean));
      const totalWords = Math.max(
        1,
        lineWords.reduce((s, arr) => s + arr.length, 0),
      );
      const sweepPos = clamp01(t / 0.82) * totalWords;

      let wordCounter = 0;
      lines.forEach((_, lineIdx) => {
        const words = lineWords[lineIdx];
        const y = firstLineY + lineIdx * linePx;
        const spaceW = ctx.measureText(' ').width;
        const widths = words.map((w) => ctx.measureText(w).width);
        const totalLineW =
          widths.reduce((s, w) => s + w, 0) + Math.max(0, words.length - 1) * spaceW;

        if (config.bgBoxEnabled) {
          drawCaptionBox(
            ctx,
            anchorX,
            y,
            totalLineW,
            fontPx,
            config.align,
            config.bgBoxColor,
            scaleFactor,
            exitAlpha,
          );
        }

        let cursorX =
          config.align === 'center'
            ? anchorX - totalLineW / 2
            : config.align === 'right'
              ? anchorX - totalLineW
              : anchorX;

        ctx.save();
        ctx.textAlign = 'left';
        words.forEach((word, wIdx) => {
          const isCurrent = sweepPos >= wordCounter && sweepPos < wordCounter + 1;
          const isSung = sweepPos >= wordCounter + 1;
          const wWidth = widths[wIdx];

          if (isCurrent) {
            // Coral/accent highlight bar behind active word
            ctx.save();
            ctx.globalAlpha = exitAlpha;
            ctx.fillStyle = '#FF5733';
            ctx.beginPath();
            ctx.roundRect(
              cursorX - 10 * scaleFactor,
              y - fontPx * 0.56,
              wWidth + 20 * scaleFactor,
              fontPx * 1.12,
              12 * scaleFactor,
            );
            ctx.fill();
            ctx.restore();
          }

          const wordScale = isCurrent ? 1.07 : 1;
          const wx = cursorX + wWidth / 2;
          ctx.save();
          ctx.translate(wx, y);
          ctx.scale(wordScale, wordScale);
          ctx.textAlign = 'center';
          drawStyledText(
            ctx,
            word,
            0,
            0,
            config,
            scaleFactor,
            isCurrent ? '#FFFFFF' : isSung ? config.textColor : 'rgba(255,255,255,0.58)',
            exitAlpha,
          );
          ctx.restore();

          cursorX += wWidth + spaceW;
          wordCounter++;
        });
        ctx.restore();
      });
      break;
    }
  }

  ctx.restore();
}
