import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import { approveSousaAdsBoost, getSousaAdsIntent, listActiveBoostsForListing, subscribeSousaAdsStream, toPublicBoostView, type PixBoostIntent } from './sousaAdsPix.ts';

export interface MercadoPagoWebhookPayload {
  id?: string | number;
  action?: string;
  type?: string;
  topic?: string;
  status?: string;
  external_reference?: string;
  transaction_amount?: number;
  data?: { id?: string | number; intentId?: string; status?: string; external_reference?: string; transaction_amount?: number };
  metadata?: { intent_id?: string; listing_id?: string };
}

export interface FirestoreBoostSyncResult { synced: boolean; mode: 'client_sdk' | 'admin_sdk'; }
export type FirestoreBoostSyncAdapter = (intent: PixBoostIntent) => Promise<FirestoreBoostSyncResult>;

let firestoreSyncAdapter: FirestoreBoostSyncAdapter = async () => ({ synced: false, mode: 'client_sdk' });
export function registerFirestoreBoostSyncAdapter(adapter: FirestoreBoostSyncAdapter): void { firestoreSyncAdapter = adapter; }

const MAX_REPLAY_WINDOW_SEC = 300;

function parseMercadoPagoSignatureHeader(headerValue: string): { ts: string; v1: string } | null {
  const parts = String(headerValue || '')
    .split(',')
    .map((p) => p.trim());
  let ts = '';
  let v1 = '';
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim().toLowerCase();
    const v = part.slice(eq + 1).trim();
    if (k === 'ts') ts = v;
    if (k === 'v1') v1 = v;
  }
  if (!ts || !v1 || !/^[0-9]{9,14}$/.test(ts) || !/^[a-f0-9]{64}$/i.test(v1)) {
    return null;
  }
  return { ts, v1 };
}

function timingSafeHexEquals(presentedHex: string, expectedHex: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(presentedHex) || !/^[a-f0-9]{64}$/i.test(expectedHex)) return false;
  const a = Buffer.from(presentedHex.toLowerCase(), 'hex');
  const b = Buffer.from(expectedHex.toLowerCase(), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyMercadoPagoWebhookRequest(params: {
  xSignature: string;
  xRequestId: string;
  dataId: string;
  rawBody: string;
}): { valid: boolean; reason?: string } {
  const secret = (process.env.MERCADO_PAGO_WEBHOOK_SECRET || '').trim();
  if (!secret) return { valid: false, reason: 'missing_secret' };
  const sig = String(params.xSignature || '').trim();
  if (!sig) return { valid: false, reason: 'missing_signature' };

  const mpParts = parseMercadoPagoSignatureHeader(sig);
  if (mpParts) {
    const rawTs = Number(mpParts.ts);
    const tsSec = rawTs > 1e12 ? Math.floor(rawTs / 1000) : rawTs;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > MAX_REPLAY_WINDOW_SEC) {
      return { valid: false, reason: 'expired_timestamp' };
    }

    const segments: string[] = [];
    if (params.dataId) segments.push(`id:${params.dataId.toLowerCase()};`);
    if (params.xRequestId) segments.push(`request-id:${params.xRequestId};`);
    segments.push(`ts:${mpParts.ts};`);
    const manifest = segments.join('');
    const expected = crypto.createHmac('sha256', secret).update(manifest, 'utf8').digest('hex');
    return timingSafeHexEquals(mpParts.v1, expected)
      ? { valid: true }
      : { valid: false, reason: 'invalid_manifest_hmac' };
  }

  // Fallback raw-body sha256 HMAC for controlled internal/gateway test harnesses
  const cleanRawSig = sig.replace(/^sha256=/i, '').trim();
  const expectedRaw = crypto.createHmac('sha256', secret).update(params.rawBody, 'utf8').digest('hex');
  return timingSafeHexEquals(cleanRawSig, expectedRaw)
    ? { valid: true }
    : { valid: false, reason: 'invalid_raw_hmac' };
}

interface VerifiedMercadoPagoPayment {
  paymentId: string;
  status: string;
  externalReference: string;
  intentId: string;
  transactionAmount?: number;
  verifiedViaApi: boolean;
}

async function resolveAuthoritativePayment(
  paymentId: string,
  body: MercadoPagoWebhookPayload
): Promise<VerifiedMercadoPagoPayment | null> {
  const accessToken = (process.env.MERCADO_PAGO_ACCESS_TOKEN || '').trim();
  const cleanNumericId = /^[0-9]{1,32}$/.test(paymentId) ? paymentId : '';

  if (accessToken && cleanNumericId) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const url = `https://api.mercadopago.com/v1/payments/${encodeURIComponent(cleanNumericId)}`;
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      });
      if (!response.ok) return null;
      const data = (await response.json()) as {
        id?: string | number;
        status?: string;
        external_reference?: string;
        transaction_amount?: number;
        metadata?: { intent_id?: string };
      };
      return {
        paymentId: String(data.id ?? cleanNumericId),
        status: String(data.status || '').toLowerCase(),
        externalReference: String(data.external_reference || ''),
        intentId: String(data.metadata?.intent_id || data.external_reference || ''),
        transactionAmount: typeof data.transaction_amount === 'number' ? data.transaction_amount : undefined,
        verifiedViaApi: true,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // When MERCADO_PAGO_ACCESS_TOKEN is not yet provisioned (standby/signed webhook test),
  // accept only cryptographically signed webhook payload fields.
  const status = String(body.data?.status || body.status || '').toLowerCase();
  const externalRef = String(body.data?.external_reference || body.external_reference || '').trim();
  const intentId = String(body.data?.intentId || body.metadata?.intent_id || externalRef || '').trim();
  const amount =
    typeof body.data?.transaction_amount === 'number'
      ? body.data.transaction_amount
      : typeof body.transaction_amount === 'number'
        ? body.transaction_amount
        : undefined;

  return {
    paymentId: paymentId || String(body.id || ''),
    status,
    externalReference: externalRef,
    intentId,
    transactionAmount: amount,
    verifiedViaApi: false,
  };
}

export function registerSousaAdsWebhookRoutes(app: express.Express): void {
  app.get('/api/sousa-ads/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    const unsubscribe = subscribeSousaAdsStream(res);
    res.write(`event: ads-ready\ndata: ${JSON.stringify({ ok: true, gateway: 'Mercado Pago' })}\n\n`);
    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        unsubscribe();
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  app.get('/api/sousa-ads/status/:intentId', (req, res) => {
    const intentId = String(req.params.intentId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const intent = getSousaAdsIntent(intentId);
    if (!intent) {
      res.status(404).json({ ok: false, error: 'Impulsionamento não encontrado.' });
      return;
    }
    res.json({ ok: true, boost: toPublicBoostView(intent) });
  });

  app.get('/api/sousa-ads/boosts/:listingId', (req, res) => {
    const listingId = String(req.params.listingId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    res.json({ ok: true, boosts: listActiveBoostsForListing(listingId) });
  });

  const CONFIG_FILE = path.resolve(process.cwd(), '.sousa_checkpoints', 'sousa_ads_config.json');
  const readLiquidityCfg = () => {
    const def = { ads_pago_ativo: false, meta_usuarios_ativos: 1000, usuarios_ativos_reais: 1, updatedAt: new Date().toISOString() };
    try {
      if (!fs.existsSync(CONFIG_FILE)) return def;
      const p = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      return {
        ads_pago_ativo: Boolean(p.ads_pago_ativo),
        meta_usuarios_ativos: Math.max(10, Math.min(1000000, Number(p.meta_usuarios_ativos) || 1000)),
        usuarios_ativos_reais: Math.max(1, Number(p.usuarios_ativos_reais) || 1),
        updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : def.updatedAt,
      };
    } catch { return def; }
  };
  const writeLiquidityCfg = (next: ReturnType<typeof readLiquidityCfg>) => {
    try {
      fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
      const tmp = `${CONFIG_FILE}.tmp.${process.pid}`;
      fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
      fs.renameSync(tmp, CONFIG_FILE);
    } catch { /* fallback in-memory */ }
  };
  let liquidityCache = readLiquidityCfg();

  app.get('/api/sousa-ads/config', (_req, res) => {
    const unlocked = liquidityCache.ads_pago_ativo || liquidityCache.usuarios_ativos_reais >= liquidityCache.meta_usuarios_ativos;
    res.json({ ok: true, config: { ...liquidityCache, unlocked } });
  });

  app.post('/api/sousa-ads/config', (req, res) => {
    const adminToken = (process.env.SOUSA_ADMIN_TOKEN || '').trim();
    if (adminToken) {
      const authHdr = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      const a = Buffer.from(authHdr, 'utf8'), b = Buffer.from(adminToken, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ ok: false, error: 'Token administrativo inválido.' });
        return;
      }
    }
    const origin = String(req.headers.origin || '').trim();
    const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
    let originAllowed = origin === 'null';
    if (origin && !originAllowed) {
      try { originAllowed = Boolean(reqHost) && new URL(origin).host.toLowerCase() === reqHost; } catch { originAllowed = false; }
    }
    if (req.headers['x-sousa-client'] !== 'sousa-sphere-web' || !originAllowed) {
      res.status(403).json({ ok: false, error: 'Alteração restrita ao painel do Fundador #001.' });
      return;
    }
    const b = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    liquidityCache = {
      ads_pago_ativo: typeof b.ads_pago_ativo === 'boolean' ? b.ads_pago_ativo : liquidityCache.ads_pago_ativo,
      meta_usuarios_ativos: typeof b.meta_usuarios_ativos === 'number' && Number.isFinite(b.meta_usuarios_ativos)
        ? Math.max(10, Math.min(1000000, Math.round(b.meta_usuarios_ativos))) : liquidityCache.meta_usuarios_ativos,
      usuarios_ativos_reais: typeof b.usuarios_ativos_reais === 'number' && Number.isFinite(b.usuarios_ativos_reais)
        ? Math.max(1, Math.round(b.usuarios_ativos_reais)) : liquidityCache.usuarios_ativos_reais,
      updatedAt: new Date().toISOString(),
    };
    writeLiquidityCfg(liquidityCache);
    const unlocked = liquidityCache.ads_pago_ativo || liquidityCache.usuarios_ativos_reais >= liquidityCache.meta_usuarios_ativos;
    res.json({ ok: true, config: { ...liquidityCache, unlocked } });
  });

  app.post('/api/sousa-ads/webhook/mercadopago', async (req, res) => {
    if (!(process.env.MERCADO_PAGO_WEBHOOK_SECRET || '').trim()) {
      res.status(503).json({
        ok: false,
        error: 'Webhook Mercado Pago em standby (defina MERCADO_PAGO_WEBHOOK_SECRET no servidor).',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as MercadoPagoWebhookPayload;
    const queryDataId = String((req.query as Record<string, unknown>)['data.id'] || req.query.id || '').trim();
    const bodyDataId = String(body.data?.id ?? '').trim();
    const dataId = queryDataId || bodyDataId;
    const rawBody =
      typeof (req as express.Request & { rawBody?: string }).rawBody === 'string'
        ? (req as express.Request & { rawBody?: string }).rawBody!
        : JSON.stringify(body);

    const check = verifyMercadoPagoWebhookRequest({
      xSignature: String(req.headers['x-signature'] || ''),
      xRequestId: String(req.headers['x-request-id'] || ''),
      dataId,
      rawBody,
    });

    if (!check.valid) {
      res.status(401).json({ ok: false, error: 'Assinatura do webhook Mercado Pago inválida.' });
      return;
    }

    const eventType = String(body.type || body.topic || body.action || 'payment').toLowerCase();
    if (!eventType.includes('payment')) {
      res.status(200).json({ ok: true, ignored: true, reason: 'non_payment_event' });
      return;
    }

    const payment = await resolveAuthoritativePayment(dataId, body);
    if (!payment) {
      res.status(502).json({ ok: false, error: 'Não foi possível validar o pagamento junto ao Mercado Pago.' });
      return;
    }

    if (payment.status !== 'approved') {
      res.status(200).json({
        ok: true,
        updated: false,
        paymentStatus: payment.status || 'pending',
      });
      return;
    }

    const approved = approveSousaAdsBoost({
      intentId: payment.intentId,
      externalRef: payment.externalReference,
      paymentId: payment.paymentId,
      paidAmountBrl: payment.transactionAmount,
    });

    if (!approved.ok) {
      res.status(approved.status).json({ ok: false, error: approved.error });
      return;
    }

    const syncResult = await firestoreSyncAdapter(approved.intent).catch(() => ({
      synced: false,
      mode: 'client_sdk' as const,
    }));

    res.status(200).json({
      ok: true,
      updated: true,
      idempotent: approved.idempotent,
      verifiedViaApi: payment.verifiedViaApi,
      firestoreSyncMode: syncResult.mode,
      boost: toPublicBoostView(approved.intent),
    });
  });
}
