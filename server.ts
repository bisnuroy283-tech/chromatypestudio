import 'dotenv/config';
import { GoogleGenAI, Type } from '@google/genai';
import express from 'express';
import ffmpegStatic from 'ffmpeg-static';
import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type RenderFormat = 'mp4' | 'webm' | 'mov';

type RenderHeader = {
  fps: number;
  width: number;
  height: number;
  format: RenderFormat;
  frameCount: number;
  frameFormat?: 'png' | 'jpeg';
  audioExt?: 'wav' | 'mp3' | 'm4a' | 'ogg';
  audioSize?: number;
};

const DEFAULT_ADMIN_PASSCODE_SHA256 =
  '83bd3c057a324b4856cf5e5e64dff68de0f3e0a5567a4025d29869a7e44e364a';

interface CachedVideoEntry {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  expiresAt: number;
}

const renderedVideoCache = new Map<string, CachedVideoEntry>();

function cacheRenderedVideo(buffer: Buffer, mimeType: string, filename: string): string {
  const now = Date.now();
  for (const [key, val] of renderedVideoCache.entries()) {
    if (val.expiresAt < now) renderedVideoCache.delete(key);
  }
  while (renderedVideoCache.size >= 8) {
    const oldestKey = renderedVideoCache.keys().next().value;
    if (!oldestKey) break;
    renderedVideoCache.delete(oldestKey);
  }
  const token = crypto.randomBytes(12).toString('hex');
  renderedVideoCache.set(token, {
    buffer,
    mimeType,
    filename,
    expiresAt: now + 15 * 60 * 1000,
  });
  return token;
}

type ScriptIdea = {
  title: string;
  overlayText: string;
  recommendedAnimation:
    | 'typewriter'
    | 'kinetic-pop'
    | 'slide-up'
    | 'neon-pulse'
    | 'wave-bounce'
    | 'glitch-cut'
    | 'zoom-blur'
    | 'karaoke-highlight';
  recommendedAudio: 'none' | 'whoosh-pop' | 'type-click' | 'neon-rise' | 'lofi-chord';
  hookNote: string;
};

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedFfmpegPath: string | null | undefined;

function verifyFfmpegBinary(binPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(binPath, ['-version'], (err) => {
      resolve(!err);
    });
  });
}

async function resolveFfmpegExecutable(): Promise<string | null> {
  if (cachedFfmpegPath !== undefined) return cachedFfmpegPath;

  const candidates: string[] = [];
  if (process.env.FFMPEG_PATH?.trim()) {
    candidates.push(process.env.FFMPEG_PATH.trim());
  }
  if (typeof ffmpegStatic === 'string' && ffmpegStatic.trim()) {
    const staticPath = ffmpegStatic.trim();
    try {
      if (fsSync.existsSync(staticPath)) {
        fsSync.chmodSync(staticPath, 0o755);
      }
    } catch {
      // ignore chmod errors on read-only mounts
    }
    candidates.push(staticPath);
  }
  candidates.push('ffmpeg');

  for (const candidate of candidates) {
    if (await verifyFfmpegBinary(candidate)) {
      cachedFfmpegPath = candidate;
      return candidate;
    }
  }

  cachedFfmpegPath = null;
  return null;
}

function runFfmpeg(ffmpegBin: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    proc.on('error', (err) => {
      reject(new Error(`Failed to start FFmpeg: ${err.message}`));
    });
    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-700)}`));
      }
    });
  });
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;
  const ffmpegBinAtStartup = await resolveFfmpegExecutable();
  const ffmpegReady = Boolean(ffmpegBinAtStartup);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      ffmpegAvailable: ffmpegReady,
      geminiConfigured: Boolean(getGeminiClient()),
    });
  });

  app.post('/api/admin/verify-passcode', express.json({ limit: '16kb' }), (req, res) => {
    const raw = typeof req.body?.passcode === 'string' ? req.body.passcode.trim().slice(0, 32) : '';
    if (!raw) {
      res.status(400).json({ ok: false, error: 'Passcode is required.' });
      return;
    }

    const expectedHex = process.env.ADMIN_PANEL_PASSCODE
      ? crypto.createHash('sha256').update(process.env.ADMIN_PANEL_PASSCODE.trim()).digest('hex')
      : DEFAULT_ADMIN_PASSCODE_SHA256;

    const enteredBuf = crypto.createHash('sha256').update(raw).digest();
    const expectedBuf = Buffer.from(expectedHex, 'hex');

    if (enteredBuf.length === expectedBuf.length && crypto.timingSafeEqual(enteredBuf, expectedBuf)) {
      res.json({ ok: true });
      return;
    }

    res.status(401).json({ ok: false, error: 'ভুল অ্যাডমিন পাসওয়ার্ড! আবার চেষ্টা করুন।' });
  });

  app.get(['/api/download/:token', '/api/download/:token/:filename'], (req, res) => {
    const token = String(req.params.token || '').replace(/[^a-f0-9]/gi, '');
    const entry = renderedVideoCache.get(token);
    if (!entry || entry.expiresAt < Date.now()) {
      if (entry) renderedVideoCache.delete(token);
      res.status(404).send('Download link expired. Please render or save from gallery.');
      return;
    }
    const safeName = entry.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('Content-Length', String(entry.buffer.length));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(entry.buffer);
  });

  app.post(
    '/api/cache-download',
    express.raw({ type: '*/*', limit: '60mb' }),
    (req, res) => {
      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        res.status(400).json({ error: 'Empty video file.' });
        return;
      }
      const rawName =
        typeof req.query.filename === 'string' && req.query.filename.trim()
          ? req.query.filename.trim()
          : `chromatypestudio-${Date.now()}.mp4`;
      const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const ext = safeName.split('.').pop()?.toLowerCase();
      const mimeType =
        ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : 'video/mp4';

      const token = cacheRenderedVideo(body, mimeType, safeName);
      res.json({
        downloadUrl: `/api/download/${token}/${encodeURIComponent(safeName)}`,
        filename: safeName,
        mimeType,
      });
    },
  );

  app.post('/api/generate-script', express.json({ limit: '1mb' }), async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to generate AI scripts.',
      });
      return;
    }

    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 240) : '';
    const language = req.body?.language === 'en' ? 'English' : 'Bengali (with natural Banglish/English creator terms if fitting)';
    const tone = typeof req.body?.tone === 'string' ? req.body.tone.trim().slice(0, 40) : 'Viral Reels Hook';

    if (!topic) {
      res.status(400).json({ error: 'Please enter a video topic or prompt.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate 3 high-retention CapCut text overlay scripts for a short social video.
Topic: "${topic}"
Language: ${language}
Style/Tone: ${tone}

Rules for each overlayText:
- Keep it punchy and readable over video: 2 short lines separated by "\\n" (max 45 characters total).
- Suggest the best matching animation from: typewriter, kinetic-pop, slide-up, neon-pulse, wave-bounce, glitch-cut, zoom-blur, karaoke-highlight.
- Suggest the best matching sound preset from: whoosh-pop, type-click, neon-rise, lofi-chord, none.`,
        config: {
          systemInstruction:
            'You are a short-form video editor and copywriter specializing in CapCut text overlays for Reels, Shorts, and TikTok.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: 'Short 2-4 word label for the script.' },
                overlayText: {
                  type: Type.STRING,
                  description: '2-line overlay text separated by newline.',
                },
                recommendedAnimation: {
                  type: Type.STRING,
                  description:
                    'One of: typewriter, kinetic-pop, slide-up, neon-pulse, wave-bounce, glitch-cut, zoom-blur, karaoke-highlight',
                },
                recommendedAudio: {
                  type: Type.STRING,
                  description: 'One of: none, whoosh-pop, type-click, neon-rise, lofi-chord',
                },
                hookNote: {
                  type: Type.STRING,
                  description: 'Brief 1-sentence reason why this hook works.',
                },
              },
              required: [
                'title',
                'overlayText',
                'recommendedAnimation',
                'recommendedAudio',
                'hookNote',
              ],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const parsed = JSON.parse(rawText) as ScriptIdea[];
      res.json({ ideas: Array.isArray(parsed) ? parsed.slice(0, 4) : [] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate AI scripts.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/analyze-effect', express.json({ limit: '1mb' }), async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to analyze and auto-fix HTML effects.',
      });
      return;
    }

    const htmlCode = typeof req.body?.htmlCode === 'string' ? req.body.htmlCode.slice(0, 16000) : '';
    const cssCode = typeof req.body?.cssCode === 'string' ? req.body.cssCode.slice(0, 16000) : '';
    const jsCode = typeof req.body?.jsCode === 'string' ? req.body.jsCode.slice(0, 16000) : '';
    const videoGoal =
      typeof req.body?.videoGoal === 'string' ? req.body.videoGoal.trim().slice(0, 200) : '';
    const langLabel = req.body?.language === 'en' ? 'English' : 'Bengali';

    if (!htmlCode.trim() && !cssCode.trim() && !jsCode.trim()) {
      res.status(400).json({ error: 'Provide HTML, CSS, or JavaScript code to analyze.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze, fix, and adapt this HTML/CSS/JS video overlay effect so it renders cleanly at any mobile aspect ratio (9:16, 1:1, 16:9) with a transparent background AND every text element, font, and animation can be dynamically customized by users.
${videoGoal ? `Intended Video Purpose: "${videoGoal}"` : ''}
Response Language for summary, editableElements labels, and impactInsights: ${langLabel}

--- HTML ---
${htmlCode}

--- CSS ---
${cssCode}

--- JS ---
${jsCode}

Requirements for fixedHtml, fixedCss, fixedJs:
1. REMOVE ALL PAGE / CONTAINER BACKGROUNDS: Strip any solid color, gradient, or image background from html, body, .stage, .container, .wrapper, .scene, .wrap, main, section so background is 100% transparent (background: transparent !important). If JS draws on a <canvas> with fillRect as a solid background, use clearRect instead so the canvas remains transparent. Set body margin: 0, width: 100vw, height: 100vh, background: transparent, overflow: hidden.
2. SECTION BREAKDOWN FOR EVERY TEMPLATE: Scan ALL visible text elements (headline, phrases, lines, words, subtitle, badge, tag, CTA, paragraphs, card items, etc.) and make EVERY piece individually editable just like structured template sections:
   - Set id="fx-main-text" and data-fx-label="সেকশন ১ · মূল টেক্সট" (or "Section 1 · Main Text" matching ${langLabel}) on the first/primary text element.
   - Set data-fx-slot="section_2", data-fx-slot="section_3", etc., AND data-fx-label="সেকশন ২ · ..." (or "Section 2 · ..." in ${langLabel}) on every other visible text block, phrase, badge, or subtitle.
   - If the uploaded HTML only has a single multi-word/multi-line headline or paragraph with no secondary text blocks, split natural phrases or lines inside it into clean inline/block spans (#fx-main-text for section 1, and data-fx-slot="section_2", "section_3", etc. for remaining phrases/lines) while keeping the exact visual layout & animation intact so EVERY template has multiple clean editable sections!
   - Bind any photo/image background slot with id="fx-photo-bg", AND tag ALL <img> or photo/avatar/thumbnail/media slots inside the HTML with data-fx-media-slot="media_1", data-fx-media-slot="media_2", etc. and data-fx-media-label="..." (in ${langLabel}) so users can upload photos directly into every photo slot of the code!
3. In CSS, make sure ALL text elements inherit font-family via var(--fx-font-family, 'Hind Siliguri', sans-serif) and do NOT hardcode overriding !important font-family or !important animation locks that would block dynamic font/animation model switching. Use var(--fx-text-color, #ffffff) and var(--fx-font-size, 42px) with clean fallbacks.
4. In JS and CSS, preserve the exact uploaded animation/motion effect so it plays smoothly right away and also stays responsive when any section text/font/slot element is dynamically replaced.
5. In editableElements, list every editable section detected (#fx-main-text first, then section_2, section_3, etc.) with { slotId, label, defaultText }.
6. In impactInsights, explain 3 to 5 specific parameters/elements (e.g., Editable Sections, Font -> Animation change, Background Removal, Color/Glow) and how changing each affects the final video.`,
        config: {
          systemInstruction:
            'You are a senior motion graphics engineer and frontend specialist repairing and parameterizing HTML/CSS/JS video effects for dynamic multi-element, font, and animation customization.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedTitle: { type: Type.STRING },
              summary: { type: Type.STRING },
              extractedDefaultText: { type: Type.STRING },
              fixedHtml: { type: Type.STRING },
              fixedCss: { type: Type.STRING },
              fixedJs: { type: Type.STRING },
              editableElements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    slotId: { type: Type.STRING },
                    label: { type: Type.STRING },
                    defaultText: { type: Type.STRING },
                  },
                  required: ['slotId', 'label', 'defaultText'],
                },
              },
              impactInsights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    parameter: { type: Type.STRING },
                    whatChangesInVideo: { type: Type.STRING },
                  },
                  required: ['parameter', 'whatChangesInVideo'],
                },
              },
            },
            required: [
              'suggestedTitle',
              'summary',
              'extractedDefaultText',
              'fixedHtml',
              'fixedCss',
              'fixedJs',
              'editableElements',
              'impactInsights',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI effect analysis failed.';
      res.status(502).json({ error: msg });
    }
  });

  app.post(
    '/api/render',
    express.raw({ type: 'application/octet-stream', limit: '150mb' }),
    async (req, res) => {
      const startedAt = Date.now();
      const body = req.body as Buffer;

      if (!Buffer.isBuffer(body) || body.length < 8) {
        res.status(400).json({ error: 'Invalid binary render payload.' });
        return;
      }

      const ffmpegBin = await resolveFfmpegExecutable();
      if (!ffmpegBin) {
        res.status(503).json({ error: 'FFmpeg binary not available on server.' });
        return;
      }

      let tempDir = '';
      try {
        const headerLen = body.readUInt32LE(0);
        if (headerLen <= 0 || headerLen > 8192 || 4 + headerLen > body.length) {
          res.status(400).json({ error: 'Malformed render header.' });
          return;
        }

        const headerJson = body.subarray(4, 4 + headerLen).toString('utf8');
        const header = JSON.parse(headerJson) as RenderHeader;

        const fps = Math.max(15, Math.min(60, Math.round(Number(header.fps) || 30)));
        const frameCount = Math.max(1, Math.min(480, Math.round(Number(header.frameCount) || 0)));
        const format: RenderFormat =
          header.format === 'webm' ? 'webm' : header.format === 'mov' ? 'mov' : 'mp4';

        tempDir = await fs.mkdtemp(
          path.join(os.tmpdir(), `chromatypestudio-${crypto.randomUUID()}-`),
        );

        const frameExt = header.frameFormat === 'jpeg' ? 'jpg' : 'png';
        let offset = 4 + headerLen;
        const frameWrites: Array<Promise<void>> = [];
        for (let i = 0; i < frameCount; i++) {
          if (offset + 4 > body.length) {
            throw new Error(`Truncated frame header at frame ${i}`);
          }
          const frameLen = body.readUInt32LE(offset);
          offset += 4;
          if (frameLen <= 0 || offset + frameLen > body.length) {
            throw new Error(`Invalid frame payload length at frame ${i}`);
          }
          const frameBytes = body.subarray(offset, offset + frameLen);
          offset += frameLen;
          const frameName = `frame_${String(i).padStart(4, '0')}.${frameExt}`;
          frameWrites.push(fs.writeFile(path.join(tempDir, frameName), frameBytes));
        }
        await Promise.all(frameWrites);

        // Optional audio track appended after frames
        let audioPath: string | null = null;
        if (header.audioSize && header.audioSize > 0 && offset + header.audioSize <= body.length) {
          const allowedExt =
            header.audioExt === 'mp3' ||
            header.audioExt === 'm4a' ||
            header.audioExt === 'ogg'
              ? header.audioExt
              : 'wav';
          audioPath = path.join(tempDir, `audio.${allowedExt}`);
          const audioBytes = body.subarray(offset, offset + header.audioSize);
          await fs.writeFile(audioPath, audioBytes);
        }

        const outputExt = format === 'webm' ? 'webm' : format === 'mov' ? 'mov' : 'mp4';
        const outputFile = path.join(tempDir, `output.${outputExt}`);
        const inputPattern = path.join(tempDir, `frame_%04d.${frameExt}`);
        const durationSec = (frameCount / fps).toFixed(3);

        const baseInputs: string[] = ['-y', '-framerate', String(fps), '-i', inputPattern];
        if (audioPath) {
          baseInputs.push('-i', audioPath);
        }

        let codecArgs: string[] = [];
        if (format === 'webm') {
          codecArgs = [
            '-vf',
            'scale=trunc(iw/2)*2:trunc(ih/2)*2',
            '-c:v',
            'libvpx-vp9',
            '-pix_fmt',
            'yuva420p',
            '-crf',
            '28',
            '-b:v',
            '0',
            '-auto-alt-ref',
            '0',
            '-deadline',
            'realtime',
            '-cpu-used',
            '8',
            '-row-mt',
            '1',
          ];
          if (audioPath) {
            codecArgs.push('-c:a', 'libopus', '-b:a', '128k', '-t', durationSec);
          }
        } else if (format === 'mov') {
          codecArgs = [
            '-vf',
            'scale=trunc(iw/2)*2:trunc(ih/2)*2',
            '-c:v',
            'png',
            '-pix_fmt',
            'rgba',
          ];
          if (audioPath) {
            codecArgs.push('-c:a', 'aac', '-b:a', '192k', '-t', durationSec);
          }
        } else {
          codecArgs = [
            '-vf',
            'scale=trunc(iw/2)*2:trunc(ih/2)*2',
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-tune',
            'zerolatency',
            '-profile:v',
            'baseline',
            '-level',
            '4.0',
            '-crf',
            '21',
            '-threads',
            '0',
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart',
          ];
          if (audioPath) {
            codecArgs.push('-c:a', 'aac', '-ar', '44100', '-ac', '2', '-b:a', '128k', '-t', durationSec);
          }
        }

        await runFfmpeg(ffmpegBin, [...baseInputs, ...codecArgs, outputFile]);
        const videoBuffer = await fs.readFile(outputFile);
        const renderMs = Date.now() - startedAt;

        const mimeType =
          format === 'webm'
            ? 'video/webm'
            : format === 'mov'
              ? 'video/quicktime'
              : 'video/mp4';

        const filename = `chromatypestudio-${Date.now()}.${outputExt}`;
        const downloadToken = cacheRenderedVideo(videoBuffer, mimeType, filename);

        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Length', String(videoBuffer.length));
        res.setHeader('X-Render-Duration-Ms', String(renderMs));
        res.setHeader('X-Download-Filename', filename);
        res.setHeader('X-Download-Url', `/api/download/${downloadToken}/${encodeURIComponent(filename)}`);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(videoBuffer);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Video rendering failed.';
        res.status(500).json({ error: message });
      } finally {
        if (tempDir) {
          await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }
      }
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = process.env.DISABLE_HMR || 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ChromaType Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
