import { AnimationTemplateId } from '../types/studio';

export interface EffectCustomizationParams {
  customText?: string;
  slotTexts?: Record<string, string>;
  slotMediaUrls?: Record<string, string>;
  fontFamily?: string;
  textColor?: string;
  fontSize?: number;
  photoUrl?: string | null;
  motionModel?: 'original' | AnimationTemplateId;
  speedMultiplier?: number;
}

export interface ParsedHtmlParts {
  title: string;
  htmlCode: string;
  cssCode: string;
  jsCode: string;
}

export interface EditableEffectSlot {
  slotId: string;
  label: string;
  defaultText: string;
}

export interface EditableMediaSlot {
  slotId: string;
  label: string;
  isImageTag: boolean;
}

export const RECOMMENDED_ANIMATION_BY_FONT: Record<string, AnimationTemplateId> = {
  'hind-siliguri': 'kinetic-pop',
  'baloo-da-2': 'kinetic-pop',
  'anek-bangla': 'zoom-blur',
  'noto-sans-bengali': 'karaoke-highlight',
  galada: 'slide-up',
  'tiro-bangla': 'typewriter',
  mina: 'wave-bounce',
  outfit: 'neon-pulse',
  oswald: 'glitch-cut',
  bricolage: 'zoom-blur',
  playfair: 'typewriter',
};

export function parseUploadedHtmlFile(rawText: string, filename = ''): ParsedHtmlParts {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.css')) {
    return {
      title: filename.replace(/\.css$/i, ''),
      htmlCode: '<div class="fx-wrap"><h1 id="fx-main-text">স্বপ্ন দেখো বড়</h1></div>',
      cssCode: rawText.trim(),
      jsCode: '',
    };
  }
  if (lower.endsWith('.js')) {
    return {
      title: filename.replace(/\.js$/i, ''),
      htmlCode: '<div class="fx-wrap"><h1 id="fx-main-text">স্বপ্ন দেখো বড়</h1></div>',
      cssCode: `body { margin: 0; height: 100vh; display: grid; place-items: center; background: transparent; font-family: 'Hind Siliguri', sans-serif; color: #fff; }`,
      jsCode: rawText.trim(),
    };
  }

  const titleMatch = rawText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? titleMatch[1].trim().slice(0, 80)
    : filename.replace(/\.(html|htm)$/i, '') || 'Uploaded Effect';

  const cssBlocks: string[] = [];
  let withoutStyles = rawText.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_m, inner) => {
    if (inner && inner.trim()) cssBlocks.push(inner.trim());
    return '';
  });

  const jsBlocks: string[] = [];
  withoutStyles = withoutStyles.replace(
    /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi,
    (_m, inner) => {
      if (inner && inner.trim()) jsBlocks.push(inner.trim());
      return '';
    },
  );

  withoutStyles = withoutStyles.replace(/<script[^>]*\bsrc=[^>]*>[\s\S]*?<\/script>/gi, '');

  const bodyMatch = withoutStyles.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const htmlCode = (bodyMatch ? bodyMatch[1] : withoutStyles)
    .replace(/<!doctype[^>]*>/gi, '')
    .replace(/<\/?(html|head|meta|link|title)[^>]*>/gi, '')
    .trim();

  return {
    title,
    htmlCode: htmlCode || '<div id="fx-main-text">Uploaded Effect</div>',
    cssCode: cssBlocks.join('\n\n'),
    jsCode: jsBlocks.join('\n\n'),
  };
}

const ANIMATABLE_SELECTORS =
  '#fx-main-text, [data-fx-slot], h1, h2, h3, .motion-title, .neon-title, .fx-main-text';

const MOTION_MODEL_CSS: Record<
  Exclude<EffectCustomizationParams['motionModel'], 'original' | undefined>,
  string
> = {
  'kinetic-pop': `
    @keyframes fxPopIn {
      0% { opacity: 0; transform: scale(0.35) translateY(24px); }
      65% { opacity: 1; transform: scale(1.09) translateY(-4px); }
      100% { opacity: 1; transform: scale(1) translateY(0); }
    }
    ${ANIMATABLE_SELECTORS} {
      animation: fxPopIn var(--fx-anim-dur, 0.9s) cubic-bezier(0.34, 1.56, 0.64, 1) forwards !important;
    }
  `,
  typewriter: `
    @keyframes fxTypeFade {
      0% { clip-path: inset(0 100% 0 0); opacity: 0.4; }
      100% { clip-path: inset(0 0 0 0); opacity: 1; }
    }
    ${ANIMATABLE_SELECTORS} {
      animation: fxTypeFade var(--fx-anim-dur, 1.4s) steps(24, end) forwards !important;
    }
  `,
  'slide-up': `
    @keyframes fxSlideUp {
      0% { opacity: 0; transform: translateY(48px); }
      100% { opacity: 1; transform: translateY(0); }
    }
    ${ANIMATABLE_SELECTORS} {
      animation: fxSlideUp var(--fx-anim-dur, 0.85s) cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
    }
  `,
  'neon-pulse': `
    @keyframes fxNeonPulse {
      0%, 100% { text-shadow: 0 0 10px var(--fx-text-color, #00e5ff), 0 0 28px var(--fx-text-color, #00e5ff); transform: scale(1); }
      50% { text-shadow: 0 0 18px var(--fx-text-color, #00e5ff), 0 0 46px var(--fx-text-color, #00e5ff); transform: scale(1.03); }
    }
    ${ANIMATABLE_SELECTORS} {
      animation: fxNeonPulse var(--fx-anim-dur, 1.6s) ease-in-out infinite !important;
    }
  `,
  'wave-bounce': `
    @keyframes fxWaveFloat {
      0%, 100% { transform: translateY(0px) rotate(0deg); }
      50% { transform: translateY(-12px) rotate(-1deg); }
    }
    ${ANIMATABLE_SELECTORS} {
      animation: fxWaveFloat var(--fx-anim-dur, 1.5s) ease-in-out infinite !important;
    }
  `,
  'glitch-cut': `
    @keyframes fxGlitch {
      0% { transform: translate(0); text-shadow: -3px 0 #ff2a6d, 3px 0 #05d9e8; }
      20% { transform: translate(-4px, 2px); text-shadow: 4px 0 #ff2a6d, -4px 0 #05d9e8; }
      40% { transform: translate(4px, -2px); text-shadow: -3px 0 #ff2a6d, 3px 0 #05d9e8; }
      60%, 100% { transform: translate(0); text-shadow: 0 4px 18px rgba(0,0,0,0.5); }
    }
    ${ANIMATABLE_SELECTORS} {
      animation: fxGlitch var(--fx-anim-dur, 1.2s) steps(4, end) infinite !important;
    }
  `,
  'zoom-blur': `
    @keyframes fxZoomSlam {
      0% { opacity: 0; transform: scale(1.9); filter: blur(6px); }
      100% { opacity: 1; transform: scale(1); filter: blur(0px); }
    }
    ${ANIMATABLE_SELECTORS} {
      animation: fxZoomSlam var(--fx-anim-dur, 0.75s) cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
    }
  `,
  'karaoke-highlight': `
    @keyframes fxHighlightSweep {
      0% { filter: brightness(0.85); transform: scale(0.97); }
      50% { filter: brightness(1.15); transform: scale(1.04); }
      100% { filter: brightness(1); transform: scale(1); }
    }
    ${ANIMATABLE_SELECTORS} {
      animation: fxHighlightSweep var(--fx-anim-dur, 1.4s) ease-in-out infinite !important;
    }
  `,
};

export function buildCustomizableEffectDocument(
  htmlCode: string,
  cssCode: string,
  jsCode: string,
  params: EffectCustomizationParams = {},
  includeGoogleFonts = true,
): string {
  const safeTextColor = params.textColor || '';
  const safeFont = params.fontFamily || '';
  const safeFontSize = params.fontSize ? `${params.fontSize}px` : '';
  const speed = params.speedMultiplier ?? 1;
  const durSec = `${(1.1 / Math.max(0.4, speed)).toFixed(2)}s`;

  const motionCss =
    params.motionModel && params.motionModel !== 'original'
      ? MOTION_MODEL_CSS[params.motionModel] || ''
      : '';

  const fontLink = includeGoogleFonts
    ? `<link href="https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@500;700;800&family=Baloo+Da+2:wght@500;700;800&family=Bricolage+Grotesque:wght@600;800&family=Galada&family=Hind+Siliguri:wght@400;500;600;700&family=Mina:wght@400;700&family=Noto+Sans+Bengali:wght@400;700;800&family=Oswald:wght@600;700&family=Outfit:wght@500;600;700&family=Playfair+Display:ital,wght@0,700;1,700&family=Tiro+Bangla:ital@0;1&display=swap" rel="stylesheet" />`
    : '';

  const photoHtml = params.photoUrl
    ? `<div id="fx-custom-photo-layer" style="position:fixed;inset:0;z-index:-1;background-image:url('${params.photoUrl}');background-size:cover;background-position:center;"><div style="position:absolute;inset:0;background:rgba(0,0,0,0.28);"></div></div>`
    : '';

  const overrideCss = `
    :root {
      ${safeTextColor ? `--fx-text-color: ${safeTextColor};` : ''}
      ${safeFont ? `--fx-font-family: ${safeFont};` : ''}
      ${safeFontSize ? `--fx-font-size: ${safeFontSize};` : ''}
      --fx-anim-dur: ${durSec};
    }
    html, body, .stage, .container, .wrapper, .scene, .wrap, .hero, .backdrop, .bg, main, section {
      ${
        !params.photoUrl
          ? `background: transparent !important;
      background-color: transparent !important;
      background-image: none !important;`
          : ''
      }
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: transparent !important;
      ${safeFont ? `font-family: ${safeFont} !important;` : ''}
    }
    ${
      safeFont
        ? `
      body, h1, h2, h3, h4, p, span, a, div, #fx-main-text, [data-fx-slot] {
        font-family: ${safeFont} !important;
      }
    `
        : ''
    }
    ${
      safeTextColor || safeFontSize
        ? `
      #fx-main-text, h1, h2, h3, .motion-title, .neon-title, .fx-main-text {
        ${safeTextColor ? `color: ${safeTextColor} !important;` : ''}
        ${safeFontSize ? `font-size: ${safeFontSize} !important;` : ''}
      }
    `
        : ''
    }
    ${motionCss}
  `;

  const preInitScript = `
    (function() {
      function escapeWithBr(str) {
        return String(str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/\\n/g, '<br>');
      }

      var customText = ${JSON.stringify(params.customText ?? '')};
      var slotTexts = ${JSON.stringify(params.slotTexts ?? {})};
      var slotMediaUrls = ${JSON.stringify(params.slotMediaUrls ?? {})};
      var photoUrl = ${JSON.stringify(params.photoUrl ?? '')};

      function applyMediaToEl(el, url) {
        if (!el || !url) return;
        if (el.tagName === 'IMG') {
          el.src = url;
          el.style.display = 'block';
          el.style.opacity = '1';
        } else {
          el.style.backgroundImage = "url('" + url + "')";
          el.style.backgroundSize = 'cover';
          el.style.backgroundPosition = 'center';
          el.style.opacity = '1';
        }
      }

      if (customText && customText.trim().length > 0) {
        var target = document.getElementById('fx-main-text') ||
          document.querySelector('h1, h2, .motion-title, .neon-title, h3, p');
        if (target) {
          target.innerHTML = escapeWithBr(customText);
        }
      }

      if (slotTexts && typeof slotTexts === 'object') {
        Object.keys(slotTexts).forEach(function(slotKey) {
          if (slotKey === 'fx-main-text') return;
          var val = slotTexts[slotKey];
          if (typeof val !== 'string' || val.trim().length === 0) return;
          var el = document.querySelector('[data-fx-slot="' + slotKey + '"]') || document.getElementById(slotKey);
          if (!el && slotKey.indexOf('auto_') === 0) {
            var idx = Number(slotKey.replace('auto_', ''));
            var candidates = document.querySelectorAll('h1, h2, h3, h4, p, .badge, .subtitle, .tagline, .caption, .kinetic-word, .word, .line, .fx-section');
            el = candidates[idx] || null;
          }
          if (el) {
            el.innerHTML = escapeWithBr(val);
          }
        });
      }

      if (slotMediaUrls && typeof slotMediaUrls === 'object') {
        Object.keys(slotMediaUrls).forEach(function(mediaKey) {
          var mediaUrl = slotMediaUrls[mediaKey];
          if (typeof mediaUrl !== 'string' || !mediaUrl) return;
          var mediaEl =
            document.querySelector('[data-fx-media-slot="' + mediaKey + '"]') ||
            document.getElementById(mediaKey);
          if (!mediaEl && mediaKey.indexOf('media_img_') === 0) {
            var imgIdx = Number(mediaKey.replace('media_img_', ''));
            mediaEl = document.querySelectorAll('img')[imgIdx] || null;
          }
          if (!mediaEl && mediaKey.indexOf('media_box_') === 0) {
            var boxIdx = Number(mediaKey.replace('media_box_', ''));
            mediaEl = document.querySelectorAll('.photo-box, .image-box, .img-box, .avatar, .thumb')[boxIdx] || null;
          }
          applyMediaToEl(mediaEl, mediaUrl);
        });
      }

      if (photoUrl) {
        var imgSlot = document.getElementById('fx-photo-bg') || document.querySelector('img');
        applyMediaToEl(imgSlot, photoUrl);
      }
    })();
  `;

  return `<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${fontLink}
  <style>
${cssCode}
  </style>
  <style>
${overrideCss}
  </style>
</head>
<body>
${photoHtml}
${htmlCode}
  <script>
${preInitScript}
try {
${jsCode}
} catch (err) {
  console.error('Effect runtime error:', err);
}
  </script>
</body>
</html>`;
}

export function extractDefaultTextFromHtml(htmlCode: string): string {
  if (!htmlCode) return 'স্বপ্ন দেখো বড়';
  const idMatch = htmlCode.match(
    /<([a-z0-9]+)[^>]*id=["']fx-main-text["'][^>]*>([\s\S]*?)<\/\1>/i,
  );
  const headingMatch =
    idMatch ??
    htmlCode.match(/<(h1|h2|h3)[^>]*>([\s\S]*?)<\/\1>/i) ??
    htmlCode.match(
      /<div[^>]*class=["'][^"']*(?:title|text|caption)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
    );

  const raw = headingMatch ? headingMatch[headingMatch.length - 1] : htmlCode;
  const normalized = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  return normalized || 'স্বপ্ন দেখো বড়';
}

export function extractEditableElementsFromHtml(htmlCode: string): EditableEffectSlot[] {
  if (!htmlCode) return [];

  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(htmlCode, 'text/html');
      const seen = new Set<Element>();
      const slots: EditableEffectSlot[] = [];

      const formatLabel = (rawLabel: string | null | undefined, indexOneBased: number): string => {
        const cleaned = (rawLabel || '').trim();
        const isGenericClass =
          !cleaned ||
          /^(kinetic-word|word|char|line|text|title|fx-section|fx-word|box|item|span|div|p|h[1-6])$/i.test(
            cleaned,
          );
        if (indexOneBased === 1) {
          return isGenericClass ? 'Section 1 (Main)' : cleaned;
        }
        if (isGenericClass) {
          return `Section ${indexOneBased}`;
        }
        if (/^(section|সেকশন)/i.test(cleaned)) {
          return cleaned;
        }
        return `Section ${indexOneBased} · ${cleaned}`;
      };

      const pushEl = (el: Element, slotId: string, rawLabel?: string | null) => {
        if (seen.has(el)) return;
        const text = el.innerHTML
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+\n/g, '\n')
          .replace(/[ \t]{2,}/g, ' ')
          .trim();
        if (!text) return;
        seen.add(el);
        slots.push({
          slotId,
          label: formatLabel(rawLabel, slots.length + 1),
          defaultText: text,
        });
      };

      const mainEl = doc.getElementById('fx-main-text');
      if (mainEl) {
        pushEl(mainEl, 'fx-main-text', mainEl.getAttribute('data-fx-label'));
      }

      doc.querySelectorAll('[data-fx-slot]').forEach((el, idx) => {
        const slotId = el.getAttribute('data-fx-slot') || `slot_${idx + 2}`;
        const rawLabel =
          el.getAttribute('data-fx-label') || el.className?.toString().split(' ')[0];
        pushEl(el, slotId, rawLabel);
      });

      const candidates = doc.querySelectorAll(
        'h1, h2, h3, h4, p, .badge, .subtitle, .tagline, .caption, .kinetic-word, .word, .line, .fx-section',
      );
      candidates.forEach((el, idx) => {
        if (slots.length >= 20) return;
        const rawLabel =
          el.getAttribute('data-fx-label') ||
          el.className?.toString().split(' ')[0] ||
          el.tagName.toLowerCase();
        pushEl(el, el.id || `auto_${idx}`, rawLabel);
      });

      if (slots.length > 0) return slots;
    } catch {
      // fall through to simple extraction
    }
  }

  return [
    {
      slotId: 'fx-main-text',
      label: 'Section 1 (Main)',
      defaultText: extractDefaultTextFromHtml(htmlCode),
    },
  ];
}

export function extractEditableMediaSlotsFromHtml(htmlCode: string): EditableMediaSlot[] {
  if (!htmlCode || typeof DOMParser === 'undefined') return [];

  try {
    const doc = new DOMParser().parseFromString(htmlCode, 'text/html');
    const seen = new Set<Element>();
    const mediaSlots: EditableMediaSlot[] = [];

    const pushMedia = (el: Element, slotId: string, rawLabel?: string | null) => {
      if (seen.has(el)) return;
      seen.add(el);
      const isImageTag = el.tagName === 'IMG';
      const cleaned = (rawLabel || '').trim();
      const label = cleaned || `Photo ${mediaSlots.length + 1}`;
      mediaSlots.push({ slotId, label, isImageTag });
    };

    doc.querySelectorAll('[data-fx-media-slot]').forEach((el, idx) => {
      const slotId = el.getAttribute('data-fx-media-slot') || `media_${idx + 1}`;
      const label =
        el.getAttribute('data-fx-media-label') ||
        el.getAttribute('alt') ||
        `Photo ${mediaSlots.length + 1}`;
      pushMedia(el, slotId, label);
    });

    doc.querySelectorAll('img').forEach((el, idx) => {
      const slotId = el.getAttribute('data-fx-media-slot') || el.id || `media_img_${idx}`;
      const label =
        el.getAttribute('data-fx-media-label') ||
        el.getAttribute('alt') ||
        `Photo ${mediaSlots.length + 1}`;
      pushMedia(el, slotId, label);
    });

    doc
      .querySelectorAll('.photo-box, .image-box, .img-box, .avatar, .thumb')
      .forEach((el, idx) => {
        if (el.querySelector('img')) return;
        const slotId = el.getAttribute('data-fx-media-slot') || el.id || `media_box_${idx}`;
        const label =
          el.getAttribute('data-fx-media-label') || `Photo ${mediaSlots.length + 1}`;
        pushMedia(el, slotId, label);
      });

    return mediaSlots;
  } catch {
    return [];
  }
}
