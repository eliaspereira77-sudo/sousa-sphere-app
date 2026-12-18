import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface AdsBoostRecord {
  ownerId: string;
  intentId: string;
  listingId: string;
  title: string;
  planDays: 1 | 3 | 7 | 30;
  totalCents: number;
  status: 'awaiting_pix' | 'receipt_submitted' | 'approved' | 'expired';
  patrocinadoLabel: 'Patrocinado';
  gateway: 'Mercado Pago';
  paymentId: string;
  boostStartedAt: string;
  boostExpiresAt: string;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const VALID_LISTING_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const ALLOWED_DAYS = new Set([1, 3, 7, 30]);

function clamp(v: unknown, max: number): string {
  return String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export async function syncApprovedBoostToFirestore(
  user: User,
  payload: {
    intentId: string;
    listingId: string;
    title: string;
    planDays: number;
    status: string;
    paymentId?: string;
    boostStartedAt?: string;
    boostExpiresAt?: string;
  }
): Promise<AdsBoostRecord | null> {
  if (!db || !user.emailVerified) return null;

  const intentId = clamp(payload.intentId, 64);
  const listingId = clamp(payload.listingId, 64);
  if (!VALID_ID_RE.test(intentId) || !VALID_LISTING_RE.test(listingId)) return null;

  const planDays = ALLOWED_DAYS.has(Number(payload.planDays))
    ? (Number(payload.planDays) as 1 | 3 | 7 | 30)
    : 1;
  const totalCents = planDays * 600;
  const status: AdsBoostRecord['status'] =
    payload.status === 'approved' ||
    payload.status === 'receipt_submitted' ||
    payload.status === 'expired'
      ? payload.status
      : 'awaiting_pix';

  const record: AdsBoostRecord = {
    ownerId: user.uid,
    intentId,
    listingId,
    title: clamp(payload.title || 'Anúncio SOUSA Sphere', 120) || 'Anúncio SOUSA Sphere',
    planDays,
    totalCents,
    status,
    patrocinadoLabel: 'Patrocinado',
    gateway: 'Mercado Pago',
    paymentId: clamp(payload.paymentId || '', 64).replace(/[^a-zA-Z0-9_-]/g, ''),
    boostStartedAt: clamp(payload.boostStartedAt || '', 40),
    boostExpiresAt: clamp(payload.boostExpiresAt || '', 40),
  };

  const docPath = `adsBoosts/${intentId}`;
  const docRef = doc(db, 'adsBoosts', intentId);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...record,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const prev = snap.data();
      if (prev.status === 'expired') return record;
      await updateDoc(docRef, {
        status: record.status,
        paymentId: record.paymentId,
        boostStartedAt: record.boostStartedAt,
        boostExpiresAt: record.boostExpiresAt,
        updatedAt: serverTimestamp(),
      });
    }
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export function subscribeUserAdsBoosts(
  userId: string,
  onData: (boosts: AdsBoostRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!db) {
    onData([]);
    return () => {};
  }
  const path = 'adsBoosts';
  const q = query(collection(db, path), where('ownerId', '==', userId), limit(40));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AdsBoostRecord[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        const days = ALLOWED_DAYS.has(Number(d.planDays)) ? (Number(d.planDays) as 1 | 3 | 7 | 30) : 1;
        return {
          ownerId: String(d.ownerId ?? userId),
          intentId: String(d.intentId ?? snap.id),
          listingId: String(d.listingId ?? ''),
          title: String(d.title ?? ''),
          planDays: days,
          totalCents: days * 600,
          status:
            d.status === 'approved' || d.status === 'receipt_submitted' || d.status === 'expired'
              ? d.status
              : 'awaiting_pix',
          patrocinadoLabel: 'Patrocinado',
          gateway: 'Mercado Pago',
          paymentId: String(d.paymentId ?? ''),
          boostStartedAt: String(d.boostStartedAt ?? ''),
          boostExpiresAt: String(d.boostExpiresAt ?? ''),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}
