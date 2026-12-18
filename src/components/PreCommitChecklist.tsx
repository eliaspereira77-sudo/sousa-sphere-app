import React, { useMemo, useState } from 'react';
import { Copy, Check, Download, ArrowUpRight } from 'lucide-react';
import { ProjectAuditReport } from '../types/audit';
import { buildMarkdownReport } from '../engine/auditor';

interface PreCommitChecklistProps {
  report: ProjectAuditReport;
  onJumpToLine: (fileId: string, line: number) => void;
}

export const PreCommitChecklist: React.FC<PreCommitChecklistProps> = ({
  report,
  onJumpToLine,
}) => {
  const [copied, setCopied] = useState(false);

  const markdown = useMemo(() => buildMarkdownReport(report), [report]);
  const blockers = report.findings.filter((f) => f.preCommitAction === 'bloquear');
  const reviews = report.findings.filter((f) => f.preCommitAction === 'revisar');
  const optionals = report.findings.filter((f) => f.preCommitAction === 'opcional');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'auditoria-sousa-sphere.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const readyToPush = blockers.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0A1642]">
            Impacto antes do commit / push
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Separação direta entre correções obrigatórias agora e melhorias opcionais.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Relatório copiado
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copiar Markdown
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-md bg-[#0A1642] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#122463] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#FFD700]" />
            Baixar .md
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="text-xs text-slate-500">Veredito pré-commit</div>
        <div
          className={`mt-1 text-base font-bold ${
            readyToPush ? 'text-emerald-700' : 'text-red-700'
          }`}
        >
          {readyToPush
            ? 'Liberado para commit/push sem bloqueadores críticos'
            : `Segurar commit/push: ${blockers.length} item(ns) crítico(s) para corrigir agora`}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
          <span>Críticos: {blockers.length}</span>
          <span aria-hidden="true">·</span>
          <span>Revisar: {reviews.length}</span>
          <span aria-hidden="true">·</span>
          <span>Opcionais: {optionals.length}</span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-red-700">
              Corrigir antes do commit/push ({blockers.length})
            </h3>
          </div>
          {blockers.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              Nenhum achado crítico detectado nos arquivos carregados.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {blockers.map((item) => (
                <li key={item.id} className="p-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {item.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => onJumpToLine(item.fileId, item.line)}
                      className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[#0A1642] hover:underline tabular-nums"
                    >
                      {item.fileName}:{item.line}
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-600">{item.suggestion}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Revisão recomendada e melhorias opcionais ({reviews.length + optionals.length})
            </h3>
          </div>
          {reviews.length + optionals.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              Nenhum item secundário ou opcional encontrado.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 max-h-[420px] overflow-y-auto">
              {[...reviews, ...optionals].map((item) => (
                <li key={item.id} className="p-4 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-slate-900">
                      <span
                        className={
                          item.preCommitAction === 'revisar'
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-500'
                        }
                      >
                        {item.preCommitAction === 'revisar' ? 'Revisar' : 'Opcional'}
                      </span>{' '}
                      · {item.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => onJumpToLine(item.fileId, item.line)}
                      className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[#0A1642] hover:underline tabular-nums"
                    >
                      {item.fileName}:{item.line}
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-600">{item.suggestion}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Prévia do relatório Markdown (pronto para PR ou documentação)
          </h3>
        </div>
        <pre className="max-h-96 overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
          {markdown}
        </pre>
      </section>
    </div>
  );
};
