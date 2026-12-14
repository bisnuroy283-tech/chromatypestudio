import { CSSProperties } from 'react';
import { BackgroundModelId } from '../types/studio';

export interface IconicBackgroundModel {
  id: BackgroundModelId;
  nameBn: string;
  nameEn: string;
  badge: string;
  isAlpha?: boolean;
  getPreviewStyle: (solidColor: string) => CSSProperties;
  drawOnCanvas: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    solidColor: string,
  ) => void;
}

export const ALL_BACKGROUND_SWATCHES: Array<{ hex: string; labelBn: string; labelEn: string }> = [
  { hex: '#000000', labelBn: 'ব্ল্যাক', labelEn: 'Black' },
  { hex: '#00FF00', labelBn: 'গ্রিন স্ক্রিন', labelEn: 'Green' },
  { hex: '#0000FF', labelBn: 'ব্লু স্ক্রিন', labelEn: 'Blue' },
  { hex: '#FFFFFF', labelBn: 'হোয়াইট', labelEn: 'White' },
  { hex: '#0D1015', labelBn: 'স্লেট', labelEn: 'Slate' },
  { hex: '#DC2626', labelBn: 'ক্রিমসন', labelEn: 'Crimson' },
  { hex: '#7C3AED', labelBn: 'ভায়োলেট', labelEn: 'Violet' },
  { hex: '#06B6D4', labelBn: 'সায়ান', labelEn: 'Cyan' },
  { hex: '#F59E0B', labelBn: 'গোল্ড', labelEn: 'Gold' },
  { hex: '#EC4899', labelBn: 'পিংক', labelEn: 'Pink' },
];

export const ICONIC_BACKGROUND_MODELS: IconicBackgroundModel[] = [
  {
    id: 'alpha',
    nameBn: 'স্বচ্ছ (রিমুভ)',
    nameEn: 'Transparent',
    badge: 'Alpha',
    isAlpha: true,
    getPreviewStyle: () => ({}),
    drawOnCanvas: (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
    },
  },
  {
    id: 'solid-color',
    nameBn: 'সব কালার',
    nameEn: 'All Colors',
    badge: 'MP4',
    getPreviewStyle: (solidColor) => ({
      backgroundColor: solidColor || '#000000',
    }),
    drawOnCanvas: (ctx, w, h, solidColor) => {
      ctx.fillStyle = /^#[0-9a-fA-F]{6}$/.test(solidColor) ? solidColor : '#000000';
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'midnight-neon',
    nameBn: 'নিয়ন গ্লো',
    nameEn: 'Neon Glow',
    badge: 'Pro',
    getPreviewStyle: () => ({
      background:
        'radial-gradient(circle at 20% 20%, rgba(124, 58, 237, 0.72), transparent 55%), radial-gradient(circle at 80% 80%, rgba(255, 87, 51, 0.55), transparent 55%), #090B12',
    }),
    drawOnCanvas: (ctx, w, h) => {
      ctx.fillStyle = '#090B12';
      ctx.fillRect(0, 0, w, h);

      const g1 = ctx.createRadialGradient(w * 0.2, h * 0.2, 0, w * 0.2, h * 0.2, Math.max(w, h) * 0.65);
      g1.addColorStop(0, 'rgba(124, 58, 237, 0.72)');
      g1.addColorStop(1, 'rgba(124, 58, 237, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      const g2 = ctx.createRadialGradient(w * 0.82, h * 0.82, 0, w * 0.82, h * 0.82, Math.max(w, h) * 0.65);
      g2.addColorStop(0, 'rgba(255, 87, 51, 0.55)');
      g2.addColorStop(1, 'rgba(255, 87, 51, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'sunset-ember',
    nameBn: 'সানসেট',
    nameEn: 'Sunset',
    badge: 'Pro',
    getPreviewStyle: () => ({
      background: 'linear-gradient(135deg, #1E0B1A 0%, #831843 52%, #FF5733 100%)',
    }),
    drawOnCanvas: (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#1E0B1A');
      grad.addColorStop(0.52, '#831843');
      grad.addColorStop(1, '#FF5733');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'cyber-aurora',
    nameBn: 'অরোরা',
    nameEn: 'Aurora',
    badge: 'Pro',
    getPreviewStyle: () => ({
      background:
        'radial-gradient(circle at 75% 22%, rgba(6, 182, 212, 0.52), transparent 52%), radial-gradient(circle at 25% 78%, rgba(16, 185, 129, 0.42), transparent 52%), #040B16',
    }),
    drawOnCanvas: (ctx, w, h) => {
      ctx.fillStyle = '#040B16';
      ctx.fillRect(0, 0, w, h);

      const g1 = ctx.createRadialGradient(w * 0.75, h * 0.22, 0, w * 0.75, h * 0.22, Math.max(w, h) * 0.6);
      g1.addColorStop(0, 'rgba(6, 182, 212, 0.52)');
      g1.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      const g2 = ctx.createRadialGradient(w * 0.25, h * 0.78, 0, w * 0.25, h * 0.78, Math.max(w, h) * 0.6);
      g2.addColorStop(0, 'rgba(16, 185, 129, 0.42)');
      g2.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    id: 'velvet-grid',
    nameBn: 'স্টুডিও গ্রিড',
    nameEn: 'Studio Grid',
    badge: 'Pro',
    getPreviewStyle: () => ({
      backgroundColor: '#0C0F16',
      backgroundImage:
        'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
      backgroundSize: '24px 24px',
    }),
    drawOnCanvas: (ctx, w, h) => {
      ctx.fillStyle = '#0C0F16';
      ctx.fillRect(0, 0, w, h);
      const step = Math.max(36, Math.round(Math.min(w, h) / 14));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y <= h; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
    },
  },
  {
    id: 'clean-daylight',
    nameBn: 'হোয়াইট স্টুডিও',
    nameEn: 'Clean Light',
    badge: 'MP4',
    getPreviewStyle: () => ({
      background: 'linear-gradient(180deg, #FFFFFF 0%, #E2E8F0 100%)',
    }),
    drawOnCanvas: (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(1, '#E2E8F0');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
  },
];

export function getBackgroundModelById(id: BackgroundModelId): IconicBackgroundModel {
  return ICONIC_BACKGROUND_MODELS.find((m) => m.id === id) ?? ICONIC_BACKGROUND_MODELS[1];
}
