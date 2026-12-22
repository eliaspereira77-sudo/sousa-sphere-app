import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Copy, MessageSquare, RotateCcw, Send, X } from 'lucide-react';
import { wolverineFetch } from '../lib/wolverineClient';
import { safeLocalGet, safeLocalSet } from '../lib/safeStorage';

interface GuideAction {
  label: string;
  target?: string;
  prompt?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  is_publishable?: boolean;
  guideActions?: GuideAction[];
}

interface SousaIAModalProps {
  open: boolean;
  onClose: () => void;
  userName?: string;
  userPhotoUrl?: string;
  persona?: 'sousa' | 'cronos';
  onUpdateUserPhoto?: (dataUrl: string) => void;
  onSendToFeed?: (text: string) => void;
  onSendToMessenger?: (text: string) => void;
  onShowOnScreen?: (target: string) => void;
}

const OFFICIAL_SOUSA_IA_AVATAR = `${import.meta.env.BASE_URL}assets/aistudio/foto_de_perfil_3aa38756.jpg`;
const CHAT_AVATAR_STORAGE_KEY = 'sousa_ia_chat_avatar_v1';
const BLOCKED_LEGACY_AVATAR_RE = /elias_sousa_ia_avatar\.(?:webp|jpg|png)/i;

function getLocalGreeting(userName?: string, persona: 'sousa' | 'cronos' = 'sousa'): string {
  const hour = new Date().getHours();
  const sal = hour >= 5 && hour < 12 ? 'Bom dia' : hour >= 12 && hour < 18 ? 'Boa tarde' : 'Boa noite';
  const first = (userName || '').trim().split(/\s+/)[0] || '';
  const call = first && !/^visitante$/i.test(first) ? `, ${first}` : '';
  if (persona === 'cronos') {
    return `${sal}${call}. Seja bem-vindo ao acervo histórico. Qual tema deseja explorar agora?`;
  }
  return `${sal}${call}. Seja muito bem-vindo! Em que posso servir hoje?`;
}

const GENTLE_PROMPTS = [
  'Palavra do Fundador',
  'Conhecer a plataforma passo a passo',
  'Criar anúncio gratuito nos Classificados',
  'Ver minhas métricas de anunciante',
];

const FOUNDER_LETTER_FULL = `Uma Palavra do Fundador

"Seja muito bem-vindo! Que alegria ter você aqui.

Eu sou Elias Pereira de Sousa (com S). Nasci em Barra do Corda, no Maranhão, e cresci desde os quatro anos em Itinga do Pará, onde vivo e trabalho.

Sou gente da gente: passei pela fábrica, pela oficina mecânica, pelo balcão do comércio e hoje atuo na portaria e vigilância da EMEF Dionísio Lima, aqui em Itinga do Pará. Aos quase 50 anos, decidi estudar Análise e Desenvolvimento de Sistemas — uma caminhada de muita luta e dedicação, na qual registro minha profunda gratidão e menção honrosa à nossa gestora, Olga Dias Lima, pelo apoio e incentivo aos meus estudos e ao meu trabalho.

Criei o SOUSA Sphere para ser uma casa aberta, segura e acolhedora — onde qualquer pessoa, do trabalhador simples da nossa terra a um executivo ou autoridade de qualquer lugar do planeta, seja recebida com respeito, transparência e calor humano. Se precisar de ajuda, o SOUSA IA pega na sua mão e guia você passo a passo.

Sinta-se em casa!

Com gratidão e amizade,
Elias Pereira de Sousa
Fundador do Ecossistema SOUSA 2.0 & SOUSA Sphere"`;

function detectGuideAction(prompt: string): GuideAction | null {
  const q = prompt.trim();
  if (!/\b(como|onde|mostrar|abrir|acessar|ir\s+para|editar|configurar|trocar|mudar|criar|anunciar|impulsionar|ver\s+m[eé]tricas)\b/i.test(q)) {
    return null;
  }
  if (/\b(editar\s+perfil|meu\s+perfil|trocar\s+foto|mudar\s+bio)\b/i.test(q)) {
    return { label: 'Mostrar na tela', target: 'editar_perfil' };
  }
  if (/\b(configura[cç][oõ]es|privacidade|lgpd|seguran[cç]a)\b/i.test(q)) {
    return { label: 'Mostrar na tela', target: 'configuracoes_privacidade' };
  }
  if (/\b(messenger|mensagens|chat)\b/i.test(q)) {
    return { label: 'Mostrar na tela', target: 'sousa_messenger' };
  }
  if (/\b(criar\s+an[uú]ncio|anunciar|classificados|oferta\s+gratuita|vender)\b/i.test(q)) {
    return { label: 'Mostrar na tela', target: 'criar_anuncio_gratuito' };
  }
  if (/\b(impulsionar|turbinar|pix|mercado\s+pago|patrocinado|sousa\s+ads)\b/i.test(q)) {
    return { label: 'Mostrar na tela', target: 'impulsionar_pix' };
  }
  if (/\b(m[eé]tricas|cliques|impress[oõ]es|ctr|desempenho)\b/i.test(q)) {
    return { label: 'Mostrar na tela', target: 'metricas_anunciante' };
  }
  return null;
}

function drawCenteredSquareWebp(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  size = 320
): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível');
  const side = Math.min(srcW, srcH);
  const sx = Math.max(0, Math.round((srcW - side) / 2));
  const sy = Math.max(0, Math.round((srcH - side) * 0.18));
  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);
  const webp = canvas.toDataURL('image/webp', 0.86);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.86);
}

async function captureAvatarFromFile(file: File): Promise<string> {
  if (file.type.startsWith('video/')) {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      const objUrl = URL.createObjectURL(file);
      let settled = false;
      const cleanup = () => {
        URL.revokeObjectURL(objUrl);
        video.removeAttribute('src');
        video.load();
      };
      const fail = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Não foi possível capturar o frame deste vídeo.'));
      };
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.onloadedmetadata = () => {
        const target = Number.isFinite(video.duration) && video.duration > 1.4 ? 1.2 : 0.2;
        try {
          video.currentTime = target;
        } catch {
          video.currentTime = 0;
        }
      };
      video.onseeked = () => {
        if (settled) return;
        try {
          const w = video.videoWidth || 640;
          const h = video.videoHeight || 360;
          const dataUrl = drawCenteredSquareWebp(video, w, h, 320);
          settled = true;
          cleanup();
          resolve(dataUrl);
        } catch {
          fail();
        }
      };
      video.onerror = fail;
      video.src = objUrl;
    });
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const dataUrl = drawCenteredSquareWebp(
          img,
          img.naturalWidth || 320,
          img.naturalHeight || 320,
          320
        );
        URL.revokeObjectURL(objUrl);
        resolve(dataUrl);
      } catch {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Falha ao processar imagem.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('Não foi possível ler o arquivo de imagem.'));
    };
    img.src = objUrl;
  });
}

export const SousaIAModal: React.FC<SousaIAModalProps> = ({
  open,
  onClose,
  userName,
  userPhotoUrl,
  persona = 'sousa',
  onUpdateUserPhoto,
  onSendToFeed,
  onSendToMessenger,
  onShowOnScreen,
}) => {
  const assistantName = persona === 'cronos' ? 'Cronos IA' : 'SOUSA IA';
  const welcomeText = useMemo(() => getLocalGreeting(userName, persona), [userName, persona]);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'welcome-ia', role: 'assistant', text: welcomeText, is_publishable: false },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [capturingPhoto, setCapturingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);

  const resetConversation = () => {
    if (loading) return;
    setMessages([{ id: 'welcome-ia', role: 'assistant', text: welcomeText, is_publishable: false }]);
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setCopiedId(null);
    inputRef.current?.focus();
  };

  const copyReplyText = (id: string, text: string) => {
    try {
      void navigator.clipboard?.writeText(text).catch(() => {});
    } catch {
      // Clipboard indisponível em contexto restrito
    }
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  const effectiveAvatarSrc = useMemo(() => {
    const clean = (userPhotoUrl || '').trim();
    if (clean && !BLOCKED_LEGACY_AVATAR_RE.test(clean) && /^(https?:\/\/|data:image\/|\/)/i.test(clean)) {
      return clean;
    }
    const saved = safeLocalGet(CHAT_AVATAR_STORAGE_KEY).trim();
    if (saved && !BLOCKED_LEGACY_AVATAR_RE.test(saved) && /^(https?:\/\/|data:image\/|\/)/i.test(saved)) {
      return saved;
    }
    return OFFICIAL_SOUSA_IA_AVATAR;
  }, [userPhotoUrl]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [effectiveAvatarSrc]);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'welcome-ia'
        ? [{ id: 'welcome-ia', role: 'assistant', text: welcomeText, is_publishable: false }]
        : prev
    );
  }, [welcomeText]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handlePhotoFileChange = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    setCapturingPhoto(true);
    setErrorMsg(null);
    try {
      const dataUrl = await captureAvatarFromFile(file);
      safeLocalSet(CHAT_AVATAR_STORAGE_KEY, dataUrl);
      setAvatarFailed(false);
      onUpdateUserPhoto?.(dataUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível aplicar a imagem no chat agora.'
      );
    } finally {
      setCapturingPhoto(false);
    }
  };

  const sendPrompt = async (promptText: string | null | undefined, isRetry = false) => {
    const clean = typeof promptText === 'string' ? promptText.trim() : String(promptText ?? '').trim();
    if (!clean) {
      setErrorMsg('Digite uma mensagem antes de enviar para a SOUSA IA.');
      inputRef.current?.focus();
      return;
    }
    if (loading) return;

    setErrorMsg(null);
    setLastFailedPrompt(null);
    if (!isRetry) {
      const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: clean };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
    }

    const cleanFirstLocal = (userName || '').trim().split(/\s+/)[0] || '';
    const validFirstLocal = cleanFirstLocal && !/^visitante$/i.test(cleanFirstLocal) ? cleanFirstLocal : '';

    if (/\b(palavra\s+do\s+fundador|quem\s+criou|quem\s+[eé]\s+o\s+fundador)\b/i.test(clean)) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-founder-${Date.now()}`,
          role: 'assistant',
          text: `${validFirstLocal ? `${validFirstLocal}, que alegria compartilhar nossa carta com você!\n\n` : ''}${FOUNDER_LETTER_FULL}`,
          guideActions: [
            { label: 'Conhecer a plataforma passo a passo', prompt: 'Conhecer a plataforma passo a passo' },
            { label: 'Mostrar na tela', target: 'palavra_do_fundador' },
          ],
        },
      ]);
      return;
    }

    if (/\b(conhecer\s+a\s+plataforma|passo\s+a\s+passo|guiar)\b/i.test(clean)) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-tour-${Date.now()}`,
          role: 'assistant',
          text: `${validFirstLocal ? `Com carinho, ${validFirstLocal}! ` : ''}Vou pegar na sua mão e mostrar onde fica cada recurso na tela com destaque dourado. Escolha o que deseja ver agora:`,
          guideActions: [
            { label: 'Mostrar na tela: Editar Perfil', target: 'editar_perfil' },
            { label: 'Mostrar na tela: Configurações', target: 'configuracoes_privacidade' },
            { label: 'Mostrar na tela: Sousa Messenger', target: 'sousa_messenger' },
            { label: 'Mostrar na tela: Criar Anúncio Grátis', target: 'criar_anuncio_gratuito' },
            { label: 'Mostrar na tela: Impulsionar Pix / VIP', target: 'impulsionar_pix' },
            { label: 'Mostrar na tela: Painel de Métricas', target: 'metricas_anunciante' },
          ],
        },
      ]);
      return;
    }

    setLoading(true);

    try {
      const lang = (typeof document !== 'undefined' && document.documentElement.lang) || 'pt-BR';
      const isFounder = Boolean(userName && /elias/i.test(userName) && /sousa/i.test(userName));
      const sanitizedHistory = messages
        .filter((m) => m.id !== 'welcome-ia' && m.text.trim().length > 0)
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text.trim() }));
      const envCloudUrl = String(import.meta.env.VITE_SOUSA_IA_CLOUD_URL || '').trim();
      let iaEndpoint = '/api/sousa-ia/chat';
      if (envCloudUrl && /^https:\/\//i.test(envCloudUrl)) {
        try {
          const parsed = new URL(envCloudUrl);
          if (!/^(?:localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(parsed.hostname)) {
            iaEndpoint = parsed.toString();
          }
        } catch {
          iaEndpoint = '/api/sousa-ia/chat';
        }
      }
      const isGas = /^https:\/\/script\.google\.com\//i.test(iaEndpoint);
      const res = await wolverineFetch(iaEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': isGas ? 'text/plain;charset=utf-8' : 'application/json' },
        timeoutMs: 18_000,
        retries: 2,
        body: JSON.stringify({
          prompt: clean,
          persona,
          userName: userName || '',
          isFounder,
          lang,
          hour: new Date().getHours(),
          history: sanitizedHistory,
        }),
      });
      const rawText = await res.text();
      let data: { reply?: string; resposta?: string; text?: string; message?: string; output?: string; is_publishable?: boolean; error?: string } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        if (rawText.trim() && !/^<!doctype html|^<html/i.test(rawText.trim())) {
          data = { reply: rawText.trim().slice(0, 4000), is_publishable: false };
        }
      }
      if (!data.reply) {
        data.reply = data.resposta || data.text || data.message || data.output;
      }

      const cleanFirst = (userName || '').trim().split(/\s+/)[0] || '';
      const validFirst = cleanFirst && !/^visitante$/i.test(cleanFirst) ? cleanFirst : '';

      if (!res.ok || !data.reply) {
        const detail = typeof data.error === 'string' && data.error.trim() ? data.error.trim() : '';
        setLastFailedPrompt(clean);
        setErrorMsg(
          detail ||
            (validFirst
              ? `Peço desculpas, ${validFirst}; estou reorganizando nossa rota de atendimento. Tente novamente com um clique.`
              : `Peço desculpas; estou reorganizando nossa rota de atendimento. Tente novamente com um clique.`)
        );
        return;
      }

      const rawReply = String(data.reply);
      const matchedGuide = detectGuideAction(clean);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: rawReply,
          is_publishable: data.is_publishable === true,
          guideActions: matchedGuide ? [matchedGuide] : undefined,
        },
      ]);
    } catch {
      const cleanFirst = (userName || '').trim().split(/\s+/)[0] || '';
      const validFirst = cleanFirst && !/^visitante$/i.test(cleanFirst) ? cleanFirst : '';
      setLastFailedPrompt(clean);
      setErrorMsg(
        validFirst
          ? `Peço desculpas, ${validFirst}; estou reorganizando nossa rota de atendimento. Tente novamente com um clique.`
          : `Peço desculpas; estou reorganizando nossa rota de atendimento. Tente novamente com um clique.`
      );
    } finally {
      setLoading(false);
    }
  };

  const firstName = userName?.split(/\s+/)[0] || 'Você';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060E2B]/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sousa-ia-title"
    >
      <div className="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#DFC16A]/50 bg-white shadow-2xl">
        <input
          ref={mediaInputRef}
          type="file"
          accept="image/*,video/*"
          className="sr-only"
          onChange={(e) => {
            void handlePhotoFileChange(e);
          }}
        />
        <header className="flex items-center justify-between gap-3 border-b border-[#DFC16A]/70 bg-gradient-to-r from-[#0A1642] via-[#0E2056] to-[#0A1642] px-5 py-4 text-white">
          <div className="flex min-w-0 items-center gap-3.5">
            {effectiveAvatarSrc && !avatarFailed ? (
              <img
                src={effectiveAvatarSrc}
                alt={`Foto de perfil de ${firstName} na ${assistantName}`}
                referrerPolicy="no-referrer"
                decoding="async"
                onError={() => setAvatarFailed(true)}
                className="h-12 w-12 shrink-0 rounded-full border-2 border-[#FFD700] bg-[#142A6B] object-cover object-top shadow-sm"
              />
            ) : (
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#FFD700] bg-[#142A6B] text-sm font-semibold tracking-wider text-[#FFD700]"
                aria-hidden="true"
              >
                {persona === 'cronos' ? 'C' : 'S'}
              </span>
            )}
            <div className="min-w-0">
              <h2 id="sousa-ia-title" className="truncate text-base font-semibold tracking-tight text-white">
                {assistantName}
              </h2>
              <p className="truncate text-xs text-[#F5DE9B]">
                {persona === 'cronos'
                  ? 'Sousa 20 Cronos · Curadoria Histórica Verificada'
                  : 'SOUSA Sphere · Anfitriã & Co-Piloto Executiva'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {messages.length > 1 && (
              <button
                type="button"
                disabled={loading}
                onClick={resetConversation}
                title="Iniciar nova conversa"
                aria-label="Iniciar nova conversa"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/25 bg-white/10 px-2.5 text-[11px] font-semibold text-white transition-all duration-150 hover:bg-white/20 active:scale-[0.97] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#FFD700] whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#F5DE9B]" />
                <span className="hidden sm:inline">Nova</span>
              </button>
            )}
            <button
              type="button"
              disabled={capturingPhoto}
              onClick={() => mediaInputRef.current?.click()}
              title="Enviar foto ou capturar print de um vídeo para o chat SOUSA IA"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FFD700]/70 bg-white/10 px-2.5 text-[11px] font-semibold text-[#FFE994] transition-all duration-150 hover:-translate-y-0.5 hover:bg-white/20 active:scale-[0.97] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#FFD700] whitespace-nowrap"
            >
              <Camera className="h-3.5 w-3.5" />
              {capturingPhoto ? 'Capturando...' : 'Foto / Print'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#E5D7B0] transition-all duration-150 hover:bg-white/15 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-[#FFD700]"
              aria-label={`Fechar ${assistantName}`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto bg-[#FAFAF8] px-6 py-5">
          {messages.length <= 1 && (
            <div className="flex flex-wrap gap-2 pb-1">
              {GENTLE_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendPrompt(qp)}
                  className="rounded-lg border border-[#E5D7B0]/80 bg-white px-3 py-1.5 text-xs font-medium text-[#0A1642] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0A1642] hover:bg-[#FAF6EA] hover:shadow-xs active:scale-[0.97]"
                >
                  {qp}
                </button>
              ))}
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`mb-1 flex items-center gap-1.5 px-1 text-[11px] font-medium text-slate-500 ${
                  msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                {effectiveAvatarSrc && !avatarFailed ? (
                  <img
                    src={effectiveAvatarSrc}
                    alt={msg.role === 'assistant' ? assistantName : firstName}
                    referrerPolicy="no-referrer"
                    decoding="async"
                    className="h-5 w-5 rounded-full border border-[#FFD700] object-cover object-top"
                  />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0A1642] text-[10px] font-bold text-[#FFD700]">
                    {msg.role === 'assistant' ? 'S' : firstName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span>{msg.role === 'assistant' ? assistantName : firstName}</span>
              </div>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#0A1642] text-white'
                    : 'border border-[#E5D7B0]/70 bg-white text-[#0A1642]'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {msg.role === 'assistant' && msg.guideActions && msg.guideActions.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#F1E9D2] pt-2.5">
                    {msg.guideActions.map((act) => (
                      <button
                        key={act.label}
                        type="button"
                        onClick={() => {
                          if (act.prompt) {
                            void sendPrompt(act.prompt);
                          } else if (act.target && onShowOnScreen) {
                            onShowOnScreen(act.target);
                            onClose();
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#B58900] bg-[#FFD700] px-3 py-1.5 text-xs font-extrabold text-[#0A1642] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#F5CE00] active:scale-[0.97]"
                      >
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}

                {msg.role === 'assistant' && msg.is_publishable === true && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#F1E9D2] pt-2.5">
                    <button
                      type="button"
                      onClick={() => copyReplyText(msg.id, msg.text)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D7B0] bg-[#FAF6EA] px-3 py-1.5 text-xs font-semibold text-[#0A1642] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0A1642] active:scale-[0.97]"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="h-3 w-3 text-[#0A1642]" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copiar
                        </>
                      )}
                    </button>
                    {onSendToFeed && (
                      <button
                        type="button"
                        onClick={() => {
                          onSendToFeed(msg.text);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1642] px-3 py-1.5 text-xs font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#142A6B] active:scale-[0.97]"
                      >
                        <Send className="h-3 w-3 text-[#F5DE9B]" />
                        Usar no Feed
                      </button>
                    )}
                    {onSendToMessenger && (
                      <button
                        type="button"
                        onClick={() => {
                          onSendToMessenger(msg.text);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#0A1642]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#0A1642] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0A1642] hover:bg-[#FAF6EA] active:scale-[0.97]"
                      >
                        <MessageSquare className="h-3 w-3" />
                        Enviar ao Messenger
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#E5D7B0]/70 bg-white px-3.5 py-2 text-xs font-medium text-[#0A1642]" role="status" aria-live="polite">
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0A1642] animate-bounce motion-reduce:animate-none" />
                <span className="h-1.5 w-1.5 rounded-full bg-[#0A1642] animate-bounce [animation-delay:120ms] motion-reduce:animate-none" />
                <span className="h-1.5 w-1.5 rounded-full bg-[#0A1642] animate-bounce [animation-delay:240ms] motion-reduce:animate-none" />
              </span>
              <span>{assistantName} está digitando...</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FFD700] bg-[#FFFDF2] px-4 py-2.5 text-xs font-medium text-[#0A1642]"
            >
              <span>{errorMsg}</span>
              {lastFailedPrompt && !loading && (
                <button
                  type="button"
                  onClick={() => void sendPrompt(lastFailedPrompt, true)}
                  className="rounded-lg bg-[#0A1642] px-2.5 py-1 text-[11px] font-semibold text-[#FFD700] transition-colors hover:bg-[#142A6B]"
                >
                  Tentar novamente
                </button>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="border-t border-[#E9E4D8] bg-white px-5 py-3.5"
        >
          <div className="flex items-center gap-2.5">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              maxLength={1500}
              placeholder="Escreva sua mensagem..."
              className="h-11 flex-1 rounded-xl border border-slate-200 bg-[#FAFAF8] px-4 text-sm text-[#0A1642] placeholder:text-slate-400 transition-colors focus:border-[#0A1642] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#0A1642] px-4 text-xs font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#142A6B] hover:shadow-sm active:scale-[0.97] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#FFD700]"
            >
              <Send className="h-3.5 w-3.5 text-[#F5DE9B]" />
              Enviar
            </button>
          </div>
          <div className="mt-2 flex items-center justify-center gap-3 text-[11px] text-slate-400" data-ai-disclosure="regra-0800">
            <span>{assistantName} · Assistente de Inteligência Artificial SOUSA</span>
            {input.length > 1100 && (
              <span className="tabular-nums font-semibold text-[#0A1642]">
                {input.length}/1500
              </span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
