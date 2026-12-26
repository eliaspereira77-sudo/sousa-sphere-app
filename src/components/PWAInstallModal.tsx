import React, { useState } from 'react';
import { CheckCircle2, Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

interface PWAInstallModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  onTriggerNativeInstall: () => Promise<boolean>;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  open,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  isAndroid,
  onTriggerNativeInstall,
}) => {
  const [platformTab, setPlatformTab] = useState<'android' | 'ios' | 'apk'>(
    isIOS ? 'ios' : 'android'
  );
  const [installing, setInstalling] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!open) return null;

  const handleInstallClick = async () => {
    setInstalling(true);
    setStatusMessage(null);
    try {
      const accepted = await onTriggerNativeInstall();
      if (accepted) {
        setStatusMessage('SOUSA Sphere instalado com sucesso na tela inicial.');
      } else {
        setStatusMessage(
          'Prompt nativo não aceito ou indisponível neste navegador. Use os passos abaixo.'
        );
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1642]/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[#FFD700] bg-gradient-to-r from-[#09226B] via-[#143FA8] to-[#1D58DB] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-4 w-4 text-[#FFD700]" />
            <h2 id="pwa-install-title" className="text-sm font-bold tracking-tight">
              Instalar{' '}
              <span className="font-display bg-gradient-to-b from-[#FFFDF2] via-[#FFE84D] to-[#FFA800] bg-clip-text font-black tracking-[0.055em] uppercase text-transparent">
                SOUSA SPHERE
              </span>{' '}
              (Android &amp; iOS)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de instalação"
            className="rounded-md p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {isInstalled ? (
            <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <p className="font-semibold">Aplicativo já instalado</p>
                <p className="mt-0.5 text-xs text-emerald-800">
                  O SOUSA Sphere já está em execução no modo aplicativo independente (standalone).
                </p>
              </div>
            </div>
          ) : (
            <>
              <p className="text-xs leading-relaxed text-slate-600">
                Sob a <strong>Regra 0800</strong> (custo zero sem taxas de lojas), o SOUSA Sphere é
                um <strong>PWA instalável</strong> com ícone oficial na tela inicial e funcionamento
                em tela cheia no Android e no iOS.
              </p>

              <div className="mt-4 flex gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setPlatformTab('android')}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    platformTab === 'android'
                      ? 'bg-gradient-to-r from-[#0E3399] to-[#1D58DB] text-[#FFE438]'
                      : 'text-slate-600 hover:text-[#0D2F8E]'
                  }`}
                >
                  Android {isAndroid ? '(Este aparelho)' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setPlatformTab('ios')}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    platformTab === 'ios'
                      ? 'bg-gradient-to-r from-[#0E3399] to-[#1D58DB] text-[#FFE438]'
                      : 'text-slate-600 hover:text-[#0D2F8E]'
                  }`}
                >
                  iPhone / iPad (iOS)
                </button>
                <button
                  type="button"
                  onClick={() => setPlatformTab('apk')}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    platformTab === 'apk'
                      ? 'bg-gradient-to-r from-[#0E3399] to-[#1D58DB] text-[#FFE438]'
                      : 'text-slate-600 hover:text-[#0D2F8E]'
                  }`}
                >
                  Pacote APK / Loja
                </button>
              </div>

              {platformTab === 'android' && (
                <div className="mt-4 space-y-3 text-xs text-slate-700">
                  {(<>
                    <button
                      type="button"
                      disabled={installing}
                      onClick={() => void handleInstallClick()}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#C98200] bg-gradient-to-r from-[#FFE438] via-[#FFD700] to-[#F59E0B] px-4 py-2.5 text-sm font-extrabold text-[#061852] transition-all hover:brightness-105 disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      {installing ? 'Abrindo instalador...' : 'Instalar agora no Android / PC'}
                    </button>
                  {!isInstallable && (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                      <p className="font-semibold text-[#0A1642]">
                        Instalação direta no Android (Chrome / Edge):
                      </p>
                      <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-slate-600">
                        <li>
                          Abra o endereço do <strong>SOUSA Sphere</strong> no Google Chrome do
                          celular.
                        </li>
                        <li>
                          Toque no menu <strong>⋮</strong> (canto superior direito) e selecione{' '}
                          <strong>Instalar aplicativo</strong> ou{' '}
                          <strong>Adicionar à tela inicial</strong>.
                        </li>
                        <li>
                          Confirme em <strong>Instalar</strong>: o ícone oficial SOUSA 2.0 aparecerá
                          como app nativo.
                        </li>
                      </ol>
                    </div>
                  )}
                  </>)}
                </div>
              )}

              {platformTab === 'ios' && (
                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <p className="font-semibold text-[#0A1642]">
                    Instalação no iPhone e iPad (Safari):
                  </p>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-slate-600">
                    <li>
                      Abra o <strong>SOUSA Sphere</strong> no navegador <strong>Safari</strong>.
                    </li>
                    <li>
                      Toque no botão <strong>Compartilhar</strong> (ícone de quadrado com seta para
                      cima na barra inferior).
                    </li>
                    <li>
                      Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                    </li>
                    <li>
                      Toque em <strong>Adicionar</strong>: o app abrirá em tela cheia com o ícone
                      oficial <strong>SOUSA 2.0</strong>.
                    </li>
                  </ol>
                </div>
              )}

              {platformTab === 'apk' && (
                <div className="mt-4 space-y-2.5 rounded-lg border border-amber-200 bg-[#FFF8D6] p-3.5 text-xs text-[#0A1642]">
                  <p className="font-bold">
                    Sobre o binário .APK (Android) e .IPA (iOS):
                  </p>
                  <p className="leading-relaxed text-slate-700">
                    Este ambiente web gera o <strong>PWA instalável completo</strong> (manifesto,
                    service worker e ícones 180/192/512px prontos), mas não compila binários nativos
                    assinados (<code>.apk</code> / <code>.ipa</code>) diretamente no navegador.
                  </p>
                  <p className="leading-relaxed text-slate-700">
                    Assim que a URL pública de produção (<code>https://sousasphere.com</code>)
                    estiver no ar, você gera o <strong>.APK assinado em 2 minutos</strong> sem
                    reescrever código usando <strong>Bubblewrap (TWA)</strong> ou{' '}
                    <strong>PWABuilder</strong> apontando para o manifesto deste projeto:
                  </p>
                  <pre className="overflow-x-auto rounded bg-[#0A1642] p-2.5 font-mono text-[11px] text-[#FFD700]">
{`npx @bubblewrap/cli init --manifest https://sousasphere.com/manifest.webmanifest
npx @bubblewrap/cli build`}
                  </pre>
                </div>
              )}

              {statusMessage && (
                <p className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  {statusMessage}
                </p>
              )}
            </>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-[#0A1642] transition-colors hover:bg-slate-50"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border-2 border-[#FFD700] bg-gradient-to-r from-[#0E3399] to-[#1D58DB] px-3 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#FFD700]" />
      <span>Modo offline — exibindo cache local</span>
    </div>
  );
};
