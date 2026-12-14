export type StudioLang = 'bn' | 'en';

export type AspectRatio = '9:16' | '16:9' | '1:1';

export type BackgroundMode = 'green' | 'blue' | 'transparent' | 'capcut-test' | 'custom';

export type ExportQuality = '480p' | '720p' | '1080p';

export type ExportFormatOption =
  | 'webm-alpha'
  | 'mov-alpha'
  | 'mp4-green'
  | 'mp4-blue'
  | 'mp4-custom';

export type BackgroundModelId =
  | 'alpha'
  | 'solid-color'
  | 'midnight-neon'
  | 'sunset-ember'
  | 'cyber-aurora'
  | 'velvet-grid'
  | 'clean-daylight';

export type AudioPresetId =
  | 'none'
  | 'whoosh-pop'
  | 'type-click'
  | 'neon-rise'
  | 'lofi-chord'
  | 'custom';

export type AnimationTemplateId =
  | 'typewriter'
  | 'kinetic-pop'
  | 'slide-up'
  | 'neon-pulse'
  | 'wave-bounce'
  | 'glitch-cut'
  | 'zoom-blur'
  | 'karaoke-highlight';

export type TextAlign = 'left' | 'center' | 'right';

export interface FontOption {
  id: string;
  name: string;
  family: string;
  weight: string;
  category: 'bengali' | 'english';
  sample: string;
}

export interface AnimationTemplate {
  id: AnimationTemplateId;
  nameBn: string;
  nameEn: string;
  descBn: string;
  descEn: string;
  tagBn: string;
  tagEn: string;
}

export interface AudioPresetOption {
  id: Exclude<AudioPresetId, 'custom'>;
  nameBn: string;
  nameEn: string;
  descBn: string;
  descEn: string;
}

export interface TextProjectConfig {
  text: string;
  fontId: string;
  fontSize: number;
  textColor: string;
  strokeColor: string;
  strokeWidth: number;
  shadowEnabled: boolean;
  shadowColor: string;
  bgBoxEnabled: boolean;
  bgBoxColor: string;
  align: TextAlign;
  lineHeight: number;
  animationId: AnimationTemplateId;
  durationSec: number;
  fps: number;
  aspectRatio: AspectRatio;
  backgroundMode: BackgroundMode;
  customBgColor?: string;
  positionY: number;
  exportQuality: ExportQuality;
  audioPresetId: AudioPresetId;
}

export interface CloudTemplateRecord {
  id: string;
  title: string;
  category: 'reels' | 'vlog' | 'lyrics' | 'promo' | 'quotes';
  text: string;
  fontId: string;
  animationId: AnimationTemplateId;
  aspectRatio: AspectRatio;
  textColor: string;
  strokeColor: string;
  strokeWidth: number;
  fontSize: number;
  durationSec: number;
  bgBoxEnabled: boolean;
  audioPresetId: string;
  isPublic: boolean;
  authorId: string;
  authorName: string;
  source?: 'cloud' | 'builtin';
}

export interface AdminMotionTemplateRecord {
  id: string;
  title: string;
  category: 'reels' | 'vlog' | 'lyrics' | 'promo' | 'quotes';
  aspectRatio: AspectRatio;
  htmlCode: string;
  cssCode: string;
  jsCode: string;
  isPublic: boolean;
  authorId: string;
  source: 'cloud' | 'local';
  updatedAt?: number;
}

export interface SavedExportRecord {
  id: string;
  title: string;
  createdAt: number;
  format: 'mp4' | 'webm' | 'mov';
  backgroundMode: BackgroundMode;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  sizeBytes: number;
  renderMs: number;
  hasAudio?: boolean;
  blob: Blob;
  configSnapshot: TextProjectConfig;
}

export interface CapCutSceneOption {
  id: string;
  labelBn: string;
  labelEn: string;
  aspectHint: AspectRatio;
  imageUrl: string;
}

export type UserPlanType = 'trial' | 'monthly_1' | 'monthly_2' | 'monthly_3' | 'expired';

export interface UserSubscriptionRecord {
  uid: string;
  email: string;
  displayName: string;
  planType: UserPlanType;
  planStatus: 'active' | 'expired';
  trialStartedAtMs: number;
  expiresAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MaterialAssetRecord {
  id: string;
  title: string;
  kind: 'photo' | 'material';
  aspectRatio: AspectRatio;
  imageDataUrl: string;
  isPublic: boolean;
  authorId: string;
  createdAtMs: number;
}

