import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { registerWithEmailForm, sendPasswordReset, signInWithEmailForm, signInWithProvider } from '../lib/firebase';
import { verifyLocalSignupLogin } from '../lib/signupLocalStore';
import { SOUSA_TERMS_VERSION, type AuthFormSuccessPayload } from './SousaAuthModal';
import { SousaEmblem } from './SousaEmblem';

interface SousaWelcomeScreenProps {
  onLoginSuccess: (payload: AuthFormSuccessPayload) => void;
  onOpenSignup: () => void;
  onExploreReadOnly?: () => void;
}

export const SousaWelcomeScreen: React.FC<SousaWelcomeScreenProps> = ({
  onLoginSuccess,
  onOpenSignup,
}) => {
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedId = identifier.trim();
    if (!trimmedId || !password) {
      setErrorMsg('Informe seu e-mail ou telefone e sua senha para entrar.');
      return;
    }

    setBusy(true);
    try {
      const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedId);
      if (looksLikeEmail) {
        try {
          const user = await signInWithEmailForm(trimmedId, password);
          const acceptedAt = new Date().toISOString();
          onLoginSuccess({
            name: user.displayName || user.email || 'Membro SOUSA Sphere',
            emailOrPhone: user.email || trimmedId,
            city: 'Comunidade Global',
            profileMode: 'hybrid',
            provider: 'E-mail e Senha',
            termos_aceitos: true,
            versao_termos: SOUSA_TERMS_VERSION,
            data_aceite_utc: acceptedAt,
            termos_versao: SOUSA_TERMS_VERSION,
            termos_aceito_em: acceptedAt,
          });
          return;
        } catch {
          // Fallback para conta local (salted SHA-256) salva neste dispositivo
        }
      }

      const localResult = await verifyLocalSignupLogin(trimmedId, password);
      if (localResult.ok && localResult.profile.email) { const p0 = localResult.profile; try { await registerWithEmailForm({ firstName: (p0.fullName || '').split(' ')[0], lastName: (p0.fullName || '').split(' ').slice(1).join(' '), email: p0.email, password: crypto.randomUUID() + crypto.randomUUID(), city: p0.city || '' }); } catch { /* conta Firebase ja existe */ } await sendPasswordReset(p0.email); setInfoMsg('Conta local reconhecida. Enviamos um e-mail para voce definir sua senha Firebase e entrar. Seu perfil foi preservado.'); setMode('reset'); setResetEmail(p0.email); return; } if (false) {
        const p = localResult.profile;
        onLoginSuccess({
          name: p.fullName,
          emailOrPhone: p.email || p.phone,
          recoveryEmail: p.recoveryEmail || undefined,
          city: p.city || 'Comunidade Global',
          profileMode: p.profileMode,
          provider: 'Conta Local',
          termos_aceitos: true,
          versao_termos: p.versao_termos || SOUSA_TERMS_VERSION,
          data_aceite_utc: p.data_aceite_utc || new Date().toISOString(),
          termos_versao: p.versao_termos || SOUSA_TERMS_VERSION,
          termos_aceito_em: p.data_aceite_utc || new Date().toISOString(),
          birthDateIso: p.birthDateIso || undefined,
        });
        return;
      }

      setErrorMsg(localResult.error);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
  setErrorMsg(null);
  setInfoMsg(null);
  setBusy(true);
  try {
    const user = await signInWithProvider('google');
    const acceptedAt = new Date().toISOString();
    onLoginSuccess({
      name: user.displayName || user.email || 'Membro SOUSA Sphere',
      emailOrPhone: user.email || '',
      city: 'Comunidade Global',
      profileMode: 'hybrid',
      provider: 'Google',
      termos_aceitos: true,
      versao_termos: SOUSA_TERMS_VERSION,
      data_aceite_utc: acceptedAt,
      termos_versao: SOUSA_TERMS_VERSION,
      termos_aceito_em: acceptedAt,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err ?? '');
    if (/operation-not-allowed|configuration-not-found/i.test(msg)) {
      setErrorMsg('O login com o Google precisa estar habilitado no Firebase Console (Authentication > Sign-in method).');
    } else if (/popup-closed-by-user/i.test(msg)) {
      setErrorMsg('A janela de login do Google foi fechada antes de concluir. Tente de novo.');
    } else if (/unauthorized-domain/i.test(msg)) {
      setErrorMsg('Este domínio precisa estar autorizado no Firebase Console (Authentication > Settings > Authorized domains).');
    } else {
      setErrorMsg(`Não foi possível entrar com o Google agora: ${msg}`);
    }
  } finally {
    setBusy(false);
  }
};

const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const trimmed = resetEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setErrorMsg('Informe um endereço de e-mail válido para recuperação.');
      return;
    }

    setBusy(true);
    try {
      await sendPasswordReset(trimmed);
      setInfoMsg(
        'Se o e-mail estiver cadastrado na nuvem, você receberá um link para redefinir sua senha em instantes.'
      );
    } catch {
      setInfoMsg(
        'Solicitação registrada. Se a conta estiver ativa na nuvem, verifique sua caixa de entrada e spam. Para contas salvas apenas neste navegador, crie um novo acesso em "Criar nova conta".'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#F2F5FA] text-[#0A1642]">
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-5 py-10 sm:px-8 lg:py-14">
        <div className="grid w-full items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,416px)] lg:gap-14">
          <section className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <div className="mb-5 flex items-center gap-3.5">
              <SousaEmblem
                size={76}
                className="shrink-0 drop-shadow-[0_6px_16px_rgba(10,22,66,0.22)]"
              />
              <div className="flex flex-col items-start">
                <span className="font-display text-3xl font-black tracking-[0.04em] text-[#0A1642] sm:text-4xl">
                  SOUSA <span className="text-[#B8860B]">SPHERE</span>
                </span>
                <span className="mt-1 h-[3px] w-16 rounded-full bg-[#FFD700]" aria-hidden="true" />
              </div>
            </div>

            <h1 className="max-w-xl text-2xl leading-tight font-extrabold tracking-tight text-[#0A1642] sm:text-[32px]">
              Os 10 Mundos em Uma Esfera Soberana
            </h1>

            <p className="mt-3.5 max-w-md text-base leading-relaxed text-slate-600 sm:text-[17px]">
              Entre na sua conta ou crie um novo cadastro para acessar a SOUSA Sphere com segurança e privacidade.
            </p>
          </section>

          <section
            aria-label="Acesso à conta SOUSA Sphere"
            className="w-full max-w-md justify-self-center lg:justify-self-end"
          >
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_12px_36px_rgba(10,22,66,0.10)] sm:p-7">
              {mode === 'login' ? (
                <>
                  <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
                    <div>
                      <label
                        htmlFor="sousa-welcome-identifier"
                        className="mb-1.5 block text-xs font-bold text-[#0A1642]"
                      >
                        E-mail ou telefone
                      </label>
                      <input
                        id="sousa-welcome-identifier"
                        type="text"
                        inputMode="email"
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          if (errorMsg) setErrorMsg(null);
                        }}
                        placeholder="voce@exemplo.com ou (91) 99999-9999"
                        required
                        className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] text-[#0A1642] placeholder:text-slate-400 transition-colors focus:border-[#0A1642] focus:ring-2 focus:ring-[#0A1642]/15 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="sousa-welcome-password"
                        className="mb-1.5 block text-xs font-bold text-[#0A1642]"
                      >
                        Senha
                      </label>
                      <div className="relative">
                        <input
                          id="sousa-welcome-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (errorMsg) setErrorMsg(null);
                          }}
                          placeholder="Digite sua senha"
                          required
                          className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-12 pl-3.5 text-[15px] text-[#0A1642] placeholder:text-slate-400 transition-colors focus:border-[#0A1642] focus:ring-2 focus:ring-[#0A1642]/15 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                          className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#0A1642] focus-visible:ring-2 focus-visible:ring-[#0A1642] focus-visible:outline-none"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {errorMsg && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-snug font-semibold text-red-800"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      className="h-12 w-full cursor-pointer rounded-xl bg-[#0A1642] text-[15px] font-bold text-white shadow-sm transition-colors hover:bg-[#13286E] focus-visible:ring-2 focus-visible:ring-[#0A1642] focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busy ? 'Entrando...' : 'Entrar'}
                    </button>
                  </form>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleGoogleSignIn()}
                    className="mt-3 h-12 w-full cursor-pointer rounded-xl border border-slate-300 bg-white text-[15px] font-extrabold text-[#0A1642] shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Continuar com o Google
                  </button>
                  <div className="mt-3.5 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(identifier.includes('@') ? identifier.trim() : '');
                        setErrorMsg(null);
                        setInfoMsg(null);
                        setMode('reset');
                      }}
                      className="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-[#0A1642] underline decoration-[#0A1642]/30 underline-offset-4 transition-colors hover:decoration-[#0A1642] focus-visible:ring-2 focus-visible:ring-[#0A1642] focus-visible:outline-none"
                    >
                      Esqueci minha senha
                    </button>
                  </div>

                  <div className="my-5 border-t border-slate-200" aria-hidden="true" />

                  <button
                    type="button"
                    onClick={onOpenSignup}
                    className="h-12 w-full cursor-pointer rounded-xl bg-[#FFD700] text-[15px] font-extrabold text-[#0A1642] shadow-sm transition-colors hover:bg-[#F4C900] focus-visible:ring-2 focus-visible:ring-[#0A1642] focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    Criar nova conta
                  </button>
                </>
              ) : (
                <form onSubmit={(e) => void handlePasswordReset(e)} className="space-y-4" noValidate>
                  <div>
                    <h2 className="text-base font-extrabold text-[#0A1642]">Recuperar acesso</h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Informe seu e-mail cadastrado ou de recuperação para receber as instruções.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="sousa-reset-email"
                      className="mb-1.5 block text-xs font-bold text-[#0A1642]"
                    >
                      E-mail da conta
                    </label>
                    <input
                      id="sousa-reset-email"
                      type="email"
                      autoComplete="email"
                      value={resetEmail}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="voce@exemplo.com"
                      required
                      className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] text-[#0A1642] placeholder:text-slate-400 transition-colors focus:border-[#0A1642] focus:ring-2 focus:ring-[#0A1642]/15 focus:outline-none"
                    />
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-snug font-semibold text-red-800"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {infoMsg && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs leading-snug font-semibold text-emerald-900"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <span>{infoMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="h-12 w-full cursor-pointer rounded-xl bg-[#0A1642] text-[15px] font-bold text-white shadow-sm transition-colors hover:bg-[#13286E] focus-visible:ring-2 focus-visible:ring-[#0A1642] focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busy ? 'Enviando...' : 'Enviar link de recuperação'}
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setInfoMsg(null);
                        setMode('login');
                      }}
                      className="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-[#0A1642] underline decoration-[#0A1642]/30 underline-offset-4 hover:decoration-[#0A1642]"
                    >
                      Voltar para Entrar
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="px-6 py-5 text-center text-xs text-slate-500">
        SOUSA Sphere · Identidade oficial · Acesso gratuito
      </footer>
    </div>
  );
};
