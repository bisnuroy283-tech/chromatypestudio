import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AdminMotionTemplateRecord, AspectRatio } from '../types/studio';
import { auth, db } from './client';
import { handleFirestoreError, OperationType } from './templateService';

export function subscribeAdminMotionTemplates(
  onData: (items: AdminMotionTemplateRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'admin_motion_templates';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(30));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: AdminMotionTemplateRecord[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          title: String(d.title ?? 'Motion Template'),
          category: (d.category as AdminMotionTemplateRecord['category']) ?? 'reels',
          aspectRatio: (d.aspectRatio as AspectRatio) ?? '9:16',
          htmlCode: String(d.htmlCode ?? ''),
          cssCode: String(d.cssCode ?? ''),
          jsCode: String(d.jsCode ?? ''),
          isPublic: Boolean(d.isPublic),
          authorId: String(d.authorId ?? ''),
          source: 'cloud',
        };
      });
      onData(items);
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

export async function saveAdminMotionTemplateToCloud(payload: {
  id?: string;
  title: string;
  category: AdminMotionTemplateRecord['category'];
  aspectRatio: AspectRatio;
  htmlCode: string;
  cssCode: string;
  jsCode: string;
  isPublic: boolean;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in required to save to Firestore.');
  }

  const hasValidExistingId = Boolean(payload.id && /^[a-zA-Z0-9_-]{1,128}$/.test(payload.id));
  const templateId = hasValidExistingId
    ? (payload.id as string)
    : `motion_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const path = `admin_motion_templates/${templateId}`;
  const docRef = doc(db, 'admin_motion_templates', templateId);

  const cleanFields = {
    title: payload.title.trim().slice(0, 80) || 'Untitled Motion',
    category: payload.category,
    aspectRatio: payload.aspectRatio,
    htmlCode: payload.htmlCode.slice(0, 16000) || '<div></div>',
    cssCode: payload.cssCode.slice(0, 16000),
    jsCode: payload.jsCode.slice(0, 16000),
    isPublic: Boolean(payload.isPublic),
  };

  let isUpdate = false;
  if (hasValidExistingId) {
    try {
      const snap = await getDoc(docRef);
      isUpdate = snap.exists();
    } catch {
      isUpdate = false;
    }
  }

  try {
    if (isUpdate) {
      await updateDoc(docRef, {
        ...cleanFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...cleanFields,
        authorId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return templateId;
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAdminMotionTemplateFromCloud(templateId: string): Promise<void> {
  const path = `admin_motion_templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'admin_motion_templates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
