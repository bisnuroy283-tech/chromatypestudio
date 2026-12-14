import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { BUILTIN_CLOUD_TEMPLATES } from '../data/presets';
import { CloudTemplateRecord, TextProjectConfig } from '../types/studio';
import { auth, db } from './client';

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationTypeValue = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationTypeValue;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationTypeValue,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'item';
}

function sanitizeHex(hex: string, fallback: string): string {
  return /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex : fallback;
}

export function subscribePublicTemplates(
  onData: (templates: CloudTemplateRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'templates';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(30));

  return onSnapshot(
    q,
    (snapshot) => {
      const docs: CloudTemplateRecord[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          title: String(d.title ?? 'Template'),
          category: (d.category as CloudTemplateRecord['category']) ?? 'reels',
          text: String(d.text ?? ''),
          fontId: String(d.fontId ?? 'hind-siliguri'),
          animationId: (d.animationId as CloudTemplateRecord['animationId']) ?? 'kinetic-pop',
          aspectRatio: (d.aspectRatio as CloudTemplateRecord['aspectRatio']) ?? '9:16',
          textColor: String(d.textColor ?? '#FFFFFF'),
          strokeColor: String(d.strokeColor ?? '#000000'),
          strokeWidth: Number(d.strokeWidth ?? 6),
          fontSize: Number(d.fontSize ?? 72),
          durationSec: Number(d.durationSec ?? 3),
          bgBoxEnabled: Boolean(d.bgBoxEnabled),
          audioPresetId: String(d.audioPresetId ?? 'none'),
          isPublic: Boolean(d.isPublic),
          authorId: String(d.authorId ?? ''),
          authorName: String(d.authorName ?? 'Creator'),
          source: 'cloud',
        };
      });
      onData(docs);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function publishTemplateToCloud(
  title: string,
  category: CloudTemplateRecord['category'],
  config: TextProjectConfig,
): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Please sign in with a verified Google account to publish templates.');
  }

  const templateId = `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `templates/${templateId}`;

  const cleanTitle = title.trim().slice(0, 80) || 'Custom Overlay';
  const cleanText = config.text.trim().slice(0, 280) || 'Text Overlay';
  const safeAudio = sanitizeId(
    config.audioPresetId === 'custom' ? 'none' : config.audioPresetId,
  );

  try {
    await setDoc(doc(db, 'templates', templateId), {
      title: cleanTitle,
      category,
      text: cleanText,
      fontId: sanitizeId(config.fontId),
      animationId: config.animationId,
      aspectRatio: config.aspectRatio,
      textColor: sanitizeHex(config.textColor, '#FFFFFF'),
      strokeColor: sanitizeHex(config.strokeColor, '#000000'),
      strokeWidth: Math.max(0, Math.min(24, Number(config.strokeWidth) || 0)),
      fontSize: Math.max(24, Math.min(160, Number(config.fontSize) || 72)),
      durationSec: Math.max(1.5, Math.min(10, Number(config.durationSec) || 3)),
      bgBoxEnabled: Boolean(config.bgBoxEnabled),
      audioPresetId: safeAudio,
      isPublic: true,
      authorId: user.uid,
      authorName: (user.displayName || user.email || 'Creator').slice(0, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return templateId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedStarterTemplatesToCloud(): Promise<number> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with Google first to sync starter templates to Firestore.');
  }

  const batch = writeBatch(db);
  for (const tpl of BUILTIN_CLOUD_TEMPLATES) {
    const ref = doc(db, 'templates', `starter_${sanitizeId(tpl.id)}`);
    batch.set(ref, {
      title: tpl.title.slice(0, 80),
      category: tpl.category,
      text: tpl.text.slice(0, 280),
      fontId: sanitizeId(tpl.fontId),
      animationId: tpl.animationId,
      aspectRatio: tpl.aspectRatio,
      textColor: sanitizeHex(tpl.textColor, '#FFFFFF'),
      strokeColor: sanitizeHex(tpl.strokeColor, '#000000'),
      strokeWidth: Math.max(0, Math.min(24, tpl.strokeWidth)),
      fontSize: Math.max(24, Math.min(160, tpl.fontSize)),
      durationSec: Math.max(1.5, Math.min(10, tpl.durationSec)),
      bgBoxEnabled: tpl.bgBoxEnabled,
      audioPresetId: sanitizeId(tpl.audioPresetId),
      isPublic: true,
      authorId: user.uid,
      authorName: (user.displayName || 'ChromaType Official').slice(0, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return BUILTIN_CLOUD_TEMPLATES.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'templates');
  }
}
