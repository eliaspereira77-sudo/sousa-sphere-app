import React, { useMemo, useState } from 'react';
import { Search, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { AuditCategory, AuditFinding, AuditSeverity } from '../types/audit';

interface FindingsListProps {
  title: string;
  subtitle: string;
  findings: AuditFinding[];
  fixedCategory?: AuditCategory;
  onJumpToLine: (fileId: string, line: number) => void;
}

const CATEGORY_LABELS: Record<AuditCategory, string> = {
  dna_shield: 'DNA e Blindagem',
  duplications: 'Duplicações',
  security: 'LGPD e segurança',
  encoding: 'UTF-8 e texto',
  local_vs_backend: 'Local vs. backend',
};

const SEVERITY_META: Record<
  AuditSeverity,
  { label: string; textClass: string }
> = {
  critical: {
    label: 'Crítico',
    textClass: 'text-red-700 font-semibold',
  },
  warning: {
    label: 'Atenção',
    textClass: 'text-amber-700 font-semibold',
  },
  optional: {
    label: 'Opcional',
    textClass: 'text-slate-600 font-medium',
  },
};

export const FindingsList: React.FC<FindingsListProps> = ({
  title,
  subtitle,
  findings,
  fixedCategory,
  onJumpToLine,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | AuditSeverity>('all');
  const [query, setQuery] = useState('');

  const scopedFindings = useMemo(() => {
    return findings.filter((f) => {
      if (fixedCategory && f.category !== fixedCategory) return false;
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          f.title.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q) ||
          f.fileName.toLowerCase().includes(q) ||
          f.ruleCode.toLowerCase().includes(q) ||
          (f.symbol?.toLowerCase().includes(q) ?? false) ||
          f.rootReport.whereItBreaks.toLowerCase().includes(q) ||
          f.rootReport.founderAction.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [findings, fixedCategory, severityFilter, query]);

  const countsInScope = useMemo(() => {
    const base = fixedCategory
      ? findings.filter((f) => f.category === fixedCategory)
      : findings;
    return {
      all: base.length,
      critical: base.filter((f) => f.severity === 'critical').length,
      warning: base.filter((f) => f.severity === 'warning').length,
      optional: base.filter((f) => f.severity === 'optional').length,
    };
  }, [findings, fixedCategory]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#0A1642]">{title}</h2>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
          {(
            [
              { id: 'all', label: `Todos (${countsInScope.all})` },
              { id: 'critical', label: `Críticos (${countsInScope.critical})` },
              { id: 'warning', label: `Atenção (${countsInScope.warning})` },
              { id: 'optional', label: `Opcionais (${countsInScope.optional})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSeverityFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                severityFilter === tab.id
                  ? 'bg-white text-[#0A1642] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por regra, tabela, ID ou linha..."
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0A1642] focus:outline-none"
          />
        </div>
      </div>

      {scopedFindings.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            Nenhum achado neste recorte
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {countsInScope.all === 0
              ? 'Nenhuma ocorrência detectada para este critério nos arquivos analisados.'
              : 'Tente limpar a busca ou alternar o filtro de severidade acima.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {scopedFindings.map((finding) => {
            const sev = SEVERITY_META[finding.severity];
            return (
              <article key={finding.id} className="p-5 transition-colors hover:bg-slate-50/70">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span className={sev.textClass}>{sev.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-700">{finding.ruleCode}</span>
                      {!fixedCategory && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{CATEGORY_LABELS[finding.category]}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {finding.fileName}:{finding.line}
                        {finding.relatedLines && finding.relatedLines.length > 0
                          ? ` (+${finding.relatedLines.length} ocorr.)`
                          : ''}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900">{finding.title}</h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => onJumpToLine(finding.fileId, finding.line)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0A1642] transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    Ver linha {finding.line}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {finding.excerpt && (
                  <pre className="mt-3 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800">
                    <code>{finding.excerpt}</code>
                  </pre>
                )}

                <dl className="mt-3.5 grid gap-2 text-xs leading-relaxed text-slate-700">
                  <div>
                    <dt className="inline font-semibold text-[#0A1642]">
                      Onde vai quebrar na raiz:{' '}
                    </dt>
                    <dd className="inline font-mono text-slate-800">
                      {finding.rootReport.whereItBreaks}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-[#0A1642]">Por que vai quebrar: </dt>
                    <dd className="inline">{finding.rootReport.whyItBreaks}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-[#0A1642]">
                      Correção milimétrica na raiz:{' '}
                    </dt>
                    <dd className="inline">{finding.rootReport.rootFix}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-[#0A1642]">
                      Ação do Fundador (0,01%) e ferramenta:{' '}
                    </dt>
                    <dd className="inline">{finding.rootReport.founderAction}</dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
