import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, FileCode2, Search, X } from 'lucide-react';
import { AuditedFile } from '../types/audit';

export interface GlobalSearchMatch {
  fileId: string;
  fileName: string;
  extension: string;
  line: number;
  column: number;
  lineText: string;
  matchLength: number;
}

interface GroupedFileMatches {
  fileId: string;
  fileName: string;
  extension: string;
  totalInFile: number;
  matches: GlobalSearchMatch[];
}

interface GlobalFileSearchBarProps {
  files: AuditedFile[];
  query: string;
  onQueryChange: (next: string) => void;
  onSelectMatch: (fileId: string, line: number, term: string) => void;
  compact?: boolean;
}

const MAX_MATCHES_PER_FILE = 12;
const MAX_TOTAL_DISPLAY_FILES = 35;

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchRegex(
  query: string,
  caseSensitive: boolean,
  wholeWord: boolean,
  useRegex: boolean
): { regex: RegExp | null; error: string | null } {
  const trimmed = query.trim();
  if (!trimmed) return { regex: null, error: null };
  try {
    let pattern = useRegex ? trimmed : escapeRegex(trimmed);
    if (wholeWord) {
      pattern = `\\b(?:${pattern})\\b`;
    }
    const flags = caseSensitive ? 'g' : 'gi';
    return { regex: new RegExp(pattern, flags), error: null };
  } catch (err) {
    return {
      regex: null,
      error: err instanceof Error ? err.message : 'Expressão regular inválida.',
    };
  }
}

function renderSnippet(lineText: string, column: number, matchLength: number) {
  const safeStart = Math.max(0, column - 1);
  const safeLen = Math.max(1, matchLength);
  const windowStart = Math.max(0, safeStart - 38);
  const windowEnd = Math.min(lineText.length, safeStart + safeLen + 62);
  const prefixEllipsis = windowStart > 0 ? '…' : '';
  const suffixEllipsis = windowEnd < lineText.length ? '…' : '';

  const before = lineText.slice(windowStart, safeStart);
  const matched = lineText.slice(safeStart, safeStart + safeLen);
  const after = lineText.slice(safeStart + safeLen, windowEnd);

  return (
    <span className="truncate font-mono text-[11px] text-slate-700">
      {prefixEllipsis}
      {before}
      <mark className="rounded-xs bg-[#FFD700]/55 px-0.5 font-semibold text-[#0A1642]">
        {matched}
      </mark>
      {after}
      {suffixEllipsis}
    </span>
  );
}

export const GlobalFileSearchBar: React.FC<GlobalFileSearchBarProps> = ({
  files,
  query,
  onQueryChange,
  onSelectMatch,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [extFilter, setExtFilter] = useState<string>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const availableExtensions = useMemo(() => {
    const set = new Set<string>();
    for (const f of files) {
      if (f.extension) set.add(f.extension.toLowerCase());
    }
    return Array.from(set).sort();
  }, [files]);

  const searchResult = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return {
        groups: [] as GroupedFileMatches[],
        flatMatches: [] as GlobalSearchMatch[],
        totalOccurrences: 0,
        matchedFilesCount: 0,
        error: null as string | null,
      };
    }

    const { regex, error } = buildSearchRegex(trimmed, caseSensitive, wholeWord, useRegex);
    if (error || !regex) {
      return {
        groups: [] as GroupedFileMatches[],
        flatMatches: [] as GlobalSearchMatch[],
        totalOccurrences: 0,
        matchedFilesCount: 0,
        error,
      };
    }

    const groups: GroupedFileMatches[] = [];
    const flatMatches: GlobalSearchMatch[] = [];
    let totalOccurrences = 0;

    for (const file of files) {
      if (extFilter !== 'all' && file.extension.toLowerCase() !== extFilter) {
        continue;
      }

      const lines = file.content.replace(/^\uFEFF/, '').split(/\r?\n/);
      const fileMatches: GlobalSearchMatch[] = [];
      let fileTotal = 0;

      for (let i = 0; i < lines.length; i++) {
        const lineText = lines[i];
        regex.lastIndex = 0;
        let m: RegExpExecArray | null;
        let lineSafety = 0;

        while ((m = regex.exec(lineText)) !== null && lineSafety < 50) {
          lineSafety++;
          if (m[0].length === 0) {
            regex.lastIndex++;
            continue;
          }
          fileTotal++;
          totalOccurrences++;
          if (fileMatches.length < MAX_MATCHES_PER_FILE) {
            const entry: GlobalSearchMatch = {
              fileId: file.id,
              fileName: file.name,
              extension: file.extension,
              line: i + 1,
              column: m.index + 1,
              lineText,
              matchLength: m[0].length,
            };
            fileMatches.push(entry);
          }
        }
      }

      if (fileTotal > 0 && groups.length < MAX_TOTAL_DISPLAY_FILES) {
        groups.push({
          fileId: file.id,
          fileName: file.name,
          extension: file.extension,
          totalInFile: fileTotal,
          matches: fileMatches,
        });
        for (const item of fileMatches) {
          flatMatches.push(item);
        }
      }
    }

    return {
      groups,
      flatMatches,
      totalOccurrences,
      matchedFilesCount: groups.length,
      error: null,
    };
  }, [files, query, caseSensitive, wholeWord, useRegex, extFilter]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, caseSensitive, wholeWord, useRegex, extFilter]);

  useEffect(() => {
    const handleKeyDown = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      } else if (ev.key === 'Escape' && open) {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  useEffect(() => {
    const handleClickOutside = (ev: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectItem = (item: GlobalSearchMatch) => {
    setOpen(false);
    onSelectMatch(item.fileId, item.line, query.trim());
  };

  const handleInputKeyDown = (ev: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && query.trim()) {
      setOpen(true);
    }
    if (searchResult.flatMatches.length === 0) return;
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      setActiveIndex((prev) => (prev + 1) % searchResult.flatMatches.length);
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + searchResult.flatMatches.length) % searchResult.flatMatches.length
      );
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const target = searchResult.flatMatches[activeIndex] ?? searchResult.flatMatches[0];
      if (target) handleSelectItem(target);
    }
  };

  let runningFlatIndex = -1;

  return (
    <div ref={containerRef} className={`relative w-full ${compact ? 'max-w-xl' : 'max-w-lg'}`}>
      <div
        className={`flex items-center gap-1.5 rounded-md border bg-slate-50 px-2.5 transition-colors focus-within:border-[#0A1642] focus-within:bg-white ${
          open ? 'border-[#0A1642] bg-white shadow-xs' : 'border-slate-300'
        } ${compact ? 'h-8' : 'h-9'}`}
      >
        <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          aria-label="Pesquisar termo em todos os arquivos carregados simultaneamente"
          placeholder={`Pesquisar em ${files.length} arquivos carregados... (Ctrl+K)`}
          className="min-w-0 flex-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />

        {query && (
          <button
            type="button"
            onClick={() => {
              onQueryChange('');
              inputRef.current?.focus();
            }}
            aria-label="Limpar busca global"
            className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        <div className="hidden items-center gap-0.5 border-l border-slate-200 pl-1.5 sm:flex">
          <button
            type="button"
            onClick={() => setCaseSensitive((v) => !v)}
            title="Diferenciar maiúsculas e minúsculas"
            aria-pressed={caseSensitive}
            className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap ${
              caseSensitive
                ? 'bg-[#0A1642] text-[#FFD700]'
                : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            Aa
          </button>
          <button
            type="button"
            onClick={() => setWholeWord((v) => !v)}
            title="Palavra inteira"
            aria-pressed={wholeWord}
            className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap ${
              wholeWord
                ? 'bg-[#0A1642] text-[#FFD700]'
                : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            \b
          </button>
          <button
            type="button"
            onClick={() => setUseRegex((v) => !v)}
            title="Usar expressão regular (Regex)"
            aria-pressed={useRegex}
            className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap ${
              useRegex
                ? 'bg-[#0A1642] text-[#FFD700]'
                : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            .*
          </button>
        </div>
      </div>

      {open && query.trim().length > 0 && (
        <div
          role="region"
          aria-label="Resultados da pesquisa global em arquivos"
          className="absolute right-0 left-0 z-50 mt-1.5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 text-slate-600 tabular-nums">
              {searchResult.error ? (
                <span className="font-medium text-red-700">Regex inválida: {searchResult.error}</span>
              ) : (
                <>
                  <span className="font-semibold text-[#0A1642]">
                    {searchResult.totalOccurrences} ocorrência(s)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {searchResult.matchedFilesCount} de {files.length} arquivo(s)
                  </span>
                </>
              )}
            </div>

            {availableExtensions.length > 1 && (
              <div className="flex items-center gap-1" role="group" aria-label="Filtrar por extensão">
                <button
                  type="button"
                  onClick={() => setExtFilter('all')}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    extFilter === 'all'
                      ? 'bg-[#0A1642] text-white'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  Todos
                </button>
                {availableExtensions.map((ext) => (
                  <button
                    key={ext}
                    type="button"
                    onClick={() => setExtFilter(ext)}
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium uppercase transition-colors whitespace-nowrap ${
                      extFilter === ext
                        ? 'bg-[#0A1642] text-white'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    .{ext}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!searchResult.error && searchResult.groups.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-slate-500">
              Nenhuma ocorrência encontrada para{' '}
              <span className="font-mono font-semibold text-slate-800">&ldquo;{query.trim()}&rdquo;</span>{' '}
              nos arquivos carregados.
            </div>
          ) : (
            <div className="max-h-[60vh] divide-y divide-slate-200 overflow-y-auto">
              {searchResult.groups.map((group) => (
                <div key={group.fileId} className="bg-white">
                  <div className="flex items-center justify-between gap-2 bg-slate-50/80 px-3 py-1.5 text-xs">
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-mono font-semibold text-[#0A1642]">
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#0A1642]" aria-hidden="true" />
                      <span className="truncate">{group.fileName}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                      {group.totalInFile} ocorrência(s)
                      {group.totalInFile > group.matches.length
                        ? ` (exibindo ${group.matches.length})`
                        : ''}
                    </span>
                  </div>

                  <ul className="divide-y divide-slate-100">
                    {group.matches.map((match) => {
                      runningFlatIndex++;
                      const currentIdx = runningFlatIndex;
                      const isActive = currentIdx === activeIndex;
                      return (
                        <li key={`${match.fileId}-${match.line}-${match.column}`}>
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIndex(currentIdx)}
                            onClick={() => handleSelectItem(match)}
                            className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors ${
                              isActive ? 'bg-[#FFF8D6]/75' : 'hover:bg-slate-50'
                            }`}
                          >
                            <span className="w-12 shrink-0 font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                              L{match.line}
                            </span>
                            {renderSnippet(match.lineText, match.column, match.matchLength)}
                            <ChevronRight
                              className="ml-auto h-3.5 w-3.5 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500">
            <span>Clique em um resultado para abrir direto na linha no Código-fonte</span>
            <span className="hidden font-mono sm:inline">↑↓ navegar · Enter abrir · Esc fechar</span>
          </div>
        </div>
      )}
    </div>
  );
};
