import crypto from 'crypto';
import type express from 'express';
import {
  findAccountByEmail, findAccountById, findAccountByTokenHash,
  generateActivationToken, generateSixDigitOtp, hashPasswordScrypt,
  isValidEmail, isValidFullName, maskEmail, maskPhone, normalizeEmail,
  normalizePhoneE164, OTP_TTL_MS, type PendingAccountRecord,
  RESEND_COOLDOWN_SECONDS, saveAccountRecord, sha256Hex, SOUSA_LEGAL_VERSION,
  timingSafeHashEquals, TOKEN_TTL_MS, validateBirthDateGuardian, validatePasswordStrength,
} from './authSignupStore.ts';

interface AuthSyncCallback {
  (verifiedProfile: {
    name: string; email: string; city: string; profileMode: string;
    verifiedAtUtc: string; verifiedChannel: string;
    termos_aceitos: boolean; versao_termos: string; data_aceite_utc: string;
  }): void;
}

function getBaseOrigin(req: express.Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'sousasphere.com').split(',')[0].trim();
  return `${proto === 'http' ? 'http' : 'https'}://${host}`;
}

function buildWhatsappClickUrl(whatsappE164: string, activationUrl: string, otpCode: string): string {
  const digits = whatsappE164.replace(/\D/g, '');
  const text = encodeURIComponent(
    `SOUSA Sphere — Confirmação de Conta (Regra 0800)\nCódigo OTP: ${otpCode}\nAtivação em 1 clique: ${activationUrl}`
  );
  return `https://wa.me/${digits}?text=${text}`;
}

function escapeHtmlText(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function issueFreshTokens(acc: PendingAccountRecord, now: number, otpChannel: 'whatsapp' | 'sms') {
  const emailTok = generateActivationToken();
  const waTok = generateActivationToken();
  const otp = generateSixDigitOtp();
  acc.emailTokenHash = emailTok.hash;
  acc.emailTokenExpiresAt = now + TOKEN_TTL_MS;
  acc.whatsappTokenHash = waTok.hash;
  acc.whatsappTokenExpiresAt = now + TOKEN_TTL_MS;
  acc.otpSalt = otp.salt;
  acc.otpHash = otp.hash;
  acc.otpChannel = otpChannel;
  acc.otpExpiresAt = now + OTP_TTL_MS;
  acc.otpAttempts = 0;
  acc.lastDispatchAt = now;
  return { emailTok, waTok, otp };
}

function buildPublicVerificationPayload(
  req: express.Request,
  acc: PendingAccountRecord,
  freshEmailToken?: string,
  freshWaToken?: string,
  freshOtp?: string
) {
  const origin = getBaseOrigin(req);
  const emailVerifyUrl = freshEmailToken ? `${origin}/api/auth/verify/link?token=${encodeURIComponent(freshEmailToken)}` : null;
  const waVerifyUrl = freshWaToken ? `${origin}/api/auth/verify/link?token=${encodeURIComponent(freshWaToken)}` : null;
  const whatsappDeepLink = waVerifyUrl && freshOtp ? buildWhatsappClickUrl(acc.whatsappE164, waVerifyUrl, freshOtp) : null;
  const cooldownRemaining = Math.max(0, RESEND_COOLDOWN_SECONDS - Math.floor((Date.now() - acc.lastDispatchAt) / 1000));

  return {
    accountId: acc.id,
    fullName: acc.fullName,
    status: acc.verified ? 'verified' : 'pending_verification',
    verified: acc.verified,
    verifiedAtUtc: acc.verifiedAtUtc,
    verifiedChannel: acc.verifiedChannel,
    email: acc.email,
    maskedEmail: maskEmail(acc.email),
    phoneE164: acc.phoneE164,
    maskedPhone: maskPhone(acc.phoneE164),
    whatsappE164: acc.whatsappE164,
    maskedWhatsapp: maskPhone(acc.whatsappE164),
    sameWhatsapp: acc.sameWhatsapp,
    recoveryEmailMasked: acc.recoveryEmail ? maskEmail(acc.recoveryEmail) : null,
    telegram: acc.telegram || null,
    city: acc.city,
    profileMode: acc.profileMode,
    termos_aceitos: acc.termosAceitos,
    versao_termos: acc.versaoTermos,
    data_aceite_utc: acc.dataAceiteUtc,
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    cooldownRemaining,
    channels: {
      email: {
        dispatched: true, tokenAlgorithm: 'SHA-256', expiresInMinutes: 15,
        activationUrl: emailVerifyUrl, activationToken: freshEmailToken || null,
      },
      whatsapp: {
        priority: true, dispatched: true, deepLinkUrl: whatsappDeepLink,
        activationUrl: waVerifyUrl, activationToken: freshWaToken || null,
        otpLength: 6, sovereignPreviewOtp: freshOtp || null,
      },
      sms: {
        contingency: true, provider: 'Firebase/Supabase Auth Free Tier (Regra 0800)',
        active: acc.otpChannel === 'sms',
        sovereignPreviewOtp: acc.otpChannel === 'sms' ? freshOtp || null : null,
      },
    },
  };
}

function syncVerified(acc: PendingAccountRecord, channel: 'email' | 'whatsapp' | 'sms', onVerifiedSync?: AuthSyncCallback) {
  acc.verified = true;
  acc.verifiedAtUtc = new Date().toISOString();
  acc.verifiedChannel = channel;
  saveAccountRecord(acc);
  onVerifiedSync?.({
    name: acc.fullName, email: acc.email, city: acc.city, profileMode: acc.profileMode,
    verifiedAtUtc: acc.verifiedAtUtc, verifiedChannel: channel,
    termos_aceitos: acc.termosAceitos, versao_termos: acc.versaoTermos, data_aceite_utc: acc.dataAceiteUtc,
  });
}

export function registerAuthSignupRoutes(app: express.Express, onVerifiedSync?: AuthSyncCallback): void {
  app.get('/api/auth/contract', (_req, res) => {
    res.json({
      ok: true,
      ssot: 'SOUSA Sphere Unified Auth Contract',
      platforms: ['web', 'android-jetpack-compose', 'ios-swiftui'],
      palette: { background: '#FFFFFF', primary: '#0A1642', accent: '#FFD700' },
      legalVersion: SOUSA_LEGAL_VERSION,
      resendCooldownSeconds: RESEND_COOLDOWN_SECONDS,
      fieldSequence: [
        { order: 1, key: 'fullName', label: 'Nome Completo', rule: 'min_2_words' },
        { order: 2, key: 'email', label: 'E-mail', rule: 'email_format_and_unique' },
        { order: 3, key: 'phone', label: 'Telefone', rule: 'ddi_ddd_e164_mask' },
        { order: 4, key: 'whatsapp', label: 'WhatsApp', rule: 'default_same_as_phone_switch' },
        { order: 5, key: 'password', label: 'Nova senha', rule: 'min_8_chars_letter_digit_eye_toggle_strength_meter' },
        { order: 6, key: 'birthDateIso', label: 'Data de Nascimento', rule: 'custom_calendar_day_month_year_arrows_eca_lgpd_13_120' },
        { order: 7, key: 'gender', label: 'Gênero', rule: 'optional_feminino_masculino_personalizado' },
        { order: 8, key: 'recoveryEmail', label: 'E-mail de Segurança', rule: 'optional_valid_email_distinct' },
        { order: 9, key: 'telegram', label: 'Telegram', rule: 'optional_handle_or_phone' },
      ],
      endpoints: {
        checkEmail: 'POST /api/auth/check-email',
        register: 'POST /api/auth/register',
        dispatch: 'POST /api/auth/verify/dispatch',
        confirm: 'POST /api/auth/verify/confirm',
        link: 'GET /api/auth/verify/link?token=...',
        updateContact: 'POST /api/auth/verify/update-contact',
      },
    });
  });

  app.post('/api/auth/check-email', (req, res) => {
    const email = normalizeEmail((req.body as Record<string, unknown>)?.email);
    if (!isValidEmail(email)) {
      res.status(400).json({ ok: false, available: false, reason: 'Formato de e-mail inválido.' });
      return;
    }
    const existing = findAccountByEmail(email);
    res.json({
      ok: true, normalizedEmail: email, available: !existing,
      reason: existing ? 'Este e-mail já está cadastrado na SOUSA Sphere.' : 'E-mail disponível para cadastro.',
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const fullName = String(body.fullName || '').replace(/[<>]/g, '').trim();
    const email = normalizeEmail(body.email);
    const phoneE164 = normalizePhoneE164(body.phone);
    const sameWhatsapp = body.sameWhatsapp !== false;
    const whatsappE164 = sameWhatsapp ? phoneE164 : normalizePhoneE164(body.whatsapp);
    const birthDateIso = String(body.birthDateIso || '').trim();
    const password = String(body.password || '');
    const recoveryEmail = normalizeEmail(body.recoveryEmail);
    const telegram = String(body.telegram || '').replace(/[<>]/g, '').trim().slice(0, 64);
    const city = String(body.city || 'Comunidade Global').replace(/[<>]/g, '').trim().slice(0, 90) || 'Comunidade Global';
    const rawMode = String(body.profileMode || 'human');
    const profileMode: 'hybrid' | 'human' | 'ai' = rawMode === 'hybrid' || rawMode === 'ai' ? rawMode : 'human';
    const rawGender = String(body.gender || '').toLowerCase();
    const gender: PendingAccountRecord['gender'] =
      rawGender === 'feminino' || rawGender === 'masculino' || rawGender === 'personalizado' ? rawGender : undefined;

    if (!isValidFullName(fullName)) { res.status(400).json({ ok: false, field: 'fullName', error: 'Informe Nome e Sobrenome (mínimo 2 palavras em qualquer idioma).' }); return; }
    if (!isValidEmail(email)) { res.status(400).json({ ok: false, field: 'email', error: 'Informe um endereço de e-mail válido.' }); return; }
    if (recoveryEmail && (!isValidEmail(recoveryEmail) || recoveryEmail === email)) { res.status(400).json({ ok: false, field: 'recoveryEmail', error: 'Informe um e-mail de segurança válido e diferente do principal.' }); return; }
    if (findAccountByEmail(email)) { res.status(409).json({ ok: false, field: 'email', error: 'Este e-mail já está cadastrado na SOUSA Sphere.' }); return; }
    if (!phoneE164) { res.status(400).json({ ok: false, field: 'phone', error: 'Informe um telefone válido com DDI e código local.' }); return; }
    if (!whatsappE164) { res.status(400).json({ ok: false, field: 'whatsapp', error: 'Informe um WhatsApp válido ou mantenha o mesmo do telefone.' }); return; }
    const birthCheck = validateBirthDateGuardian(birthDateIso);
    if (!birthCheck.valid) { res.status(400).json({ ok: false, field: 'birthDateIso', error: birthCheck.reason }); return; }
    const passCheck = validatePasswordStrength(password);
    if (!passCheck.valid) { res.status(400).json({ ok: false, field: 'password', error: passCheck.reason }); return; }
    if (body.termos_aceitos !== true) { res.status(400).json({ ok: false, field: 'terms', error: 'É obrigatório aceitar os Termos de Uso e Privacidade (LGPD / EUA).' }); return; }

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const { salt: passwordSalt, hash: passwordHash } = hashPasswordScrypt(password);
    const record: PendingAccountRecord = {
      id: `usr_${crypto.randomBytes(10).toString('hex')}`,
      fullName, email, phoneE164, whatsappE164, sameWhatsapp, birthDateIso,
      ageAtSignup: birthCheck.age, passwordSalt, passwordHash, city,
      recoveryEmail: recoveryEmail || undefined, telegram: telegram || undefined, gender, profileMode,
      termosAceitos: true, versaoTermos: SOUSA_LEGAL_VERSION,
      dataAceiteUtc: String(body.data_aceite_utc || nowIso),
      verified: false, verifiedAtUtc: null, verifiedChannel: null,
      emailTokenHash: '', emailTokenExpiresAt: 0, whatsappTokenHash: '', whatsappTokenExpiresAt: 0,
      otpSalt: '', otpHash: '', otpChannel: 'whatsapp', otpExpiresAt: 0, otpAttempts: 0,
      lastDispatchAt: now, createdAtUtc: nowIso,
    };
    const { emailTok, waTok, otp } = issueFreshTokens(record, now, 'whatsapp');
    saveAccountRecord(record);

    res.status(201).json({
      ok: true,
      message: 'Cadastro recebido! Conclua a confirmação por E-mail, WhatsApp (prioritário) ou SMS.',
      ...buildPublicVerificationPayload(req, record, emailTok.raw, waTok.raw, otp.code),
    });
  });

  app.post('/api/auth/verify/dispatch', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const acc = findAccountById(String(body.accountId || '').trim());
    const channel = String(body.channel || 'whatsapp').toLowerCase();
    if (!acc) { res.status(404).json({ ok: false, error: 'Conta pendente não encontrada.' }); return; }
    if (acc.verified) { res.json({ ok: true, alreadyVerified: true, ...buildPublicVerificationPayload(req, acc) }); return; }
    const now = Date.now();
    const elapsedSec = Math.floor((now - acc.lastDispatchAt) / 1000);
    const isSmsFirstSwitch = channel === 'sms' && acc.otpChannel !== 'sms';
    if (!isSmsFirstSwitch && elapsedSec < RESEND_COOLDOWN_SECONDS) {
      res.status(429).json({
        ok: false,
        retryAfterSeconds: RESEND_COOLDOWN_SECONDS - elapsedSec,
        error: `Aguarde ${RESEND_COOLDOWN_SECONDS - elapsedSec}s antes de reenviar a confirmação (anti-spam).`,
      });
      return;
    }
    const { emailTok, waTok, otp } = issueFreshTokens(acc, now, channel === 'sms' ? 'sms' : 'whatsapp');
    saveAccountRecord(acc);
    const label = channel === 'sms' ? `SMS (cota gratuita) para ${maskPhone(acc.phoneE164)}` : channel === 'email' ? `E-mail SHA-256 para ${maskEmail(acc.email)}` : `WhatsApp prioritário para ${maskPhone(acc.whatsappE164)}`;
    res.json({
      ok: true, dispatchedChannel: channel, message: `Confirmação reenviada via ${label}.`,
      ...buildPublicVerificationPayload(req, acc, emailTok.raw, waTok.raw, otp.code),
    });
  });

  app.post('/api/auth/verify/confirm', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const acc = findAccountById(String(body.accountId || '').trim());
    const rawCode = String(body.code || '').replace(/\D/g, '').trim();
    const rawToken = String(body.token || '').trim();
    const channelHint = String(body.channel || '').toLowerCase();
    if (!acc) { res.status(404).json({ ok: false, error: 'Conta não encontrada para confirmação.' }); return; }
    const now = Date.now();
    let matchedChannel: 'email' | 'whatsapp' | 'sms' | null = null;

    if (rawToken) {
      const h = sha256Hex(rawToken);
      if (timingSafeHashEquals(acc.emailTokenHash, h) && acc.emailTokenExpiresAt > now) matchedChannel = 'email';
      else if (timingSafeHashEquals(acc.whatsappTokenHash, h) && acc.whatsappTokenExpiresAt > now) matchedChannel = 'whatsapp';
      else { res.status(400).json({ ok: false, error: 'Link/token de ativação inválido ou expirado.' }); return; }
    } else if (rawCode.length === 6) {
      if (acc.otpAttempts >= 5) { res.status(429).json({ ok: false, error: 'Limite de tentativas atingido. Reenvie a confirmação.' }); return; }
      if (acc.otpExpiresAt <= now) { res.status(400).json({ ok: false, error: 'Código OTP expirado. Solicite um novo envio.' }); return; }
      if (!timingSafeHashEquals(acc.otpHash, sha256Hex(`${acc.otpSalt}:${rawCode}`))) {
        acc.otpAttempts += 1;
        saveAccountRecord(acc);
        res.status(400).json({ ok: false, error: 'Código de 6 dígitos incorreto.' });
        return;
      }
      matchedChannel = channelHint === 'sms' || acc.otpChannel === 'sms' ? 'sms' : 'whatsapp';
    } else {
      res.status(400).json({ ok: false, error: 'Informe o código OTP de 6 dígitos ou clique no link de ativação.' });
      return;
    }

    syncVerified(acc, matchedChannel, onVerifiedSync);
    res.json({
      ok: true,
      message: `Conta ativada via ${matchedChannel.toUpperCase()} e sincronizada entre Web, Android e iOS.`,
      ...buildPublicVerificationPayload(req, acc),
    });
  });

  app.get('/api/auth/verify/link', (req, res) => {
    const rawToken = String(req.query.token || '').trim();
    if (!rawToken || rawToken.length < 32) { res.status(400).send('Token de ativação inválido.'); return; }
    const found = findAccountByTokenHash(sha256Hex(rawToken));
    if (!found) { res.status(404).send('Link de confirmação não encontrado ou substituído.'); return; }
    const exp = found.channel === 'email' ? found.account.emailTokenExpiresAt : found.account.whatsappTokenExpiresAt;
    if (exp <= Date.now()) { res.status(410).send('Link expirado. Solicite um novo envio na SOUSA Sphere.'); return; }
    syncVerified(found.account, found.channel, onVerifiedSync);
    const safeName = escapeHtmlText(found.account.fullName);
    const safeCh = found.channel === 'whatsapp' ? 'WhatsApp' : 'E-mail (SHA-256)';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(
      `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SOUSA Sphere — Conta Confirmada</title></head><body style="margin:0;font-family:system-ui,sans-serif;background:#FFFFFF;color:#0A1642;display:grid;place-items:center;min-height:100vh;padding:24px;"><main style="max-width:460px;width:100%;border:2px solid #0A1642;border-top:6px solid #FFD700;border-radius:16px;padding:28px;background:#FFFFFF;text-align:center;"><h1 style="margin:0 0 8px;font-size:1.3rem;">Conta Confirmada na SOUSA Sphere</h1><p style="margin:0 0 18px;font-size:0.94rem;color:#334155;">Bem-vindo(a), <strong>${safeName}</strong>! Sua confirmação via <strong>${safeCh}</strong> foi validada e sincronizada para Web, Android e iOS.</p><a href="/" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#0A1642;color:#FFD700;font-weight:800;text-decoration:none;">Entrar na SOUSA Sphere</a></main></body></html>`
    );
  });

  app.post('/api/auth/verify/update-contact', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const acc = findAccountById(String(body.accountId || '').trim());
    if (!acc) { res.status(404).json({ ok: false, error: 'Conta não encontrada.' }); return; }
    const nextEmail = body.email ? normalizeEmail(body.email) : acc.email;
    const nextPhone = body.phone ? normalizePhoneE164(body.phone) : acc.phoneE164;
    const sameWhatsapp = body.sameWhatsapp !== undefined ? Boolean(body.sameWhatsapp) : acc.sameWhatsapp;
    const nextWa = sameWhatsapp ? nextPhone : body.whatsapp ? normalizePhoneE164(body.whatsapp) : acc.whatsappE164;
    if (!isValidEmail(nextEmail)) { res.status(400).json({ ok: false, error: 'Informe um e-mail válido.' }); return; }
    const conflict = findAccountByEmail(nextEmail);
    if (conflict && conflict.id !== acc.id) { res.status(409).json({ ok: false, error: 'Este e-mail já pertence a outra conta.' }); return; }
    if (!nextPhone || !nextWa) { res.status(400).json({ ok: false, error: 'Informe telefone e WhatsApp válidos com DDI/DDD.' }); return; }
    acc.email = nextEmail;
    acc.phoneE164 = nextPhone;
    acc.whatsappE164 = nextWa;
    acc.sameWhatsapp = sameWhatsapp;
    const { emailTok, waTok, otp } = issueFreshTokens(acc, Date.now(), acc.otpChannel);
    saveAccountRecord(acc);
    res.json({
      ok: true,
      message: 'Contato atualizado e nova confirmação enviada automaticamente.',
      ...buildPublicVerificationPayload(req, acc, emailTok.raw, waTok.raw, otp.code),
    });
  });
}
