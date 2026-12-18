import React from 'react';
import {
  FileCode2,
  FolderPlus,
  Layers,
  ShieldAlert,
  FileType2,
  HardDrive,
  GitCommitHorizontal,
  Code2,
  Trash2,
  X,
  Globe,
  ShieldCheck,
} from 'lucide-react';
import { ActiveView, AuditedFile, ProjectAuditReport } from '../types/audit';
import { SousaEmblem } from './SousaEmblem';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  files: AuditedFile[];
  selectedFileId: string | null;
  onSelectFile: (fileId: string) => void;
  onRemoveFile: (fileId: string) => void;
  onClearAll: () => void;
  onTriggerUpload: () => void;
  report: ProjectAuditReport | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  files,
  selectedFileId,
  onSelectFile,
  onRemoveFile,
  onClearAll,
  onTriggerUpload,
  report,
  mobileOpen,
  onCloseMobile,
}) => {
  const navItems: Array<{
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'preview', label: 'SOUSA Sphere (Ao vivo)', icon: Globe },
    { id: 'overview', label: 'Resumo da auditoria', icon: Layers },
    {
      id: 'dna_shield',
      label: 'DNA e Blindagem',
      icon: ShieldCheck,
      count: report?.counts.byCategory.dna_shield,
    },
    {
      id: 'duplications',
      label: 'Duplicações',
      icon: FileCode2,
      count: report?.counts.byCategory.duplications,
    },
    {
      id: 'security',
      label: 'LGPD e segurança',
      icon: ShieldAlert,
      count: report?.counts.byCategory.security,
    },
    {
      id: 'encoding',
      label: 'UTF-8 e texto',
      icon: FileType2,
      count: report?.counts.byCategory.encoding,
    },
    {
      id: 'local_vs_backend',
      label: 'Local vs. backend',
      icon: HardDrive,
      count: report?.localBackendItems.length,
    },
    {
      id: 'precommit',
      label: 'Checklist pré-commit',
      icon: GitCommitHorizontal,
      count: report?.counts.critical,
    },
    { id: 'source', label: 'Código-fonte', icon: Code2 },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#0A2678] via-[#1137A3] to-[#081F63] text-white">
      <div className="flex items-center justify-between border-b border-[#FFD700]/40 pl-2.5 pr-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <SousaEmblem size={44} className="shrink-0 drop-shadow-[0_0_10px_rgba(255,224,56,0.5)]" />
          <div className="min-w-0">
            <div className="font-display bg-gradient-to-b from-[#FFFFFF] via-[#FFE845] to-[#E58E00] bg-clip-text text-[18px] leading-tight font-black tracking-[0.065em] uppercase text-transparent [filter:drop-shadow(0_1px_0_#9E5E00)_drop-shadow(0_2px_0_#6B3C00)_drop-shadow(0_3px_0_#071952)_drop-shadow(0_4px_5px_rgba(3,10,36,0.85))] whitespace-nowrap truncate">
              SOUSA SPHERE
            </div>
            <div className="text-[11px] font-semibold text-[#FFE84D] whitespace-nowrap truncate">
              Ecossistema SOUSA 2.0
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Fechar menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="mb-2 px-2 text-xs font-medium text-slate-400">
          Pilares da auditoria
        </div>
        <nav className="space-y-1" aria-label="Navegação da auditoria">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            const disabled = files.length === 0 && item.id !== 'overview';
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  onSelectView(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border border-[#FFD700]/60 bg-gradient-to-r from-[#FFE01B]/25 to-[#F59E0B]/10 font-semibold text-[#FFE64D]'
                    : disabled
                      ? 'cursor-not-allowed text-blue-200/45'
                      : 'text-blue-50 hover:bg-white/12 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && files.length > 0 && (
                  <span
                    className={`ml-2 font-mono text-xs tabular-nums ${
                      isActive ? 'text-[#FFD700]' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-7 border-t border-white/10 pt-5">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-xs font-medium text-slate-400">
              Arquivos carregados ({files.length})
            </span>
            {files.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs text-slate-400 hover:text-white transition-colors"
              >
                Limpar
              </button>
            )}
          </div>

          {files.length === 0 ? (
            <p className="px-2 text-xs leading-relaxed text-slate-400">
              Nenhum arquivo carregado. Adicione sousa_sphere_v2_1_local.html ou arquivos CSS/JS para iniciar.
            </p>
          ) : (
            <ul className="space-y-1">
              {files.map((file) => {
                const isSelected = selectedFileId === file.id;
                return (
                  <li
                    key={file.id}
                    className={`group flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                      isSelected
                        ? 'bg-white/10 text-white'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectFile(file.id);
                        onSelectView('source');
                        onCloseMobile();
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      title={file.name}
                    >
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#FFD700]" />
                      <span className="truncate font-mono">{file.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFile(file.id)}
                      className="ml-2 rounded p-1 text-slate-400 opacity-70 hover:bg-white/10 hover:text-white hover:opacity-100"
                      aria-label={`Remover ${file.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <button
            type="button"
            onClick={() => {
              onTriggerUpload();
              onCloseMobile();
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-[#FFD700] bg-gradient-to-r from-[#FFE438] to-[#F59E0B] px-3 py-2 text-xs font-extrabold text-[#061852] shadow-sm transition-all hover:brightness-105 whitespace-nowrap"
          >
            <FolderPlus className="h-3.5 w-3.5 shrink-0" />
            Adicionar arquivos
          </button>
        </div>
      </div>

      <div className="border-t border-white/10 px-5 py-3.5 text-xs text-slate-400">
        Regra 0800 · Análise estática 100% local
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[264px] shrink-0 lg:block">{sidebarContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw]">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
};
