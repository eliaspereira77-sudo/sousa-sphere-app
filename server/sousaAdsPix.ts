import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import type express from 'express';

const require = createRequire(import.meta.url);
const hospitalityMod = require('../shared/sousa_hospitality_ssot.js');
const hospitality =
  typeof hospitalityMod?.validateMarketplaceSafety === 'function'
    ? hospitalityMod
    : (globalThis as { SousaHospitalitySSOT?: { validateMarketplaceSafety: (t: string) => { allowed: boolean; reason: string } } }).SousaHospitalitySSOT;

export const SOUSA_ADS_DAILY_RATE_CENTS = 600; // R$ 6,00 / dia
export const ALLOWED_PLAN_DAYS = [1, 3, 7, 30] as const;
export type AllowedPlanDays = (typeof ALLOWED_PLAN_DAYS)[number];
export type SousaAdsStatus = 'standby_day_zero' | 'awaiting_pix' | 'receipt_submitted' | 'approved' | 'rejected' | 'expired';

export interface PixBoostIntent {
  intentId: string; planDays: AllowedPlanDays; dailyRateCents: number; totalCents: number; totalFormatted: string;
  gateway: 'Mercado Pago'; standbyMode: boolean; patrocinadoLabel: 'Patrocinado'; complianceNote: string;
  pixCopyPaste: string | null; receiverLabel: string; txid: string; listingId: string; title: string;
  advertiserName: string; status: SousaAdsStatus; sponsored: boolean; webhookReady: boolean; createdAt: string;
  receiptRef?: string; paymentId?: string; approvedAt?: string; boostStartedAt?: string; boostExpiresAt?: string;
  firestoreSyncMode?: 'client_sdk' | 'admin_sdk' | 'pending';
}

const CHECKPOINT_DIR = path.resolve(process.cwd(), '.sousa_checkpoints');
const BOOSTS_STORE_FILE = path.resolve(CHECKPOINT_DIR, 'sousa_ads_boosts.json');
const boostIntents = new Map<string, PixBoostIntent>();
const processedPaymentIds = new Map<string, string>(); // paymentId -> intentId (idempotency)
const adsSseClients = new Set<express.Response>();

function formatBrlFromCents(cents: number): string {
  return `R$ ${Math.floor(cents / 100).toLocaleString('pt-BR')},${String(cents % 100).padStart(2, '0')}`;
}

function loadBoostStore(): void {
  try {
    if (!BOOSTS_STORE_FILE.startsWith(CHECKPOINT_DIR + path.sep) || !fs.existsSync(BOOSTS_STORE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(BOOSTS_STORE_FILE, 'utf8')) as { intents?: PixBoostIntent[]; payments?: Record<string, string> };
    if (Array.isArray(raw.intents)) {
      for (const item of raw.intents.slice(-400)) if (item && typeof item.intentId === 'string') boostIntents.set(item.intentId, { ...item, pixCopyPaste: null });
    }
    if (raw.payments && typeof raw.payments === 'object') {
      for (const [pid, iid] of Object.entries(raw.payments)) if (typeof iid === 'string') processedPaymentIds.set(pid, iid);
    }
  } catch { /* start clean */ }
}

function persistBoostStore(): void {
  try {
    if (!BOOSTS_STORE_FILE.startsWith(CHECKPOINT_DIR + path.sep)) return;
    fs.mkdirSync(CHECKPOINT_DIR, { recursive: true });
    // Never write pixCopyPaste or sensitive secrets to disk
    const intents = Array.from(boostIntents.values()).slice(-400).map((item) => ({ ...item, pixCopyPaste: null }));
    const payments = Object.fromEntries(Array.from(processedPaymentIds.entries()).slice(-400));
    const tmp = `${BOOSTS_STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ updatedAt: new Date().toISOString(), intents, payments }, null, 2), 'utf8');
    fs.renameSync(tmp, BOOSTS_STORE_FILE);
  } catch { /* non-fatal */ }
}

loadBoostStore();

export function toPublicBoostView(intent: PixBoostIntent): Omit<PixBoostIntent, 'pixCopyPaste'> & { activeNow: boolean } {
  const nowMs = Date.now();
  const expMs = intent.boostExpiresAt ? Date.parse(intent.boostExpiresAt) : 0;
  const activeNow = intent.status === 'approved' && Number.isFinite(expMs) && expMs > nowMs;
  const { pixCopyPaste: _omit, ...rest } = intent;
  return { ...rest, activeNow };
}

export function subscribeSousaAdsStream(res: express.Response): () => void {
  adsSseClients.add(res);
  return () => {
    adsSseClients.delete(res);
  };
}

export function broadcastSousaAdsEvent(eventName: string, payload: Record<string, unknown>): void {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of adsSseClients) {
    try {
      client.write(frame);
    } catch {
      adsSseClients.delete(client);
    }
  }
}

function tlv(id: string, value: string): string {
  const clean = String(value || '');
  return `${id}${String(clean.length).padStart(2, '0')}${clean}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function buildPixBrCode(params: {
  pixKey: string;
  receiverName: string;
  receiverCity: string;
  amountCents: number;
  txid: string;
}): string {
  const gui = tlv('00', 'br.gov.bcb.pix');
  const keyField = tlv('01', params.pixKey.slice(0, 77));
  const merchantAccount = tlv('26', `${gui}${keyField}`);
  const amountStr = (params.amountCents / 100).toFixed(2);
  const cleanName = params.receiverName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .trim()
    .slice(0, 25) || 'SOUSA SPHERE ADS';
  const cleanCity = params.receiverCity
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .trim()
    .slice(0, 15) || 'ITINGA DO PARA';
  const tx = params.txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || 'SOUSAADS';
  const body =
    tlv('00', '01') +
    merchantAccount +
    tlv('52', '0000') +
    tlv('53', '986') +
    tlv('54', amountStr) +
    tlv('58', 'BR') +
    tlv('59', cleanName) +
    tlv('60', cleanCity) +
    tlv('62', tlv('05', tx)) +
    '6304';
  return `${body}${crc16Ccitt(body)}`;
}

export function createSousaAdsPixIntent(input: {
  planDays: unknown;
  listingId?: unknown;
  title?: unknown;
  advertiserName?: unknown;
}): { ok: true; intent: PixBoostIntent } | { ok: false; status: number; error: string } {
  const daysNum = Number(input.planDays);
  if (!ALLOWED_PLAN_DAYS.includes(daysNum as AllowedPlanDays)) {
    return { ok: false, status: 400, error: 'Selecione um plano válido: 1, 3, 7 ou 30 dias (a partir de R$ 6,00/dia).' };
  }
  const title = String(input.title || 'Anúncio na SOUSA Sphere').replace(/\s+/g, ' ').trim().slice(0, 110);
  const advertiserName = String(input.advertiserName || 'Anunciante').replace(/\s+/g, ' ').trim().slice(0, 80);
  const listingId = String(input.listingId || 'feed-post').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'feed-post';

  const safety = hospitality?.validateMarketplaceSafety(`${title} ${advertiserName}`);
  if (safety && !safety.allowed) {
    return { ok: false, status: 403, error: safety.reason };
  }

  const planDays = daysNum as AllowedPlanDays;
  const totalCents = planDays * SOUSA_ADS_DAILY_RATE_CENTS;
  const intentId = `ads_${crypto.randomBytes(6).toString('hex')}`;
  const txid = `SOUSA${planDays}D${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const envPixKey = (process.env.MERCADO_PAGO_PIX_KEY || '').trim();
  const receiverName = (process.env.MERCADO_PAGO_RECEIVER_NAME || 'SOUSA SPHERE ADS').trim();
  const receiverCity = (process.env.MERCADO_PAGO_RECEIVER_CITY || 'ITINGA DO PARA').trim();
  const webhookReady = Boolean((process.env.MERCADO_PAGO_WEBHOOK_SECRET || '').trim());

  const pixCopyPaste = envPixKey
    ? buildPixBrCode({ pixKey: envPixKey, receiverName, receiverCity, amountCents: totalCents, txid })
    : null;

  const intent: PixBoostIntent = {
    intentId,
    planDays,
    dailyRateCents: SOUSA_ADS_DAILY_RATE_CENTS,
    totalCents,
    totalFormatted: formatBrlFromCents(totalCents),
    gateway: 'Mercado Pago',
    standbyMode: !envPixKey,
    patrocinadoLabel: 'Patrocinado',
    complianceNote: 'Selo obrigatório "Patrocinado" exibido em conformidade com o CDC e o CONAR.',
    pixCopyPaste,
    receiverLabel: 'Mercado Pago · Recebedor Oficial SOUSA Ads',
    txid,
    listingId,
    title,
    advertiserName,
    status: envPixKey ? 'awaiting_pix' : 'standby_day_zero',
    sponsored: false,
    webhookReady,
    createdAt: new Date().toISOString(),
    firestoreSyncMode: 'pending',
  };

  if (boostIntents.size > 400) {
    const oldestKey = boostIntents.keys().next().value;
    if (oldestKey) boostIntents.delete(oldestKey);
  }
  boostIntents.set(intentId, intent);
  persistBoostStore();
  return { ok: true, intent };
}

export function submitSousaAdsReceipt(input: {
  intentId: unknown;
  payerName: unknown;
  txRef: unknown;
}): { ok: true; intent: PixBoostIntent } | { ok: false; status: number; error: string } {
  const intentId = String(input.intentId || '').trim();
  const payerName = String(input.payerName || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const txRef = String(input.txRef || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!intentId || !boostIntents.has(intentId)) {
    return { ok: false, status: 404, error: 'Pedido de impulsionamento não encontrado.' };
  }
  if (payerName.length < 2 || txRef.length < 4) {
    return { ok: false, status: 400, error: 'Informe seu nome e o código/identificador do comprovante Pix.' };
  }
  const intent = boostIntents.get(intentId)!;
  if (intent.status !== 'approved') {
    intent.status = 'receipt_submitted';
  }
  intent.receiptRef = `${payerName} · Ref ${txRef}`;
  persistBoostStore();
  return { ok: true, intent };
}

export function getSousaAdsIntent(intentId: string): PixBoostIntent | null {
  return boostIntents.get(intentId.trim()) || null;
}

export function findSousaAdsIntentByRef(ref: string): PixBoostIntent | null {
  const clean = ref.trim();
  if (!clean) return null;
  if (boostIntents.has(clean)) return boostIntents.get(clean)!;
  for (const item of boostIntents.values()) {
    if (item.txid === clean || item.listingId === clean) return item;
  }
  return null;
}

export function listActiveBoostsForListing(listingId: string): Array<ReturnType<typeof toPublicBoostView>> {
  const clean = listingId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const out: Array<ReturnType<typeof toPublicBoostView>> = [];
  for (const item of boostIntents.values()) {
    if (item.listingId === clean) out.push(toPublicBoostView(item));
  }
  return out;
}

export function approveSousaAdsBoost(params: {
  intentId?: string;
  externalRef?: string;
  paymentId: string;
  paidAmountBrl?: number;
}): { ok: true; intent: PixBoostIntent; idempotent: boolean } | { ok: false; status: number; error: string } {
  const cleanPaymentId = String(params.paymentId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!cleanPaymentId) {
    return { ok: false, status: 400, error: 'Identificador do pagamento Mercado Pago ausente.' };
  }

  const prevIntentId = processedPaymentIds.get(cleanPaymentId);
  if (prevIntentId && boostIntents.has(prevIntentId)) {
    return { ok: true, intent: boostIntents.get(prevIntentId)!, idempotent: true };
  }

  const intent =
    (params.intentId ? getSousaAdsIntent(params.intentId) : null) ||
    (params.externalRef ? findSousaAdsIntentByRef(params.externalRef) : null);

  if (!intent) {
    return { ok: false, status: 404, error: 'Pedido SOUSA Ads correspondente ao pagamento não encontrado.' };
  }

  if (intent.status === 'approved' && intent.boostExpiresAt) {
    processedPaymentIds.set(cleanPaymentId, intent.intentId);
    persistBoostStore();
    return { ok: true, intent, idempotent: true };
  }

  if (typeof params.paidAmountBrl === 'number' && Number.isFinite(params.paidAmountBrl)) {
    const expectedBrl = intent.totalCents / 100;
    if (params.paidAmountBrl + 0.01 < expectedBrl) {
      return { ok: false, status: 422, error: 'Valor pago inferior ao plano SOUSA Ads contratado.' };
    }
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + intent.planDays * 24 * 60 * 60 * 1000);

  intent.status = 'approved';
  intent.sponsored = true;
  intent.paymentId = cleanPaymentId;
  intent.approvedAt = now.toISOString();
  intent.boostStartedAt = now.toISOString();
  intent.boostExpiresAt = expiresAt.toISOString();
  intent.firestoreSyncMode = 'client_sdk';

  processedPaymentIds.set(cleanPaymentId, intent.intentId);
  persistBoostStore();

  broadcastSousaAdsEvent('boost-approved', {
    boost: toPublicBoostView(intent),
  });

  return { ok: true, intent, idempotent: false };
}
