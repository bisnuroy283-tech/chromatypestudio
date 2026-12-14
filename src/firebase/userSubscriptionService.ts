import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { UserPlanType, UserSubscriptionRecord } from '../types/studio';
import { db } from './client';
import { handleFirestoreError, OperationType } from './templateService';

export const ADMIN_EMAIL = 'bisnuroy283@gmail.com';
export const WHATSAPP_NUMBER_DISPLAY = '01332756124';
export const WHATSAPP_NUMBER_INTL = '8801332756124';

export interface SubscriptionPlanOption {
  id: 'monthly_1' | 'monthly_2' | 'monthly_3';
  months: number;
  days: number;
  priceBdt: number;
  labelBn: string;
  labelEn: string;
  badgeBn: string;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanOption[] = [
  {
    id: 'monthly_1',
    months: 1,
    days: 30,
    priceBdt: 20,
    labelBn: '১ মাস প্যাক',
    labelEn: '1 Month Plan',
    badgeBn: '২০ টাকা',
  },
  {
    id: 'monthly_2',
    months: 2,
    days: 60,
    priceBdt: 40,
    labelBn: '২ মাস প্যাক',
    labelEn: '2 Months Plan',
    badgeBn: '৪০ টাকা',
  },
  {
    id: 'monthly_3',
    months: 3,
    days: 90,
    priceBdt: 50,
    labelBn: '৩ মাস প্যাক',
    labelEn: '3 Months Plan',
    badgeBn: '৫০ টাকা (সাশ্রয়ী)',
  },
];

function tsToMs(val: unknown): number {
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  if (typeof val === 'number') return val;
  return Date.now();
}

function mapDocToProfile(id: string, d: Record<string, unknown>): UserSubscriptionRecord {
  const planTypeRaw = String(d.planType ?? 'trial');
  const planType: UserPlanType =
    planTypeRaw === 'monthly_1' ||
    planTypeRaw === 'monthly_2' ||
    planTypeRaw === 'monthly_3' ||
    planTypeRaw === 'expired'
      ? planTypeRaw
      : 'trial';

  return {
    uid: String(d.uid ?? id),
    email: String(d.email ?? ''),
    displayName: String(d.displayName ?? 'Creator'),
    planType,
    planStatus: d.planStatus === 'expired' ? 'expired' : 'active',
    trialStartedAtMs: tsToMs(d.trialStartedAt),
    expiresAtMs: tsToMs(d.expiresAt),
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

export async function ensureUserTrialProfile(user: User): Promise<UserSubscriptionRecord> {
  if (!user.emailVerified || !user.email) {
    throw new Error('Verified Google email is required.');
  }
  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);
  const cleanName = (user.displayName || user.email.split('@')[0] || 'Creator').trim().slice(0, 80);

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const mapped = mapDocToProfile(snap.id, snap.data() as Record<string, unknown>);
      if (mapped.displayName !== cleanName) {
        await updateDoc(docRef, {
          displayName: cleanName,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      return mapped;
    }

    const trialDaysMs = 7 * 24 * 60 * 60 * 1000;
    const expiresAtDate = new Date(Date.now() + trialDaysMs);

    await setDoc(docRef, {
      uid: user.uid,
      email: user.email.slice(0, 160),
      displayName: cleanName,
      planType: 'trial',
      planStatus: 'active',
      trialStartedAt: serverTimestamp(),
      expiresAt: Timestamp.fromDate(expiresAtDate),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const createdSnap = await getDoc(docRef);
    if (createdSnap.exists()) {
      return mapDocToProfile(createdSnap.id, createdSnap.data() as Record<string, unknown>);
    }

    return {
      uid: user.uid,
      email: user.email,
      displayName: cleanName,
      planType: 'trial',
      planStatus: 'active',
      trialStartedAtMs: Date.now(),
      expiresAtMs: expiresAtDate.getTime(),
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeMySubscription(
  uid: string,
  onData: (profile: UserSubscriptionRecord | null) => void,
  onError: (err: Error) => void,
): () => void {
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapDocToProfile(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeAllUsersForAdmin(
  onData: (users: UserSubscriptionRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'users';
  const q = query(collection(db, path), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((snap) =>
        mapDocToProfile(snap.id, snap.data() as Record<string, unknown>),
      );
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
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

export async function adminGrantUserPlan(
  targetUid: string,
  planType: UserPlanType,
): Promise<void> {
  const path = `users/${targetUid}`;
  const docRef = doc(db, 'users', targetUid);

  const days =
    planType === 'monthly_1'
      ? 30
      : planType === 'monthly_2'
        ? 60
        : planType === 'monthly_3'
          ? 90
          : planType === 'trial'
            ? 7
            : 0;

  const isExpired = planType === 'expired' || days === 0;
  const expiresAtDate = isExpired
    ? new Date(Date.now() - 60 * 1000)
    : new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  try {
    await updateDoc(docRef, {
      planType,
      planStatus: isExpired ? 'expired' : 'active',
      expiresAt: Timestamp.fromDate(expiresAtDate),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function isSubscriptionActive(
  profile: UserSubscriptionRecord | null,
  email?: string | null,
): boolean {
  if (email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  if (!profile) return false;
  return profile.planStatus === 'active' && profile.expiresAtMs > Date.now();
}

export function getRemainingDays(expiresAtMs: number): number {
  const diff = expiresAtMs - Date.now();
  if (diff <= 0) return 0;
  return Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000)));
}

export function buildWhatsAppPurchaseUrl(
  userEmail: string,
  plan?: SubscriptionPlanOption,
): string {
  const planText = plan
    ? `${plan.labelBn} (${plan.priceBdt} টাকা)`
    : 'মাসিক সাবস্ক্রিপশন (২০/৪০/৫০ টাকা)';
  const text = `হ্যালো! আমি ChromaType Studio-এর ${planText} নিতে চাই।\nআমার লগইন Gmail: ${userEmail}`;
  return `https://api.whatsapp.com/send?phone=${WHATSAPP_NUMBER_INTL}&text=${encodeURIComponent(text)}`;
}
