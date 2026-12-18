import React, { useEffect, useMemo, useRef } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { AuditedFile, AuditFinding } from '../types/audit';

interface SourceInspectorProps {
  files: AuditedFile[];
  selectedFileId: string | null;
  highlightedLine: number | null;
  searchHighlightTerm?: string;
  findings: AuditFinding[];
  onSelectFile: (fileId: string) => void;
  onSelectLine: (line: number) => void;
  onClearSearchHighlight?: () => void;
}

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderLineWithHighlight(lineText: string, term: string) {
  const cleanTerm = term.trim();
  if (!cleanTerm) return lineText || ' ';
  const regex = new RegExp(`(${escapeRegExp(cleanTerm)})`, 'gi');
  const parts = lineText.split(regex);
  if (parts.length <= 1) return lineText || ' ';
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded-xs bg-[#FFD700]/65 px-0.5 font-semibold text-[#0A1642]">
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export const SourceInspector: React.FC<SourceInspectorProps> = ({
  files,
  selectedFileId,
  highlightedLine,
  searchHighlightTerm = '',
  findings,
  onSelectFile,
  onSelectLine,
  onClearSearchHighlight,
}) => {
  const activeFile = files.find((f) => f.id === selectedFileId) ?? files[0] ?? null;
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const lines = useMemo(() => {
    if (!activeFile) return [];
    return activeFile.content.replace(/^\uFEFF/, '').split(/\r?\n/);
  }, [activeFile]);

  const matchingLines = useMemo(() => {
    const clean = searchHighlightTerm.trim().toLowerCase();
    if (!clean) return [] as number[];
    const nums: number[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(clean)) {
        nums.push(i + 1);
      }
    }
    return nums;
  }, [lines, searchHighlightTerm]);

  const findingsByLine = useMemo(() => {
    const map = new Map<number, AuditFinding[]>();
    if (!activeFile) return map;
    for (const f of findings) {
      if (f.fileId !== activeFile.id) continue;
      const list = map.get(f.line) ?? [];
      list.push(f);
      map.set(f.line, list);
    }
    return map;
  }, [activeFile, findings]);

  useEffect(() => {
    if (highlightedLine) {
      const el = lineRefs.current.get(highlightedLine);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [highlightedLine, activeFile?.id]);

  if (!activeFile) return null;

  const selectedLineFindings = highlightedLine
    ? findingsByLine.get(highlightedLine) ?? []
    : [];

  const currentMatchPosition =
    highlightedLine && matchingLines.length > 0 ? matchingLines.indexOf(highlightedLine) : -1;

  const jumpRelativeMatch = (delta: number) => {
    if (matchingLines.length === 0) return;
    const base = currentMatchPosition >= 0 ? currentMatchPosition : delta > 0 ? -1 : 0;
    const nextIdx = (base + delta + matchingLines.length) % matchingLines.length;
    onSelectLine(matchingLines[nextIdx]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0A1642]">
            Inspeção de código-fonte
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-600 tabular-nums">
            <span className="font-mono font-medium text-slate-900">{activeFile.name}</span>
            <span aria-hidden="true">·</span>
            <span>{lines.length} linhas</span>
            <span aria-hidden="true">·</span>
            <span>{(activeFile.size / 1024).toFixed(1)} KB</span>
            <span aria-hidden="true">·</span>
            <span>EOL: {activeFile.lineEnding}</span>
            {activeFile.hasUtf8Bom && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-amber-700">UTF-8 BOM presente</span>
              </>
            )}
          </div>
        </div>

        {files.length > 1 && (
          <select
            value={activeFile.id}
            onChange={(e) => onSelectFile(e.target.value)}
            aria-label="Selecionar arquivo para inspecionar"
            className="rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0A1642] focus:outline-none"
          >
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {searchHighlightTerm.trim() && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#FFF8D6]/50 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 text-slate-700 tabular-nums">
            <span>
              Destaque da busca global:{' '}
              <strong className="font-mono text-[#0A1642]">
                &ldquo;{searchHighlightTerm.trim()}&rdquo;
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {matchingLines.length} linha(s) neste arquivo
              {currentMatchPosition >= 0 ? ` (${currentMatchPosition + 1}/${matchingLines.length})` : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {matchingLines.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => jumpRelativeMatch(-1)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-[#0A1642] hover:bg-slate-50"
                >
                  <ChevronUp className="h-3 w-3" />
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => jumpRelativeMatch(1)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-[#0A1642] hover:bg-slate-50"
                >
                  <ChevronDown className="h-3 w-3" />
                  Próximo
                </button>
              </>
            )}
            {onClearSearchHighlight && (
              <button
                type="button"
                onClick={onClearSearchHighlight}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                <X className="h-3 w-3" />
                Limpar
              </button>
            )}
          </div>
        </div>
      )}

      {selectedLineFindings.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
          <div className="text-xs font-semibold text-[#0A1642] tabular-nums">
            Achados na linha {highlightedLine} ({selectedLineFindings.length})
          </div>
          {selectedLineFindings.map((f) => (
            <div key={f.id} className="text-xs leading-relaxed text-slate-700">
              <span
                className={
                  f.severity === 'critical'
                    ? 'font-semibold text-red-700'
                    : f.severity === 'warning'
                      ? 'font-semibold text-amber-700'
                      : 'font-medium text-slate-600'
                }
              >
                [{f.ruleCode}] {f.title}:
              </span>{' '}
              {f.suggestion}
            </div>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="max-h-[68vh] overflow-auto font-mono text-xs leading-6">
          {lines.map((lineText, idx) => {
            const lineNum = idx + 1;
            const lineFindings = findingsByLine.get(lineNum);
            const hasCritical = lineFindings?.some((f) => f.severity === 'critical');
            const hasWarning = lineFindings?.some((f) => f.severity === 'warning');
            const isHighlighted = highlightedLine === lineNum;

            let rowBg = 'hover:bg-slate-50';
            if (isHighlighted) {
              rowBg = 'bg-[#FFD700]/25';
            } else if (hasCritical) {
              rowBg = 'bg-red-50/80 hover:bg-red-50';
            } else if (hasWarning) {
              rowBg = 'bg-amber-50/70 hover:bg-amber-50';
            }

            return (
              <div
                key={lineNum}
                ref={(el) => {
                  if (el) lineRefs.current.set(lineNum, el);
                  else lineRefs.current.delete(lineNum);
                }}
                onClick={() => onSelectLine(lineNum)}
                className={`flex cursor-pointer items-start border-b border-slate-100 px-3 ${rowBg}`}
              >
                <span className="w-12 shrink-0 select-none pr-3 text-right text-slate-400 tabular-nums">
                  {lineNum}
                </span>
                <span className="min-w-0 flex-1 whitespace-pre text-slate-800">
                  {renderLineWithHighlight(lineText, searchHighlightTerm)}
                </span>
                {lineFindings && lineFindings.length > 0 && (
                  <span
                    className={`ml-3 shrink-0 text-[11px] font-medium ${
                      hasCritical
                        ? 'text-red-700'
                        : hasWarning
                          ? 'text-amber-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {lineFindings.map((f) => f.ruleCode).join(', ')}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
