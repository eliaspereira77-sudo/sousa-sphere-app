import React, { useState } from 'react';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { LocalBackendItem } from '../types/audit';

interface LocalBackendMatrixProps {
  items: LocalBackendItem[];
  onJumpToLine: (fileId: string, line: number) => void;
}

const KIND_LABELS: Record<LocalBackendItem['kind'], string> = {
  local_storage: 'Armazenamento local',
  mock_data: 'Mock / memória',
  network_call: 'Chamada de rede',
  external_cdn: 'CDN externo',
  backend_sdk: 'Serviço / SDK externo',
};

const RISK_LABELS: Record<
  LocalBackendItem['regra0800Risk'],
  { label: string; className: string }
> = {
  seguro_local: { label: 'Local / Regra 0800 OK', className: 'text-emerald-700 font-medium' },
  atencao_offline: { label: 'Exige internet (CDN)', className: 'text-amber-700 font-medium' },
  pressupoe_backend: {
    label: 'Pressupõe backend/serviço',
    className: 'text-red-700 font-semibold',
  },
};

export const LocalBackendMatrix: React.FC<LocalBackendMatrixProps> = ({
  items,
  onJumpToLine,
}) => {
  const [filter, setFilter] = useState<'all' | LocalBackendItem['regra0800Risk']>('all');

  const filtered =
    filter === 'all' ? items : items.filter((item) => item.regra0800Risk === filter);

  const localCount = items.filter((i) => i.regra0800Risk === 'seguro_local').length;
  const cdnCount = items.filter((i) => i.regra0800Risk === 'atencao_offline').length;
  const backendCount = items.filter((i) => i.regra0800Risk === 'pressupoe_backend').length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#0A1642]">
          Simulação local vs. backend real (Regra 0800)
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Inventário factual de onde o código usa estado em memória ou navegador versus pontos que pressupõem servidor externo, internet ou serviços terceiros.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Persistência local e mocks</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {localCount}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Compatíveis com execução standalone e custo zero.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Assets externos (CDN)</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {cdnCount}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Gratuitos, mas podem falhar se o arquivo for aberto sem internet.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Chamadas de rede / backend</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-red-700 tabular-nums">
            {backendCount}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Alertas de código que pressupõe servidor ou serviço conectado.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        {(
          [
            { id: 'all', label: `Todos (${items.length})` },
            { id: 'pressupoe_backend', label: `Backend (${backendCount})` },
            { id: 'atencao_offline', label: `CDN (${cdnCount})` },
            { id: 'seguro_local', label: `Local (${localCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
              filter === tab.id
                ? 'bg-white text-[#0A1642] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            Nenhuma referência nesta categoria
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Os arquivos analisados não apresentaram ocorrências correspondentes a este filtro.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">Localização</th>
                <th className="px-4 py-3 font-semibold">Tipo</th>
                <th className="px-4 py-3 font-semibold">Detalhe encontrado</th>
                <th className="px-4 py-3 font-semibold">Status Regra 0800</th>
                <th className="px-4 py-3 text-right font-semibold">Código</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((item) => {
                const risk = RISK_LABELS[item.regra0800Risk];
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-slate-800 whitespace-nowrap tabular-nums">
                      {item.fileName}:{item.line}
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {KIND_LABELS[item.kind]}
                    </td>
                    <td className="px-4 py-3 max-w-md">
                      <div className="font-medium text-slate-900">{item.label}</div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                        {item.excerpt}
                      </div>
                      <div className="mt-1 text-slate-600">{item.note}</div>
                    </td>
                    <td className={`px-4 py-3 whitespace-nowrap ${risk.className}`}>
                      {risk.label}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onJumpToLine(item.fileId, item.line)}
                        className="inline-flex items-center gap-1 font-medium text-[#0A1642] hover:underline"
                      >
                        Abrir
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
