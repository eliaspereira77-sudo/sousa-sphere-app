import React, { useState } from 'react';
import { Upload, ClipboardPaste, HardDriveDownload, FileCode2 } from 'lucide-react';

interface UploadWorkspaceProps {
  onFilesSelected: (fileList: FileList) => void;
  onPasteCode: (fileName: string, content: string) => void;
  hasExistingFiles: boolean;
}

export const UploadWorkspace: React.FC<UploadWorkspaceProps> = ({
  onFilesSelected,
  onPasteCode,
  hasExistingFiles,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteFileName, setPasteFileName] = useState('sousa_sphere_v2_1_local.html');
  const [pasteContent, setPasteContent] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  const handleSubmitPaste = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = pasteFileName.trim() || 'sousa_sphere_v2_1_local.html';
    if (!pasteContent.trim()) {
      setPasteError('Cole o código-fonte do arquivo antes de iniciar a auditoria.');
      return;
    }
    setPasteError(null);
    onPasteCode(trimmedName, pasteContent);
    setPasteContent('');
    setPasteMode(false);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {!hasExistingFiles && (
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-[#0D2F8E] sm:text-3xl text-balance">
            Auditoria técnica do projeto SOUSA Sphere
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
            Carregue <code className="font-mono text-xs text-[#0A1642]">sousa_sphere_v2_1_local.html</code> e arquivos CSS ou JavaScript associados para inspecionar duplicações, exposição de dados (LGPD/PII), integridade UTF-8/Mojibake, dependências locais sob a Regra 0800 e bloqueadores pré-commit.
          </p>
        </div>
      )}

      <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        <button
          type="button"
          onClick={() => setPasteMode(false)}
          className={`flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
            !pasteMode
              ? 'bg-white text-[#0A1642] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Upload className="h-3.5 w-3.5" />
          Enviar arquivos (.html, .css, .js)
        </button>
        <button
          type="button"
          onClick={() => setPasteMode(true)}
          className={`flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
            pasteMode
              ? 'bg-white text-[#0A1642] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardPaste className="h-3.5 w-3.5" />
          Colar código diretamente
        </button>
      </div>

      {!pasteMode ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-lg border border-dashed bg-white p-8 text-center transition-colors ${
            isDragging
              ? 'border-[#0A1642] bg-[#0A1642]/5'
              : 'border-slate-300 hover:border-slate-400'
          }`}
        >
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-[#FFD700] bg-gradient-to-br from-[#0E3399] to-[#1D58DB] text-[#FFE438]">
            <FileCode2 className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Arraste os arquivos do SOUSA Sphere para cá
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            Aceita múltiplos arquivos simultaneamente (<code className="font-mono text-xs">.html</code>, <code className="font-mono text-xs">.css</code>, <code className="font-mono text-xs">.js</code>, <code className="font-mono text-xs">.json</code>). Tudo é processado localmente no navegador sem envio para servidores externos.
          </p>
          <div className="mt-5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-gradient-to-r from-[#0E3399] to-[#1D58DB] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110 whitespace-nowrap">
              <Upload className="h-4 w-4 text-[#FFE438]" />
              Selecionar do computador
              <input
                type="file"
                multiple
                accept=".html,.htm,.css,.js,.mjs,.ts,.json,.txt"
                className="sr-only"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onFilesSelected(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
            </label>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmitPaste}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-6"
        >
          <div>
            <label
              htmlFor="paste-file-name"
              className="block text-xs font-medium text-slate-700"
            >
              Nome do arquivo
            </label>
            <input
              id="paste-file-name"
              type="text"
              value={pasteFileName}
              onChange={(e) => setPasteFileName(e.target.value)}
              placeholder="sousa_sphere_v2_1_local.html"
              className="mt-1.5 w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#0A1642] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="paste-code-area"
              className="block text-xs font-medium text-slate-700"
            >
              Código-fonte completo
            </label>
            <textarea
              id="paste-code-area"
              rows={11}
              value={pasteContent}
              onChange={(e) => {
                setPasteContent(e.target.value);
                if (pasteError) setPasteError(null);
              }}
              placeholder="Cole aqui o conteúdo de sousa_sphere_v2_1_local.html ou arquivo CSS/JS associado..."
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-slate-50/70 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-[#0A1642] focus:bg-white focus:outline-none"
            />
            {pasteError && (
              <p className="mt-1.5 text-xs font-medium text-red-700">{pasteError}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setPasteContent('');
                setPasteError(null);
              }}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Limpar campo
            </button>
            <button
              type="submit"
              className="rounded-md bg-gradient-to-r from-[#0E3399] to-[#1D58DB] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all whitespace-nowrap"
            >
              Executar auditoria
            </button>
          </div>
        </form>
      )}

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <HardDriveDownload className="mt-0.5 h-5 w-5 shrink-0 text-[#0A1642]" />
          <div className="space-y-1 text-sm">
            <h3 className="font-semibold text-slate-900">
              Arquivos na pasta &ldquo;SOUSA Sphere&rdquo; do Google Drive
            </h3>
            <p className="text-slate-600 leading-relaxed">
              Você pode baixar <code className="font-mono text-xs text-slate-800">sousa_sphere_v2_1_local.html</code> do Google Drive e arrastá-lo acima agora mesmo, ou confirmar o cartão de conexão do Google Drive no chat para habilitar a leitura direta da pasta sem sair do aplicativo.
            </p>
          </div>
        </div>
      </div>

      {!hasExistingFiles && (
        <div className="grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#0A1642]">01. Duplicações</div>
            <p className="text-xs leading-relaxed text-slate-600">
              IDs repetidos, funções JS redeclaradas, seletores/propriedades CSS redundantes e listeners em dobro.
            </p>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#0A1642]">02. LGPD e segurança</div>
            <p className="text-xs leading-relaxed text-slate-600">
              Chaves de API, tokens, CPF, telefones, e-mails reais, webhooks e pontos de risco em innerHTML/eval.
            </p>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#0A1642]">03. UTF-8 e Mojibake</div>
            <p className="text-xs leading-relaxed text-slate-600">
              Validação de meta charset nos primeiros 1024 bytes, BOM, lang pt-BR e detecção de acentos corrompidos.
            </p>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#0A1642]">04. Regra 0800 e pré-commit</div>
            <p className="text-xs leading-relaxed text-slate-600">
              Inventário de localStorage/mocks vs. chamadas de rede e separação entre bloqueadores e melhorias opcionais.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
