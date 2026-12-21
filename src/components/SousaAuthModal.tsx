import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, Eye, EyeOff, FileText, Lock, Shield, X } from 'lucide-react';
import {
  signInWithEmailForm,
  signInWithProvider,
  type SocialAuthProviderKey,
} from '../lib/firebase';
import { safeSessionSet } from '../lib/safeStorage';
import {
  saveSignupProfileLocally,
  SOUSA_CURRENT_USER_KEY,
  SOUSA_PROFILES_KEY,
} from '../lib/signupLocalStore';
import { evaluateDob, SousaDobCalendar, type SousaDobValue } from './SousaDobCalendar';
import { SousaEmblem } from './SousaEmblem';
import {
  SousaVerifyAccountStep,
  type PendingVerificationSession,
} from './SousaVerifyAccountStep';

export const SOUSA_TERMS_VERSION = '1.0-US-BR-2026';

export interface AuthFormSuccessPayload {
  name: string;
  emailOrPhone: string;
  recoveryEmail?: string;
  city: string;
  profileMode: 'hybrid' | 'human' | 'ai';
  provider: string;
  termos_aceitos: boolean;
  versao_termos: string;
  data_aceite_utc: string;
  termos_versao: string;
  termos_aceito_em: string;
  birthDateIso?: string;
}

interface SousaAuthModalProps {
  open: boolean;
  onClose: () => void;
  authUser: User | null;
  initialTab?: 'signup' | 'login';
  onAuthComplete?: (payload: AuthFormSuccessPayload) => void;
  onContinueAsGuest?: () => void;
}

function formatBrPhone(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function formatPhoneByDdi(raw: string, ddi: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 15);
  return !ddi || ddi === '+55' ? formatBrPhone(digits) : digits;
}

const NON_NAME_RE = /[\d\s\-_.,!?;:'"()@#$%^&*+=~`|\\/<>[\]{}]/g;

const GLOBAL_DDI_OPTIONS: ReadonlyArray<[string, string]> = [
  ['+55', 'BR +55'], ['+1', 'US/CA +1'], ['+351', 'PT +351'], ['+34', 'ES +34'],
  ['+33', 'FR +33'], ['+49', 'DE +49'], ['+44', 'UK +44'], ['+39', 'IT +39'],
  ['+54', 'AR +54'], ['+52', 'MX +52'], ['+57', 'CO +57'], ['+56', 'CL +56'],
  ['+244', 'AO +244'], ['+258', 'MZ +258'], ['+81', 'JP +81'], ['+86', 'CN +86'],
  ['+91', 'IN +91'], ['+61', 'AU +61'],
];

function isFullNameValid(val: string): boolean {
  const trimmed = val.trim();
  const words = trimmed.split(/\s+/).filter((w) => w.replace(NON_NAME_RE, '').length >= 1);
  return words.length >= 2 && trimmed.replace(NON_NAME_RE, '').length >= 2;
}

function mapFirebaseAuthError(err: unknown, providerLabel: string): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (/operation-not-allowed|auth\/configuration-not-found/i.test(msg)) {
    return `O provedor ${providerLabel} precisa estar habilitado no Firebase Console. Você pode concluir pelo cadastro completo abaixo.`;
  }
  if (/popup-closed-by-user/i.test(msg)) {
    return `Janela de autenticação (${providerLabel}) fechada antes da conclusão.`;
  }
  return `Falha na autenticação (${providerLabel}): ${msg}`;
}

export const SousaAuthModal: React.FC<SousaAuthModalProps> = ({
  open,
  onClose,
  authUser,
  initialTab = 'signup',
  onAuthComplete,
  onContinueAsGuest,
}) => {
  const [tab, setTab] = useState<'signup' | 'login'>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [emailCheck, setEmailCheck] = useState<{
    checked: string;
    available: boolean;
    busy: boolean;
    reason: string;
  }>({ checked: '', available: true, busy: false, reason: '' });
  const [phoneDdi, setPhoneDdi] = useState('+55');
  const [phone, setPhone] = useState('');
  const [sameWhatsapp, setSameWhatsapp] = useState(true);
  const [waDdi, setWaDdi] = useState('+55');
  const [whatsapp, setWhatsapp] = useState('');
  const [dob, setDob] = useState<SousaDobValue>(() => evaluateDob(15, 5, 1995));
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [gender, setGender] = useState<'' | 'feminino' | 'masculino' | 'personalizado'>('');
  const [profileMode, setProfileMode] = useState<'hybrid' | 'human' | 'ai'>('hybrid');
  const [city, setCity] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [termsDocTab, setTermsDocTab] = useState<'termos' | 'privacidade' | 'seguranca'>('termos');
  const [verifySession, setVerifySession] = useState<PendingVerificationSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedRecoveryEmail = recoveryEmail.trim().toLowerCase();
  const isEmailFormatValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail);
  const isRecoveryEmailValid =
    !normalizedRecoveryEmail ||
    (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedRecoveryEmail) &&
      normalizedRecoveryEmail !== normalizedEmail);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || tab !== 'signup') return;
    if (!normalizedEmail) {
      setEmailCheck({ checked: '', available: false, busy: false, reason: '' });
      return;
    }
    if (!isEmailFormatValid) {
      setEmailCheck({
        checked: normalizedEmail,
        available: false,
        busy: false,
        reason: 'Formato de e-mail inválido.',
      });
      return;
    }
    setEmailCheck({
      checked: normalizedEmail,
      available: false,
      busy: true,
      reason: 'Verificando disponibilidade no banco...',
    });
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/auth/check-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: normalizedEmail }),
        });
        const data = await res.json().catch(() => null);
        if (res.status === 404 || !data || typeof data.available !== 'boolean') {
          setEmailCheck({
            checked: normalizedEmail,
            available: true,
            busy: false,
            reason: 'E-mail validado localmente.',
          });
          return;
        }
        setEmailCheck({
          checked: normalizedEmail,
          available: Boolean(data.available),
          busy: false,
          reason: data.reason || (data.available ? 'E-mail disponível.' : 'E-mail já cadastrado.'),
        });
      } catch {
        setEmailCheck({
          checked: normalizedEmail,
          available: true,
          busy: false,
          reason: 'E-mail validado localmente.',
        });
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [normalizedEmail, isEmailFormatValid, open, tab]);

  const phoneDigits = phone.replace(/\D/g, '');
  const waDigits = (sameWhatsapp ? phone : whatsapp).replace(/\D/g, '');
  const isPasswordValid =
    password.length >= 8 && /[^\d\s]/.test(password) && /\d/.test(password);
  const passwordStrength = useMemo(() => {
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[A-Za-z]/.test(password) && /\d/.test(password)) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/[^A-Za-z0-9\s]/.test(password) || password.length >= 12) score += 1;
    const labels = ['—', 'Fraca', 'Razoável', 'Boa', 'Forte'];
    const colors = ['bg-slate-200', 'bg-red-600', 'bg-amber-500', 'bg-blue-600', 'bg-emerald-600'];
    const textColors = ['text-slate-500', 'text-red-700', 'text-amber-700', 'text-blue-700', 'text-emerald-700'];
    return { score, label: labels[score], barColor: colors[score], textColor: textColors[score] };
  }, [password]);

  const isPasswordMatch = confirmPassword.length > 0 && confirmPassword === password;

  const canSubmitSignup = useMemo(() => {
    const emailOk =
      isEmailFormatValid && !emailCheck.busy && (emailCheck.checked !== normalizedEmail || emailCheck.available);
    const minPhone = phoneDdi === '+55' ? 10 : 7;
    const minWa = (sameWhatsapp ? phoneDdi : waDdi) === '+55' ? 10 : 7;
    return (
      isFullNameValid(fullName) &&
      emailOk &&
      isRecoveryEmailValid &&
      phoneDigits.length >= minPhone &&
      waDigits.length >= minWa &&
      dob.valid &&
      isPasswordValid &&
      isPasswordMatch &&
      termsAccepted
    );
  }, [fullName, isEmailFormatValid, isRecoveryEmailValid, emailCheck, normalizedEmail, phoneDdi, waDdi, sameWhatsapp, phoneDigits, waDigits, dob.valid, isPasswordValid, isPasswordMatch, termsAccepted]);

  if (!open) return null;

  const persistSignupSession = (acceptedAt: string) => {
    safeSessionSet(
      'sousa_sphere_signup_verified_v1',
      JSON.stringify({
        verified: true,
        acceptedTerms: true,
        termos_aceitos: true,
        versao_termos: SOUSA_TERMS_VERSION,
        data_aceite_utc: acceptedAt,
        validatedAt: acceptedAt,
      })
    );
  };

  const handleSocialClick = async (key: SocialAuthProviderKey, label: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!dob.valid || !termsAccepted) {
      setErrorMsg('Confirme a data de nascimento (13+) e aceite os Termos de Uso antes do login OAuth.');
      return;
    }
    setBusy(true);
    try {
      const user = await signInWithProvider(key);
      const displayName = user.displayName || user.email || 'Membro SOUSA SPHERE';
      const acceptedAt = new Date().toISOString();
      persistSignupSession(acceptedAt);
      setSuccessMsg(`Acesso concluído via ${label}: ${displayName}.`);
      onAuthComplete?.({
        name: displayName,
        emailOrPhone: user.email || user.phoneNumber || '',
        city: city.trim() || 'Comunidade Global',
        profileMode,
        provider: label,
        termos_aceitos: true,
        versao_termos: SOUSA_TERMS_VERSION,
        data_aceite_utc: acceptedAt,
        termos_versao: SOUSA_TERMS_VERSION,
        termos_aceito_em: acceptedAt,
        birthDateIso: dob.iso,
      });
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err, label));
    } finally {
      setBusy(false);
    }
  };

  const handleClassicSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!canSubmitSignup) {
      setErrorMsg('Preencha todos os 6 campos obrigatórios na sequência e aceite os Termos de Uso.');
      return;
    }
    setBusy(true);
    const acceptedAt = new Date().toISOString();
    const phoneE164 = `${phoneDdi}${phoneDigits}`;
    const waE164 = sameWhatsapp ? phoneE164 : `${waDdi}${waDigits}`;
    const saveLocallyFallback = async () => {
      const saved = await saveSignupProfileLocally({
        fullName: fullName.trim(),
        email: normalizedEmail,
        recoveryEmail: normalizedRecoveryEmail || undefined,
        phone: phoneE164,
        whatsapp: waE164,
        sameWhatsapp,
        birthDateIso: dob.iso,
        age: dob.age,
        password,
        gender: gender || undefined,
        city: city.trim() || 'Comunidade Global',
        profileMode,
        versao_termos: SOUSA_TERMS_VERSION,
        data_aceite_utc: acceptedAt,
      });
      if (!saved.ok) {
        setErrorMsg(saved.error);
        return;
      }
      persistSignupSession(acceptedAt);
      setSuccessMsg(
        `Cadastro salvo localmente com sucesso (${saved.profile.username}) em "${SOUSA_PROFILES_KEY}" e "${SOUSA_CURRENT_USER_KEY}"!`
      );
      onAuthComplete?.({
        name: saved.profile.fullName,
        emailOrPhone: saved.profile.email,
        recoveryEmail: saved.profile.recoveryEmail || undefined,
        city: saved.profile.city,
        profileMode: saved.profile.profileMode,
        provider: 'Cadastro Local (localStorage)',
        termos_aceitos: true,
        versao_termos: SOUSA_TERMS_VERSION,
        data_aceite_utc: acceptedAt,
        termos_versao: SOUSA_TERMS_VERSION,
        termos_aceito_em: acceptedAt,
        birthDateIso: dob.iso,
      });
    };
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: normalizedEmail,
          recoveryEmail: normalizedRecoveryEmail || undefined,
          phone: phoneE164,
          whatsapp: waE164,
          sameWhatsapp,
          birthDateIso: dob.iso,
          password,
          gender: gender || undefined,
          city: city.trim() || 'Comunidade Global',
          profileMode,
          termos_aceitos: true,
          versao_termos: SOUSA_TERMS_VERSION,
          data_aceite_utc: acceptedAt,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 404 || !data) {
        await saveLocallyFallback();
        return;
      }
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Não foi possível criar sua conta.');
        return;
      }
      setVerifySession(data);
    } catch {
      await saveLocallyFallback();
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Informe seu e-mail e sua senha.');
      return;
    }
    setBusy(true);
    try {
      const user = await signInWithEmailForm(email.trim(), password);
      const displayName = user.displayName || user.email || 'Membro SOUSA Sphere';
      const acceptedAt = new Date().toISOString();
      setSuccessMsg(`Bem-vindo de volta, ${displayName}!`);
      onAuthComplete?.({
        name: displayName,
        emailOrPhone: user.email || email.trim(),
        city: city.trim() || 'Comunidade Global',
        profileMode,
        provider: 'E-mail e Senha',
        termos_aceitos: true,
        versao_termos: SOUSA_TERMS_VERSION,
        data_aceite_utc: acceptedAt,
        termos_versao: SOUSA_TERMS_VERSION,
        termos_aceito_em: acceptedAt,
      });
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err, 'E-mail e Senha'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060E2B]/65 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sousa-auth-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#8CB1F5] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[#FFD700] bg-gradient-to-r from-[#0A2678] via-[#143FA8] to-[#1D58DB] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <SousaEmblem size={44} className="shrink-0 drop-shadow-[0_0_8px_rgba(255,215,0,0.45)]" />
            <div>
              <h2 id="sousa-auth-title" className="text-sm font-extrabold">
                Criar conta ou entrar na{' '}
                <span className="font-black tracking-wide text-[#FFE438]">SOUSA SPHERE</span>
              </h2>
              <p className="text-[11px] text-[#FFF1A8]">
                Cadastro unificado Web, Android &amp; iOS · Verificação Multi-Canal · Regra 0800
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/10 p-1.5 text-white hover:bg-white/20"
            aria-label="Fechar cadastro"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          {authUser && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Conectado como {authUser.displayName || authUser.email || authUser.phoneNumber}
              </span>
            </div>
          )}

          {verifySession ? (
            <SousaVerifyAccountStep
              session={verifySession}
              onSessionUpdate={(next) => setVerifySession(next)}
              onVerified={(verified) => {
                persistSignupSession(verified.data_aceite_utc);
                setVerifySession(null);
                setSuccessMsg(`Conta confirmada via ${verified.verifiedChannel.toUpperCase()}!`);
                onAuthComplete?.({
                  name: verified.fullName,
                  emailOrPhone: verified.email,
                  city: verified.city,
                  profileMode: verified.profileMode,
                  provider: `Verificado (${verified.verifiedChannel})`,
                  termos_aceitos: true,
                  versao_termos: SOUSA_TERMS_VERSION,
                  data_aceite_utc: verified.data_aceite_utc,
                  termos_versao: SOUSA_TERMS_VERSION,
                  termos_aceito_em: verified.data_aceite_utc,
                  birthDateIso: dob.iso,
                });
              }}
            />
          ) : (
            <>
              <div className="mb-4 flex gap-1 rounded-lg bg-[#E7F0FF] p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setTab('signup');
                    setErrorMsg(null);
                  }}
                  className={`h-10 flex-1 rounded-md ${
                    tab === 'signup' ? 'bg-gradient-to-r from-[#0E3399] to-[#1D58DB] text-[#FFE438] shadow-xs' : 'text-[#0D2F8E]'
                  }`}
                >
                  Criar Conta (6 Campos)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setErrorMsg(null);
                  }}
                  className={`h-10 flex-1 rounded-md ${
                    tab === 'login' ? 'bg-gradient-to-r from-[#0E3399] to-[#1D58DB] text-[#FFE438] shadow-xs' : 'text-[#0D2F8E]'
                  }`}
                >
                  Já tenho conta
                </button>
              </div>

              {errorMsg && (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                  {errorMsg}
                </div>
              )}
              {successMsg && (
                <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
                  {successMsg}
                </div>
              )}

              {tab === 'signup' && (
                <form onSubmit={(e) => void handleClassicSignup(e)} className="space-y-3.5">
                  {/* CAMPO 1: NOME COMPLETO */}
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-[#0A1642]">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0A1642] text-[10px] text-[#FFD700]">
                        1
                      </span>
                      Nome Completo
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ex.: Maria Silva · John Doe · 田中太郎"
                      autoComplete="name"
                      required
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0A1642] focus:border-[#0A1642] focus:outline-none"
                    />
                    <p
                      className={`mt-1 text-[11px] font-semibold ${
                        fullName && isFullNameValid(fullName) ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {fullName && isFullNameValid(fullName)
                        ? 'Nome e sobrenome validados.'
                        : 'Obrigatório nome e sobrenome (mínimo 2 palavras em qualquer idioma).'}
                    </p>
                  </div>

                  {/* CAMPO 2: E-MAIL */}
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-[#0A1642]">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0A1642] text-[10px] text-[#FFD700]">
                        2
                      </span>
                      E-mail
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@seudominio.com"
                      autoComplete="email"
                      required
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0A1642] focus:border-[#0A1642] focus:outline-none"
                    />
                    {emailCheck.reason && (
                      <p
                        className={`mt-1 text-[11px] font-semibold ${
                          emailCheck.busy
                            ? 'text-slate-500'
                            : emailCheck.available
                              ? 'text-emerald-700'
                              : 'text-red-700'
                        }`}
                      >
                        {emailCheck.reason}
                      </p>
                    )}
                  </div>

                  {/* CAMPO 3: TELEFONE */}
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-[#0A1642]">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0A1642] text-[10px] text-[#FFD700]">
                        3
                      </span>
                      Telefone (DDI / DDD)
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={phoneDdi}
                        onChange={(e) => {
                          const nextDdi = e.target.value;
                          setPhoneDdi(nextDdi);
                          setPhone((prev) => formatPhoneByDdi(prev, nextDdi));
                        }}
                        aria-label="DDI do telefone"
                        className="h-11 w-28 rounded-lg border border-slate-300 bg-white px-2 text-xs font-extrabold text-[#0A1642]"
                      >
                        {GLOBAL_DDI_OPTIONS.map(([code, label]) => (
                          <option key={code} value={code}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="tel"
                        inputMode="tel"
                        value={phone}
                        onChange={(e) => setPhone(formatPhoneByDdi(e.target.value, phoneDdi))}
                        placeholder="(91) 99999-9999 ou número local"
                        required
                        className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0A1642] focus:border-[#0A1642] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* CAMPO 4: WHATSAPP */}
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-[#0A1642]">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0A1642] text-[10px] text-[#FFD700]">
                        4
                      </span>
                      WhatsApp
                    </label>
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border border-[#0A1642]/20 bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0A1642]">
                      <input
                        type="checkbox"
                        checked={sameWhatsapp}
                        onChange={(e) => setSameWhatsapp(e.target.checked)}
                        className="h-4 w-4 accent-[#0A1642]"
                      />
                      <span>Mesmo número do telefone (WhatsApp prioritário)</span>
                    </label>
                    {!sameWhatsapp && (
                      <div className="mt-2 flex gap-2">
                        <select
                          value={waDdi}
                          onChange={(e) => {
                            const nextDdi = e.target.value;
                            setWaDdi(nextDdi);
                            setWhatsapp((prev) => formatPhoneByDdi(prev, nextDdi));
                          }}
                          aria-label="DDI do WhatsApp"
                          className="h-11 w-28 rounded-lg border border-slate-300 bg-white px-2 text-xs font-extrabold text-[#0A1642]"
                        >
                          {GLOBAL_DDI_OPTIONS.map(([code, label]) => (
                            <option key={code} value={code}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="tel"
                          inputMode="tel"
                          value={whatsapp}
                          onChange={(e) => setWhatsapp(formatPhoneByDdi(e.target.value, waDdi))}
                          placeholder="Número com DDD ou código local"
                          required
                          className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0A1642]"
                        />
                      </div>
                    )}
                  </div>

                  {/* CAMPO 5: NOVA SENHA COM OLHO + INDICADOR DE FORÇA */}
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#0A1642]">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0A1642] text-[10px] text-[#FFD700]">
                          5
                        </span>
                        Nova senha
                      </label>
                      <span className={`text-[11px] font-extrabold ${passwordStrength.textColor}`}>
                        Força: {passwordStrength.label}
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 8 caracteres com letra e número"
                        autoComplete="new-password"
                        required
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-12 pl-3 text-sm text-[#0A1642] focus:border-[#0A1642] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#0A1642] hover:bg-slate-100"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <div className="mt-1.5 grid grid-cols-4 gap-1.5" aria-label="Indicador de força da senha">
                      {[1, 2, 3, 4].map((lvl) => (
                        <span
                          key={lvl}
                          className={`h-1.5 rounded-full transition-colors ${
                            passwordStrength.score >= lvl ? passwordStrength.barColor : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <p
                      className={`mt-1 text-[11px] font-semibold ${
                        password && isPasswordValid ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {password && isPasswordValid
                        ? 'Senha forte aprovada.'
                        : 'Requisitos mínimos: 8 caracteres, contendo letra e número.'}
                    </p>
                  </div>

                  {/* CONFIRMAÇÃO DE SENHA */}
                  <div>
                    <label
                      htmlFor="modalConfirmPassword"
                      className="mb-1 block text-xs font-extrabold text-[#0A1642]"
                    >
                      Confirmação de senha
                    </label>
                    <div className="relative">
                      <input
                        id="modalConfirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repita sua senha exatamente igual"
                        autoComplete="new-password"
                        required
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-12 pl-3 text-sm text-[#0A1642] focus:border-[#0A1642] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={showConfirmPassword ? 'Ocultar confirmação de senha' : 'Mostrar confirmação de senha'}
                        className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#0A1642] hover:bg-slate-100"
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {confirmPassword.length > 0 && (
                      <p
                        className={`mt-1 text-[11px] font-semibold ${
                          isPasswordMatch ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {isPasswordMatch ? 'As senhas coincidem.' : 'As senhas não coincidem.'}
                      </p>
                    )}
                  </div>

                  {/* CAMPO 6: DATA DE NASCIMENTO COM CALENDÁRIO INTERATIVO */}
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-[#0A1642]">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0A1642] text-[10px] text-[#FFD700]">
                        6
                      </span>
                      Data de nascimento (Dia · Mês · Ano)
                    </label>
                    <SousaDobCalendar
                      day={dob.day}
                      month={dob.month}
                      year={dob.year}
                      onChange={setDob}
                    />
                  </div>

                  {/* GÊNERO (OPCIONAL — 3 CARTÕES) */}
                  <fieldset>
                    <legend className="mb-1.5 text-xs font-extrabold text-[#0A1642]">
                      Gênero <span className="font-semibold text-slate-500">(opcional)</span>
                    </legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {(
                        [
                          ['feminino', 'Feminino'],
                          ['masculino', 'Masculino'],
                          ['personalizado', 'Personalizado / Prefiro não informar'],
                        ] as const
                      ).map(([val, lbl]) => {
                        const checked = gender === val;
                        return (
                          <label
                            key={val}
                            className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-bold transition ${
                              checked
                                ? 'border-[#0A1642] bg-[#FFFDF2] text-[#0A1642] ring-1 ring-[#FFD700]'
                                : 'border-slate-300 bg-white text-[#0A1642] hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name="modalGender"
                              value={val}
                              checked={checked}
                              onChange={() => setGender(val)}
                              className="h-4 w-4 shrink-0 accent-[#0A1642]"
                            />
                            <span className="leading-tight">{lbl}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {/* E-MAIL DE RECUPERAÇÃO (OPCIONAL) */}
                  <div>
                    <label
                      htmlFor="modalRecoveryEmail"
                      className="mb-1 block text-xs font-extrabold text-[#0A1642]"
                    >
                      E-mail de recuperação <span className="font-semibold text-slate-500">(opcional)</span>
                    </label>
                    <input
                      id="modalRecoveryEmail"
                      type="email"
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      placeholder="reserva@seudominio.com"
                      autoComplete="email"
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0A1642] focus:border-[#0A1642] focus:outline-none"
                    />
                    <p
                      className={`mt-1 text-[11px] font-semibold ${
                        !normalizedRecoveryEmail
                          ? 'text-slate-500'
                          : isRecoveryEmailValid
                            ? 'text-emerald-700'
                            : 'text-red-700'
                      }`}
                    >
                      {!normalizedRecoveryEmail
                        ? 'Usado apenas para recuperação segura da conta.'
                        : isRecoveryEmailValid
                          ? 'E-mail de recuperação validado.'
                          : 'Informe um e-mail válido e diferente do principal.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Operacionalidade (Regra 0800)
                      </label>
                      <select
                        value={profileMode}
                        onChange={(e) =>
                          setProfileMode(e.target.value as 'hybrid' | 'human' | 'ai')
                        }
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-[#0A1642]"
                      >
                        <option value="hybrid">Híbrida Humana/IA</option>
                        <option value="human">Humana</option>
                        <option value="ai">Perfil IA (Regra 0800)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">Cidade / País</label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Ex.: São Paulo, Lisboa, Nova York, Tóquio, Paris..."
                        autoComplete="address-level2"
                        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-[#0A1642]"
                      />
                    </div>
                  </div>

                  {/* ACEITE OBRIGATÓRIO 1.0-US-BR-2026 */}
                  <div className="rounded-xl border border-[#FFD700] bg-[#FFFDF2] p-3">
                    <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#0A1642]">
                      <input
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => setTermsAccepted(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#0A1642]"
                      />
                      <span className="font-semibold">
                        Li e concordo com os Termos de Uso e a Política de Privacidade da SOUSA
                        Sphere, autorizando o armazenamento e o processamento seguro dos meus dados
                        em infraestrutura de nuvem nos Estados Unidos, em conformidade com a LGPD.
                      </span>
                    </label>
                    <div className="mt-2 flex flex-wrap gap-2 pl-6">
                      <button
                        type="button"
                        onClick={() => {
                          setTermsDocTab('termos');
                          setTermsModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#0A1642] bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#0A1642]"
                      >
                        <FileText className="h-3 w-3" /> Termos de Uso
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTermsDocTab('privacidade');
                          setTermsModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#0A1642] bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#0A1642]"
                      >
                        <Lock className="h-3 w-3" /> Privacidade (LGPD)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTermsDocTab('seguranca');
                          setTermsModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#0A1642] bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#0A1642]"
                      >
                        <Shield className="h-3 w-3" /> Segurança
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || !canSubmitSignup}
                    className="h-12 w-full rounded-xl border-2 border-[#FFD700] bg-[#0A1642] text-sm font-black tracking-wide text-[#FFD700] shadow-md hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {busy ? 'Enviando confirmação...' : 'Cadastre-se'}
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setTab('login');
                        setErrorMsg(null);
                      }}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-[#0A1642] underline hover:bg-slate-100"
                    >
                      Já tem uma conta? <strong>Entrar</strong>
                    </button>
                  </div>

                  <div className="pt-1">
                    <div className="mb-2 text-[11px] font-bold text-slate-600">
                      Ou entre via OAuth (após validar 13+ e aceite legal):
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(
                        [
                          ['google', 'Google'],
                          ['microsoft', 'Microsoft'],
                          ['x', 'X'],
                          ['facebook', 'Facebook'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          disabled={busy || !dob.valid || !termsAccepted}
                          onClick={() => void handleSocialClick(k, lbl)}
                          className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs font-extrabold text-[#0A1642] hover:bg-slate-50 disabled:opacity-40"
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </form>
              )}

              {tab === 'login' && (
                <form onSubmit={(e) => void handleEmailLogin(e)} className="space-y-3">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Seu e-mail cadastrado"
                    required
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0A1642]"
                  />
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Sua senha"
                      required
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-12 pl-3 text-sm text-[#0A1642]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#0A1642]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-11 w-full rounded-lg bg-[#0A1642] text-sm font-extrabold text-white hover:bg-[#14296E] disabled:opacity-60"
                  >
                    {busy ? 'Entrando...' : 'Entrar'}
                  </button>
                </form>
              )}

              {onContinueAsGuest && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FFD700] bg-[#FFFDF2] px-3.5 py-2.5">
                  <div className="text-xs text-[#0A1642]">
                    <strong className="block font-extrabold">Prefere explorar antes?</strong>
                    <span className="text-[11px] text-slate-600">
                      Navegue como Convidado / Visitante sem informar dados pessoais.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onContinueAsGuest();
                      onClose();
                    }}
                    className="h-10 rounded-lg border border-[#FFD700] bg-[#0A1642] px-3 text-xs font-extrabold text-[#FFD700] hover:brightness-110"
                  >
                    Continuar como Visitante
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modal Completo da Central Legal, Privacidade e Segurança — SOUSA SPHERE */}
      {termsModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#060E2B]/75 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sousa-terms-modal-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-[#D4AF37] bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b-2 border-[#D4AF37] bg-gradient-to-r from-[#0B1F3A] to-[#1E3A8A] px-5 py-4 text-white">
              <div>
                <h3 id="sousa-terms-modal-title" className="text-sm font-extrabold text-white">
                  CENTRAL LEGAL, PRIVACIDADE E SEGURANÇA —{' '}
                  <span className="bg-gradient-to-b from-[#FFF5B8] via-[#FFD700] to-[#C98A12] bg-clip-text font-black tracking-wide text-transparent">
                    SOUSA SPHERE
                  </span>
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-200">
                  Domínio oficial: sousasphere.com · Controlador: Elias Pereira de
                  Sousa (Itinga do Pará - PA) · Em total conformidade com a{' '}
                  <a
                    href="https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-white underline"
                  >
                    Constituição Federal do Brasil (CF/1988)
                  </a>{' '}
                  · Módulo SOUSA_GUARDIAN · DPO:{' '}
                  <a href="mailto:contato@sousasphere.com" className="font-bold text-white underline">
                    contato@sousasphere.com
                  </a>{' '}
                  · Versão Homologada: {SOUSA_TERMS_VERSION}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25"
                aria-label="Fechar Central Legal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2 border-b border-slate-200 bg-[#F0F2F5] px-5 py-2.5">
              <button
                type="button"
                onClick={() => setTermsDocTab('termos')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold ${
                  termsDocTab === 'termos'
                    ? 'bg-[#0B1F3A] text-white ring-1 ring-[#D4AF37]'
                    : 'border border-slate-300 bg-white text-[#0B1F3A]'
                }`}
              >
                1. Termos de Uso (PF e PJ)
              </button>
              <button
                type="button"
                onClick={() => setTermsDocTab('privacidade')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold ${
                  termsDocTab === 'privacidade'
                    ? 'bg-[#0B1F3A] text-white ring-1 ring-[#D4AF37]'
                    : 'border border-slate-300 bg-white text-[#0B1F3A]'
                }`}
              >
                2. Política de Privacidade (LGPD/GDPR)
              </button>
              <button
                type="button"
                onClick={() => setTermsDocTab('seguranca')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold ${
                  termsDocTab === 'seguranca'
                    ? 'bg-[#0B1F3A] text-white ring-1 ring-[#D4AF37]'
                    : 'border border-slate-300 bg-white text-[#0B1F3A]'
                }`}
              >
                3. Política de Segurança
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto px-5 py-4 text-sm leading-relaxed text-[#0B1F3A]">
              {termsDocTab === 'termos' && (
                <>
                  <h4 className="border-b border-slate-200 pb-2 font-extrabold text-[#0B1F3A]">
                    1. TERMOS DE USO E CONDIÇÕES GERAIS (PESSOA FÍSICA E PESSOA JURÍDICA)
                  </h4>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Supremacia Constitucional (CF/1988):</strong>{' '}
                    Toda a operação da SOUSA SPHERE ocorre em total conformidade com a{' '}
                    <a
                      href="https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#1E3A8A] underline"
                    >
                      Constituição da República Federativa do Brasil de 1988
                    </a>
                    , observando os direitos e garantias fundamentais do art. 5º (liberdade de
                    expressão, inviolabilidade da intimidade, vida privada, honra e imagem, proteção
                    de dados pessoais — art. 5º, LXXIX — contraditório e ampla defesa) e a proteção
                    integral de crianças e adolescentes (art. 227).
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Elegibilidade Etária (13+):</strong> Em
                    conformidade com a Constituição Federal (art. 227), com o Estatuto da Criança e
                    do Adolescente (
                    <a
                      href="https://www.planalto.gov.br/ccivil_03/leis/l8069.htm"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#1E3A8A] underline"
                    >
                      Lei nº 8.069/1990
                    </a>
                    ) e com o Estatuto Digital da Criança e do Adolescente (
                    <a
                      href="https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#1E3A8A] underline"
                    >
                      Lei nº 15.211/2025
                    </a>
                    ), o cadastro e o uso da plataforma são permitidos exclusivamente a pessoas com
                    13 anos completos ou mais, com validação no cliente e no banco de dados
                    (Supabase RLS), inclusive no primeiro login OAuth.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Recuperação Multicanal:</strong> Todo titular
                    deve registrar um E-mail de Recuperação dedicado (além de WhatsApp/Telegram
                    opcionais) para prevenir perda ou sequestro de conta.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Perfis Pessoa Física (PF):</strong> Uso 100%
                    gratuito, alcance orgânico integral sem paywall de contato, garantia de
                    portabilidade de dados e direito de defesa contra bloqueios arbitrários.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">
                      Perfis Pessoa Jurídica (PJ) e Páginas Comerciais:
                    </strong>{' '}
                    Conversão gratuita para Página Comercial ao atingir 5.000 seguidores orgânicos
                    ou adesão ao SOUSA Sphere Ads, com sigilo cadastral e fiscal, rastreabilidade
                    contratual e conformidade publicitária (CDC, CONAR e FTC).
                  </p>
                  <p className="rounded-lg border border-[#D4AF37]/70 bg-[#FFFDF2] p-3 text-slate-800">
                    <strong className="text-[#0A1642]">Localização dos Servidores:</strong> A
                    plataforma SOUSA Sphere (<code>sousasphere.com</code>), administrada por Elias Pereira de Sousa, opera
                    em infraestrutura de computação em nuvem segura localizada nos Estados Unidos da
                    América, com criptografia em trânsito (HTTPS/TLS) e redundância protegida.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0A1642]">
                      Seção 230 &amp; Quinta Emenda dos EUA (47 U.S.C. § 230 / Due Process):
                    </strong>{' '}
                    Em total conformidade com a Seção 230 (47 U.S.C. § 230), a Primeira Emenda e a{' '}
                    <strong>Quinta Emenda da Constituição dos Estados Unidos (Due Process)</strong>,
                    bem como com o Marco Civil da Internet (Lei nº 12.965/2014) e o EU DSA, cada Usuário
                    responde pelo conteúdo que publicar, sem censura prévia ou shadowban oculto, com
                    notificação clara e direito ao contraditório em qualquer medida de segurança contra
                    ilícitos estritos (COPPA, exploração infantil, fraudes ou terrorismo) pelo SOUSA_GUARDIAN.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0A1642]">
                      Propriedade Intelectual e Canal DMCA:
                    </strong>{' '}
                    Respeito à Lei nº 9.610/1998 (Brasil) e ao Digital Millennium Copyright Act —
                    DMCA (17 U.S.C. § 512, EUA), com atendimento célere pelo canal oficial no
                    rodapé. O usuário mantém a titularidade sobre textos, imagens e vídeos
                    publicados, concedendo apenas licença operacional não exclusiva para exibição na
                    rede.
                  </p>
                </>
              )}

              {termsDocTab === 'privacidade' && (
                <>
                  <h4 className="border-b border-slate-200 pb-2 font-extrabold text-[#0B1F3A]">
                    2. POLÍTICA DE PRIVACIDADE (LGPD E GDPR)
                  </h4>
                  <p className="text-slate-800">
                    O tratamento de dados segue integralmente a{' '}
                    <a
                      href="https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#1E3A8A] underline"
                    >
                      Constituição Federal do Brasil (art. 5º, X, XII e LXXIX)
                    </a>
                    , a LGPD (
                    <a
                      href="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#1E3A8A] underline"
                    >
                      Lei nº 13.709/2018
                    </a>
                    ), o Marco Civil da Internet (
                    <a
                      href="https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#1E3A8A] underline"
                    >
                      Lei nº 12.965/2014
                    </a>
                    ) e o GDPR europeu, sem venda ou raspagem ilegal de contatos:
                  </p>
                  <p className="rounded-lg border border-[#D4AF37]/70 bg-[#FFFDF2] p-3 text-slate-800">
                    <strong className="text-[#0A1642]">Localização dos Servidores:</strong> A
                    plataforma SOUSA Sphere (<code>sousasphere.com</code>), administrada por Elias Pereira de Sousa, opera
                    em infraestrutura de computação em nuvem segura localizada nos Estados Unidos da
                    América, com criptografia em trânsito (HTTPS/TLS) e redundância protegida.
                  </p>
                  <p className="rounded-lg border border-[#D4AF37]/70 bg-[#FFFDF2] p-3 text-slate-800">
                    <strong className="text-[#0A1642]">Conformidade LGPD (Art. 33):</strong> Ao
                    criar conta ou utilizar a rede social e o Sousa Messenger, o Usuário declara
                    ciência e autoriza o processamento e armazenamento seguro de seus dados em
                    servidores nos Estados Unidos, nos termos da Lei nº 13.709/2018 (LGPD), mantendo
                    integralmente seus direitos de acesso, correção e exclusão.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Nome e data de nascimento:</strong>{' '}
                    Autenticação e bloqueio obrigatório de menores de 13 anos.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">
                      E-mail principal e e-mail de recuperação:
                    </strong>{' '}
                    Login, alertas de segurança e recuperação de acesso.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Mídias enviadas:</strong> Publicação no feed
                    com compressão WebP no navegador (&lt;= 150 KB) no Cloudflare R2.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">
                      Registros de acesso (IP, data e hora):
                    </strong>{' '}
                    Guarda obrigatória pelo prazo mínimo legal de 6 meses (Marco Civil da Internet).
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Chamadas WebRTC P2P:</strong> Comunicação
                    criptografada ponta a ponta, sem retenção de áudio ou vídeo.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Direitos do Titular:</strong> Acesso,
                    correção, portabilidade, anonimização ou exclusão podem ser solicitados via{' '}
                    <a
                      href="mailto:contato@sousasphere.com"
                      className="font-bold text-[#1E3A8A] underline"
                    >
                      contato@sousasphere.com
                    </a>
                    .
                  </p>
                </>
              )}

              {termsDocTab === 'seguranca' && (
                <>
                  <h4 className="border-b border-slate-200 pb-2 font-extrabold text-[#0B1F3A]">
                    3. POLÍTICA DE SEGURANÇA DA INFORMAÇÃO E GOVERNANÇA SOUSA_GUARDIAN
                  </h4>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Isolamento em Banco (Supabase RLS):</strong>{' '}
                    Políticas <code>supabase_sousa_sphere_rls.sql</code> garantem acesso restrito
                    aos dados de cada titular.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Proteção de Borda (Cloudflare):</strong>{' '}
                    Tráfego protegido por Cloudflare Turnstile, rate limiting e gatekeeper{' '}
                    <code>r2_upload_gatekeeper_worker.js</code>.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Integridade e Auto-Cura:</strong> Backups e
                    logs (<code>sousa_guardian_audit.jsonl</code>) verificados com SHA-256 e
                    autorrecuperação pelo Motor Wolverine.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">Transparência de IA e Moderação:</strong>{' '}
                    Conteúdos gerados por IA (incluindo <strong>@SOUSASphere</strong>) exibem selo
                    explícito de IA. O escudo Cão de Guarda V5 (<strong>SOUSA_GUARDIAN</strong>)
                    filtra phishing, prompt injection, vazamento de PII, fraudes e violações
                    autorais.
                  </p>
                  <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-slate-800">
                    <strong className="text-[#0B1F3A]">
                      Incidentes, Ordem Constitucional e Foro:
                    </strong>{' '}
                    Incidentes relevantes serão comunicados à ANPD e aos titulares (art. 48 da
                    LGPD), sempre em total conformidade com a{' '}
                    <a
                      href="https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#1E3A8A] underline"
                    >
                      Constituição Federal do Brasil (CF/1988)
                    </a>
                    . Fica eleito o foro da Comarca de Dom Eliseu / Termo Judiciário de Itinga do
                    Pará - PA para controvérsias institucionais e comerciais, respeitado o foro
                    legal do consumidor e normas internacionais imperativas.
                  </p>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-[#F0F2F5] px-5 py-3">
              <span className="text-[11px] font-semibold text-slate-700">
                Versão Homologada: {SOUSA_TERMS_VERSION} · CF/1988 · Seção 230 · Quinta Emenda (EUA) · LGPD/GDPR · DMCA
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTermsModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTermsAccepted(true);
                    setErrorMsg(null);
                    setTermsModalOpen(false);
                  }}
                  className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-extrabold text-[#FFD700] hover:bg-[#1E3A8A]"
                >
                  Li e aceito Termos, Privacidade e Segurança
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
