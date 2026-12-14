import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { AspectRatio, MaterialAssetRecord } from '../types/studio';
import { auth, db } from './client';
import { handleFirestoreError, OperationType } from './templateService';

export async function compressImageFileToDataUrl(
  file: File,
  maxDim = 960,
  quality = 0.82,
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read uploaded image file.'));
      el.src = objectUrl;
    });

    const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const width = Math.max(1, Math.round(img.naturalWidth * ratio));
    const height = Math.max(1, Math.round(img.naturalHeight * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported.');

    ctx.drawImage(img, 0, 0, width, height);
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length > 320000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.62);
    }
    if (dataUrl.length > 345000) {
      throw new Error('Image is still too large after compression. Please pick a smaller image.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function subscribeMaterials(
  onData: (items: MaterialAssetRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'materials';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(40));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: MaterialAssetRecord[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        const created = d.createdAt as Timestamp | undefined;
        return {
          id: snap.id,
          title: String(d.title ?? 'Material'),
          kind: d.kind === 'material' ? 'material' : 'photo',
          aspectRatio: (d.aspectRatio as AspectRatio) ?? '9:16',
          imageDataUrl: String(d.imageDataUrl ?? ''),
          isPublic: Boolean(d.isPublic),
          authorId: String(d.authorId ?? ''),
          createdAtMs: created && typeof created.toMillis === 'function' ? created.toMillis() : Date.now(),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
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

export async function saveMaterialAssetToCloud(payload: {
  title: string;
  kind: 'photo' | 'material';
  aspectRatio: AspectRatio;
  imageDataUrl: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Admin Google sign-in required.');
  }

  const materialId = `mat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `materials/${materialId}`;
  const docRef = doc(db, 'materials', materialId);

  try {
    await setDoc(docRef, {
      title: payload.title.trim().slice(0, 80) || 'Backdrop Material',
      kind: payload.kind,
      aspectRatio: payload.aspectRatio,
      imageDataUrl: payload.imageDataUrl.slice(0, 350000),
      isPublic: true,
      authorId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return materialId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMaterialAssetFromCloud(materialId: string): Promise<void> {
  const path = `materials/${materialId}`;
  try {
    await deleteDoc(doc(db, 'materials', materialId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
