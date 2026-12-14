import { AudioPresetId } from '../types/studio';

function encodeWavPcm16(buffer: AudioBuffer): Uint8Array {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;

  const wav = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(wav);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(wav);
}

function schedulePresetIntoContext(
  ctx: BaseAudioContext,
  presetId: Exclude<AudioPresetId, 'none' | 'custom'>,
  durationSec: number,
) {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.65, 0);
  master.connect(ctx.destination);

  if (presetId === 'whoosh-pop') {
    // Soft air whoosh (filtered white noise) + crisp pop transient
    const noiseLen = Math.floor(ctx.sampleRate * 0.55);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, 0);
    filter.frequency.exponentialRampToValueAtTime(2200, 0.25);
    filter.frequency.exponentialRampToValueAtTime(480, 0.5);
    filter.Q.value = 1.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, 0);
    noiseGain.gain.linearRampToValueAtTime(0.45, 0.14);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, 0.52);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(master);
    noise.start(0);

    // Pop transient at 0.14s
    const popOsc = ctx.createOscillator();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(520, 0.14);
    popOsc.frequency.exponentialRampToValueAtTime(140, 0.26);

    const popGain = ctx.createGain();
    popGain.gain.setValueAtTime(0.001, 0.14);
    popGain.gain.linearRampToValueAtTime(0.7, 0.155);
    popGain.gain.exponentialRampToValueAtTime(0.001, 0.29);

    popOsc.connect(popGain);
    popGain.connect(master);
    popOsc.start(0.14);
    popOsc.stop(0.32);
  } else if (presetId === 'type-click') {
    const typingEnd = Math.min(durationSec * 0.58, 2.4);
    const step = 0.085;
    for (let t = 0.04; t < typingEnd; t += step) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const pitch = 900 + ((Math.round(t * 100) % 5) - 2) * 95;
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.03);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);

      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.045);
    }
  } else if (presetId === 'neon-rise') {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, 0);
    osc.frequency.exponentialRampToValueAtTime(440, 0.65);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, 0);
    filter.frequency.exponentialRampToValueAtTime(3200, 0.65);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, 0);
    g.gain.linearRampToValueAtTime(0.35, 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, 1.35);

    osc.connect(filter);
    filter.connect(g);
    g.connect(master);
    osc.start(0);
    osc.stop(1.4);

    // Sub hit
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, 0.58);
    sub.frequency.exponentialRampToValueAtTime(42, 1.15);

    const subG = ctx.createGain();
    subG.gain.setValueAtTime(0.001, 0.58);
    subG.gain.linearRampToValueAtTime(0.55, 0.62);
    subG.gain.exponentialRampToValueAtTime(0.001, 1.3);

    sub.connect(subG);
    subG.connect(master);
    sub.start(0.58);
    sub.stop(1.35);
  } else if (presetId === 'lofi-chord') {
    // Warm Lo-Fi major7 chord progression across duration
    const chords = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
    ];
    const half = durationSec / 2;
    chords.forEach((notes, idx) => {
      const start = idx * half;
      const end = start + half;
      notes.forEach((freq) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(0.11, start + 0.18);
        g.gain.setValueAtTime(0.1, Math.max(start + 0.2, end - 0.25));
        g.gain.exponentialRampToValueAtTime(0.001, end);

        osc.connect(g);
        g.connect(master);
        osc.start(start);
        osc.stop(end + 0.02);
      });
    });
  }
}

export async function synthesizePresetWavBytes(
  presetId: Exclude<AudioPresetId, 'none' | 'custom'>,
  durationSec: number,
): Promise<Uint8Array> {
  const sampleRate = 44100;
  const totalSamples = Math.max(sampleRate, Math.round(durationSec * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
  schedulePresetIntoContext(offline, presetId, durationSec);
  const rendered = await offline.startRendering();
  return encodeWavPcm16(rendered);
}

export async function previewAudioPreset(
  presetId: AudioPresetId,
  durationSec: number,
  customAudioFile: File | null,
): Promise<() => void> {
  if (presetId === 'none') return () => {};

  if (presetId === 'custom' && customAudioFile) {
    const url = URL.createObjectURL(customAudioFile);
    const audio = new Audio(url);
    audio.volume = 0.75;
    audio.play().catch(() => {});
    const timer = window.setTimeout(() => {
      audio.pause();
      URL.revokeObjectURL(url);
    }, durationSec * 1000);
    return () => {
      window.clearTimeout(timer);
      audio.pause();
      URL.revokeObjectURL(url);
    };
  }

  if (presetId === 'custom') return () => {};

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  schedulePresetIntoContext(ctx, presetId, durationSec);

  const timer = window.setTimeout(() => {
    ctx.close().catch(() => {});
  }, (durationSec + 0.2) * 1000);

  return () => {
    window.clearTimeout(timer);
    ctx.close().catch(() => {});
  };
}
