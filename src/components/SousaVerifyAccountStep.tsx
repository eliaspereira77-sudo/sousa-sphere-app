import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Edit3, Mail, MessageCircle, RefreshCw, Smartphone } from 'lucide-react';
import { startPhoneSmsSignIn } from '../lib/firebase';
import type { ConfirmationResult } from 'firebase/auth';

export interface PendingVerificationSession {
  accountId: string;
  fullName: string;
  email: string;
  maskedEmail: string;
  phoneE164: string;
  whatsappE164: string;
  maskedWhatsapp: string;
  cooldownSeconds?: number;
  cooldownRemaining?: number;
  channels: {
    email?: { activationToken?: string; activationUrl?: string };
    whatsapp?: { deepLinkUrl?: string; sovereignPreviewOtp?: string };
    sms?: { sovereignPreviewOtp?: string };
  };
}

interface SousaVerifyAccountStepProps {
  session: PendingVerificationSession;
  onSessionUpdate: (next: PendingVerificationSession) => void;
  onVerified: (data: {
    accountId: string;
    fullName: string;
    email: string;
    city: string;
    profileMode: 'hybrid' | 'human' | 'ai';
    verifiedChannel: string;
    data_aceite_utc: string;
  }) => void;
}

function formatBrMask(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export const SousaVerifyAccountStep: React.FC<SousaVerifyAccountStepProps> = ({
  session,
  onSessionUpdate,
  onVerified,
}) => {
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(session.cooldownRemaining ?? session.cooldownSeconds ?? 60);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editEmail, setEditEmail] = useState(session.email);
  const [editPhone, setEditPhone] = useState(formatBrMask(session.phoneE164.replace(/^\+55/, '')));
  const [firebaseSmsConfirm, setFirebaseSmsConfirm] = useState<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCooldown(session.cooldownRemaining ?? session.cooldownSeconds ?? 60);
  }, [session.cooldownRemaining, session.cooldownSeconds]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => (c > 1 ? c - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown > 0]);

  const previewOtp =
    session.channels?.whatsapp?.sovereignPreviewOtp || session.channels?.sms?.sovereignPreviewOtp || '';

  const confirmServer = async (payload: { code?: string; token?: string; channel?: string }) => {
    setBusy(true);
    setFeedback(null);
    try {
      if (firebaseSmsConfirm && payload.code?.length === 6) {
        await firebaseSmsConfirm.confirm(payload.code).catch(() => undefined);
      }
      const res = await fetch('/api/auth/verify/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: session.accountId, ...payload }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Código ou token inválido.' });
        return;
      }
      setFeedback({ ok: true, text: 'Conta confirmada! Sincronizando dispositivos...' });
      onVerified({
        accountId: data.accountId,
        fullName: data.fullName,
        email: data.email,
        city: data.city || 'Itinga do Pará - PA',
        profileMode: data.profileMode || 'hybrid',
        verifiedChannel: data.verifiedChannel || 'whatsapp',
        data_aceite_utc: data.data_aceite_utc || new Date().toISOString(),
      });
    } catch {
      setFeedback({ ok: false, text: 'Erro de conexão ao validar confirmação.' });
    } finally {
      setBusy(false);
    }
  };

  const dispatchChannel = async (channel: 'whatsapp' | 'email' | 'sms') => {
    setBusy(true);
    setFeedback(null);
    try {
      if (channel === 'sms' && recaptchaRef.current) {
        const fbRes = await startPhoneSmsSignIn(session.phoneE164, recaptchaRef.current).catch(() => null);
        if (fbRes) setFirebaseSmsConfirm(fbRes.confirmation);
      }
      const res = await fetch('/api/auth/verify/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: session.accountId, channel }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.retryAfterSeconds) setCooldown(data.retryAfterSeconds);
        setFeedback({ ok: false, text: data.error || 'Aguarde o cronômetro para reenviar.' });
        return;
      }
      onSessionUpdate(data);
      setFeedback({ ok: true, text: data.message || 'Confirmação disparada!' });
    } catch {
      setFeedback({ ok: false, text: 'Falha ao disparar confirmação.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveContact = async () => {
    setBusy(true);
    setFeedback(null);
    const digits = editPhone.replace(/\D/g, '');
    try {
      const res = await fetch('/api/auth/verify/update-contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: session.accountId,
          email: editEmail.trim(),
          phone: digits.length >= 10 ? `+55${digits}` : session.phoneE164,
          sameWhatsapp: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Não foi possível atualizar o contato.' });
        return;
      }
      onSessionUpdate(data);
      setEditOpen(false);
      setFeedback({ ok: true, text: data.message || 'Contato atualizado e reenviado!' });
    } catch {
      setFeedback({ ok: false, text: 'Erro de rede ao atualizar e-mail ou número.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border-b-2 border-[#FFD700] bg-[#0A1642] p-4 text-white">
        <h3 className="text-sm font-extrabold text-white">Verificação Multi-Canal · Regra 0800</h3>
        <p className="mt-1 text-xs text-slate-200">
          Conta pré-criada para <strong>{session.fullName}</strong>. Confirme por WhatsApp (prioritário), E-mail (SHA-256) ou SMS.
        </p>
      </div>

      {/* 1. WhatsApp Prioritário */}
      <div className="rounded-xl border-2 border-[#FFD700] bg-[#FFFDF2] p-3.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A1642]">
            <MessageCircle className="h-4 w-4 text-emerald-700" />
            1. WhatsApp (Canal Prioritário)
          </span>
          <span className="rounded-md bg-[#FFD700] px-2 py-0.5 text-[10px] font-extrabold text-[#0A1642]">
            Recomendado · 0800
          </span>
        </div>
        <p className="mb-2 text-xs text-slate-700">
          Link de 1 clique ou código OTP de 6 dígitos para <strong>{session.maskedWhatsapp}</strong>.
        </p>
        {previewOtp && (
          <div className="mb-2 rounded-lg border border-dashed border-[#0A1642]/35 bg-white px-2.5 py-1.5 font-mono text-xs font-extrabold text-[#0A1642]">
            Código Regra 0800 (teste imediato): {previewOtp}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            aria-label="Código OTP de 6 dígitos"
            className="h-11 w-32 rounded-lg border-2 border-[#0A1642]/30 bg-white text-center font-mono text-base font-extrabold tracking-widest text-[#0A1642]"
          />
          <button
            type="button"
            disabled={busy || otpCode.length !== 6}
            onClick={() => void confirmServer({ code: otpCode })}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[#0A1642] px-4 text-xs font-extrabold text-white hover:bg-[#14296E] disabled:opacity-45"
          >
            <CheckCircle2 className="h-4 w-4 text-[#FFD700]" />
            Confirmar Código
          </button>
          {session.channels?.whatsapp?.deepLinkUrl && (
            <a
              href={session.channels.whatsapp.deepLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center rounded-lg border border-[#0A1642] bg-white px-3 text-xs font-extrabold text-[#0A1642] hover:bg-[#EDF2FA]"
            >
              Abrir WhatsApp
            </a>
          )}
        </div>
      </div>

      {/* 2. E-mail SHA-256 */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A1642]">
            <Mail className="h-4 w-4 text-[#0A1642]" />
            2. E-mail de Confirmação (Token SHA-256)
          </span>
          <span className="rounded-md bg-[#0A1642] px-2 py-0.5 text-[10px] font-extrabold text-[#FFD700]">Link Único</span>
        </div>
        <p className="mb-2 text-xs text-slate-600">
          Link único enviado para <strong>{session.maskedEmail}</strong> (expira em 15 min).
        </p>
        <button
          type="button"
          disabled={busy || !session.channels?.email?.activationToken}
          onClick={() => void confirmServer({ token: session.channels?.email?.activationToken, channel: 'email' })}
          className="h-11 rounded-lg bg-[#0A1642] px-4 text-xs font-extrabold text-white hover:bg-[#14296E] disabled:opacity-45"
        >
          Ativar via Link de E-mail
        </button>
      </div>

      {/* 3. SMS Contingência */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A1642]">
            <Smartphone className="h-4 w-4 text-[#0A1642]" />
            3. SMS (Contingência · Cota Gratuita)
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-[#0A1642]">Firebase / Supabase 0800</span>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void dispatchChannel('sms')}
          className="mt-1 h-11 rounded-lg border border-[#0A1642] bg-white px-3.5 text-xs font-extrabold text-[#0A1642] hover:bg-[#EDF2FA] disabled:opacity-45"
        >
          Não tem WhatsApp? Enviar código por SMS
        </button>
        <div ref={recaptchaRef} />
      </div>

      {feedback && (
        <div className={`rounded-lg border px-3 py-2 text-xs font-bold ${feedback.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>
          {feedback.text}
        </div>
      )}

      {/* Ações: Reenviar 60s + Alterar contato */}
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={busy || cooldown > 0}
          onClick={() => void dispatchChannel('whatsapp')}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-[#0A1642] bg-white px-3.5 text-xs font-extrabold text-[#0A1642] hover:bg-[#EDF2FA] disabled:opacity-45"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {cooldown > 0 ? `Reenviar confirmação (${cooldown}s)` : 'Reenviar confirmação'}
        </button>
        <button
          type="button"
          onClick={() => setEditOpen((v) => !v)}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-extrabold text-[#0A1642] hover:bg-slate-50"
        >
          <Edit3 className="h-3.5 w-3.5" />
          Alterar e-mail ou número
        </button>
      </div>

      {editOpen && (
        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="Novo e-mail" className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A1642]" />
            <input type="tel" inputMode="tel" value={editPhone} onChange={(e) => setEditPhone(formatBrMask(e.target.value))} placeholder="(91) 99999-9999" className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A1642]" />
          </div>
          <div className="mt-2 flex justify-end">
            <button type="button" disabled={busy} onClick={() => void handleSaveContact()} className="h-10 rounded-lg bg-[#0A1642] px-4 text-xs font-extrabold text-white hover:bg-[#14296E]">
              Salvar e Reenviar Confirmação
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
