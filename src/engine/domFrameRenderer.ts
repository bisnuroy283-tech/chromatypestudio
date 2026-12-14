import { FONT_OPTIONS } from '../data/presets';
import { AnimationTemplateId, AspectRatio } from '../types/studio';
import { buildCustomizableEffectDocument } from '../utils/htmlEffectBuilder';

export interface DomTemplateRendererParams {
  htmlCode: string;
  cssCode: string;
  jsCode: string;
  customText: string;
  slotTexts?: Record<string, string>;
  slotMediaUrls?: Record<string, string>;
  fontId: string;
  fontSize: number;
  textColor: string;
  motionModel: 'original' | AnimationTemplateId;
  speedMultiplier: number;
  aspectRatio: AspectRatio;
}

export interface DomFrameCaptureSession {
  stageWidth: number;
  stageHeight: number;
  renderFrameAt: (
    targetCtx: CanvasRenderingContext2D,
    targetWidth: number,
    targetHeight: number,
    elapsedMs: number,
  ) => Promise<void>;
  dispose: () => void;
}

async function urlToDataUrl(url: string): Promise<string> {
  if (!url || url.startsWith('data:')) return url;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return url;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : url);
      reader.onerror = () => resolve(url);
      reader.readAsDataURL(blob);
    });
  } catch {
    return url;
  }
}

async function inlineSlotMediaUrls(
  slotMediaUrls?: Record<string, string>,
): Promise<Record<string, string>> {
  if (!slotMediaUrls) return {};
  const entries = Object.entries(slotMediaUrls);
  if (entries.length === 0) return {};
  const resolved: Record<string, string> = {};
  await Promise.all(
    entries.map(async ([k, v]) => {
      if (v) resolved[k] = await urlToDataUrl(v);
    }),
  );
  return resolved;
}

async function inlineHtmlImages(html: string): Promise<string> {
  const srcMatches = Array.from(html.matchAll(/(<img\b[^>]*\bsrc=["'])([^"']+)(["'])/gi));
  if (srcMatches.length === 0) return html;
  let result = html;
  for (const match of srcMatches) {
    const origUrl = match[2];
    if (origUrl && !origUrl.startsWith('data:')) {
      const dataUrl = await urlToDataUrl(origUrl);
      if (dataUrl.startsWith('data:')) {
        result = result.replace(match[0], `${match[1]}${dataUrl}${match[3]}`);
      }
    }
  }
  return result;
}

async function inlineCssUrls(css: string): Promise<string> {
  const matches = Array.from(css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi));
  if (matches.length === 0) return css;
  let result = css;
  for (const match of matches) {
    const origUrl = (match[2] || '').trim();
    if (origUrl && !origUrl.startsWith('data:') && !origUrl.startsWith('#')) {
      const dataUrl = await urlToDataUrl(origUrl);
      if (dataUrl.startsWith('data:')) {
        result = result.replace(match[0], `url('${dataUrl}')`);
      }
    }
  }
  return result;
}

async function fetchInlineFontFaceCss(fontName: string): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const familyParam = encodeURIComponent(fontName).replace(/%20/g, '+');
    const cssRes = await fetch(
      `https://fonts.googleapis.com/css2?family=${familyParam}:wght@400;600;700;800&display=swap`,
      { signal: controller.signal },
    );
    clearTimeout(timer);
    if (!cssRes.ok) return '';
    let cssText = await cssRes.text();
    const urlMatches = Array.from(cssText.matchAll(/url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/g));
    const uniqueUrls = Array.from(new Set(urlMatches.map((m) => m[1]))).slice(0, 4);

    await Promise.all(
      uniqueUrls.map(async (fontUrl) => {
        const dataUri = await urlToDataUrl(fontUrl);
        if (dataUri.startsWith('data:')) {
          cssText = cssText.split(fontUrl).join(dataUri);
        }
      }),
    );
    return cssText;
  } catch {
    return '';
  }
}

const VIRTUAL_CLOCK_SHIM = `
(function() {
  var virtualNow = 0;
  var nextId = 1;
  var timers = [];
  var rafs = [];
  var origPerfNow = window.performance && window.performance.now
    ? window.performance.now.bind(window.performance)
    : function() { return Date.now(); };

  window.__fxVirtualNow = function() { return virtualNow; };

  window.setTimeout = function(fn, delay) {
    var id = nextId++;
    var args = Array.prototype.slice.call(arguments, 2);
    timers.push({
      id: id,
      fn: fn,
      args: args,
      dueAt: virtualNow + Math.max(0, Number(delay) || 0),
      interval: null
    });
    return id;
  };

  window.clearTimeout = function(id) {
    timers = timers.filter(function(t) { return t.id !== id; });
  };

  window.setInterval = function(fn, delay) {
    var id = nextId++;
    var args = Array.prototype.slice.call(arguments, 2);
    var step = Math.max(16, Number(delay) || 16);
    timers.push({
      id: id,
      fn: fn,
      args: args,
      dueAt: virtualNow + step,
      interval: step
    });
    return id;
  };

  window.clearInterval = window.clearTimeout;

  window.requestAnimationFrame = function(fn) {
    var id = nextId++;
    rafs.push({ id: id, fn: fn, dueAt: virtualNow + 16.67 });
    return id;
  };

  window.cancelAnimationFrame = function(id) {
    rafs = rafs.filter(function(r) { return r.id !== id; });
  };

  try {
    if (window.performance) {
      Object.defineProperty(window.performance, 'now', {
        configurable: true,
        value: function() { return virtualNow; }
      });
    }
  } catch (e) {
    void origPerfNow;
  }

  window.__fxAdvanceTo = function(targetMs) {
    var safety = 0;
    while (safety < 400) {
      safety++;
      timers.sort(function(a, b) { return a.dueAt - b.dueAt; });
      rafs.sort(function(a, b) { return a.dueAt - b.dueAt; });

      var nextTimer = timers[0];
      var nextRaf = rafs[0];
      var nextDue = Infinity;
      var pick = null;

      if (nextTimer && nextTimer.dueAt <= targetMs) {
        nextDue = nextTimer.dueAt;
        pick = 'timer';
      }
      if (nextRaf && nextRaf.dueAt <= targetMs && nextRaf.dueAt < nextDue) {
        nextDue = nextRaf.dueAt;
        pick = 'raf';
      }
      if (!pick) break;

      virtualNow = nextDue;
      if (pick === 'timer') {
        var item = timers.shift();
        if (item && typeof item.fn === 'function') {
          try { item.fn.apply(window, item.args || []); } catch (err) {}
          if (item.interval !== null) {
            timers.push({
              id: item.id,
              fn: item.fn,
              args: item.args,
              dueAt: virtualNow + item.interval,
              interval: item.interval
            });
          }
        }
      } else {
        var rafItem = rafs.shift();
        if (rafItem && typeof rafItem.fn === 'function') {
          try { rafItem.fn(virtualNow); } catch (err) {}
        }
      }
    }
    virtualNow = targetMs;
  };
})();
`;

const ANIMATED_STYLE_PROPS: Array<keyof CSSStyleDeclaration> = [
  'opacity',
  'transform',
  'transformOrigin',
  'filter',
  'clipPath',
  'textShadow',
  'boxShadow',
  'color',
  'backgroundColor',
  'borderColor',
  'visibility',
];

function serializeSnapshotToSvgDataUrl(
  liveDoc: Document,
  liveWin: Window,
  stageW: number,
  stageH: number,
  inlineFontCss: string,
): string {
  const cloneRoot = liveDoc.documentElement.cloneNode(true) as HTMLElement;

  // Strip external links and scripts so foreignObject remains 100% static and taint-free
  cloneRoot.querySelectorAll('script, link[rel="stylesheet"]').forEach((node) => node.remove());

  if (inlineFontCss) {
    const head = cloneRoot.querySelector('head');
    if (head) {
      const styleEl = liveDoc.createElement('style');
      styleEl.textContent = inlineFontCss;
      head.insertBefore(styleEl, head.firstChild);
    }
  }

  const liveEls = liveDoc.querySelectorAll('*');
  const cloneEls = cloneRoot.querySelectorAll('*');
  const count = Math.min(liveEls.length, cloneEls.length);

  for (let i = 0; i < count; i++) {
    const liveEl = liveEls[i] as HTMLElement;
    const cloneEl = cloneEls[i] as HTMLElement;
    if (!cloneEl.style) continue;

    const cs = liveWin.getComputedStyle(liveEl);
    for (const prop of ANIMATED_STYLE_PROPS) {
      const val = cs[prop];
      if (typeof val === 'string' && val) {
        (cloneEl.style as unknown as Record<string, string>)[prop as string] = val;
      }
    }

    // Freeze live strokeDashoffset for SVG path animations
    if (cs.strokeDashoffset && cs.strokeDashoffset !== '0px') {
      cloneEl.style.strokeDashoffset = cs.strokeDashoffset;
    }

    // Disable CSS animations/transitions in static snapshot so SVG doesn't reset them to frame 0
    cloneEl.style.animation = 'none';
    cloneEl.style.transition = 'none';
  }

  // Convert live <canvas> elements (e.g. particle/glow/waveform scripts) into PNG <img> snapshots
  const liveCanvases = liveDoc.querySelectorAll('canvas');
  const cloneCanvases = cloneRoot.querySelectorAll('canvas');
  for (let i = 0; i < Math.min(liveCanvases.length, cloneCanvases.length); i++) {
    const liveCanvas = liveCanvases[i];
    const cloneCanvas = cloneCanvases[i];
    try {
      const pngUrl = liveCanvas.toDataURL('image/png');
      const img = liveDoc.createElement('img');
      img.src = pngUrl;
      img.className = cloneCanvas.className;
      img.setAttribute('style', cloneCanvas.getAttribute('style') || '');
      img.style.width = cloneCanvas.style.width || `${liveCanvas.clientWidth || stageW}px`;
      img.style.height = cloneCanvas.style.height || `${liveCanvas.clientHeight || stageH}px`;
      cloneCanvas.parentNode?.replaceChild(img, cloneCanvas);
    } catch {
      // ignore unreadable canvas
    }
  }

  const xhtml = new XMLSerializer().serializeToString(cloneRoot);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${stageW}" height="${stageH}" viewBox="0 0 ${stageW} ${stageH}"><foreignObject x="0" y="0" width="${stageW}" height="${stageH}">${xhtml}</foreignObject></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function loadSvgImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to rasterize HTML template frame.'));
    img.src = dataUrl;
  });
}

export async function createDomFrameCaptureSession(
  params: DomTemplateRendererParams,
): Promise<DomFrameCaptureSession> {
  const stageWidth = params.aspectRatio === '16:9' ? 640 : 360;
  const stageHeight =
    params.aspectRatio === '9:16' ? 640 : params.aspectRatio === '1:1' ? 360 : 360;

  const activeFont = FONT_OPTIONS.find((f) => f.id === params.fontId) ?? FONT_OPTIONS[0];
  const [safeSlotMediaUrls, safeHtmlCode, safeCssCode, inlineFontCss] = await Promise.all([
    inlineSlotMediaUrls(params.slotMediaUrls),
    inlineHtmlImages(params.htmlCode),
    inlineCssUrls(params.cssCode),
    fetchInlineFontFaceCss(activeFont.name),
  ]);

  // Build HTML doc without external photo backdrop (bgCanvas paints backdrop/color cleanly)
  const rawDoc = buildCustomizableEffectDocument(
    safeHtmlCode,
    safeCssCode,
    params.jsCode,
    {
      customText: params.customText,
      slotTexts: params.slotTexts,
      slotMediaUrls: safeSlotMediaUrls,
      fontFamily: activeFont.family,
      textColor: params.textColor,
      fontSize: Math.max(24, Math.round(params.fontSize * 0.65)),
      photoUrl: null,
      motionModel: params.motionModel,
      speedMultiplier: params.speedMultiplier,
    },
    false,
  );

  // Inject our virtual clock shim right before the first <script>
  const docWithClock = rawDoc.replace(
    '<script>',
    `<script>\n${VIRTUAL_CLOCK_SHIM}\n</script>\n<script>`,
  );

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '-9999px';
  iframe.style.width = `${stageWidth}px`;
  iframe.style.height = `${stageHeight}px`;
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.style.background = 'transparent';

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('HTML template frame setup timed out.')), 4000);
    iframe.onload = () => {
      clearTimeout(timeout);
      resolve();
    };
    iframe.srcdoc = docWithClock;
    document.body.appendChild(iframe);
  });

  const liveDoc = iframe.contentDocument;
  const liveWin = iframe.contentWindow as (Window & {
    __fxAdvanceTo?: (ms: number) => void;
  }) | null;

  if (!liveDoc || !liveWin) {
    iframe.remove();
    throw new Error('Could not access isolated template DOM for rendering.');
  }

  // Wait briefly for inline data-URI images inside template to decode
  const imgs = Array.from(liveDoc.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((res) => {
            img.onload = () => res();
            img.onerror = () => res();
          }),
    ),
  );

  const animStartMs = new WeakMap<Animation, number>();
  const registerCurrentAnimations = (atMs: number) => {
    if (typeof liveDoc.getAnimations !== 'function') return;
    const anims = liveDoc.getAnimations();
    for (const anim of anims) {
      if (!animStartMs.has(anim)) {
        animStartMs.set(anim, atMs);
      }
      anim.pause();
    }
  };

  registerCurrentAnimations(0);

  return {
    stageWidth,
    stageHeight,
    renderFrameAt: async (targetCtx, targetWidth, targetHeight, elapsedMs) => {
      const scaledMs = elapsedMs * Math.max(0.4, params.speedMultiplier);
      if (typeof liveWin.__fxAdvanceTo === 'function') {
        liveWin.__fxAdvanceTo(scaledMs);
      }
      registerCurrentAnimations(scaledMs);

      if (typeof liveDoc.getAnimations === 'function') {
        const anims = liveDoc.getAnimations();
        for (const anim of anims) {
          const startedAt = animStartMs.get(anim) ?? 0;
          anim.pause();
          try {
            anim.currentTime = Math.max(0, scaledMs - startedAt);
          } catch {
            // ignore non-scrubbable animations
          }
        }
      }

      const svgDataUrl = serializeSnapshotToSvgDataUrl(
        liveDoc,
        liveWin,
        stageWidth,
        stageHeight,
        inlineFontCss,
      );
      const svgImg = await loadSvgImage(svgDataUrl);
      targetCtx.clearRect(0, 0, targetWidth, targetHeight);
      targetCtx.drawImage(svgImg, 0, 0, targetWidth, targetHeight);
    },
    dispose: () => {
      iframe.remove();
    },
  };
}
