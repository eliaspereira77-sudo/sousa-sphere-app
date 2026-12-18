import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

export interface SousaDobValue {
  day: number;
  month: number; // 0..11
  year: number;
  iso: string;
  age: number;
  valid: boolean;
  reason: string;
}

interface SousaDobCalendarProps {
  day: number;
  month: number;
  year: number;
  onChange: (next: SousaDobValue) => void;
}

const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function evaluateDob(day: number, month: number, year: number): SousaDobValue {
  const maxDay = daysInMonth(year, month);
  const safeDay = Math.max(1, Math.min(day, maxDay));
  const birth = new Date(year, month, safeDay);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const dm = now.getMonth() - birth.getMonth();
  if (dm < 0 || (dm === 0 && now.getDate() < birth.getDate())) age -= 1;
  const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
  if (age < 13) {
    return {
      day: safeDay,
      month,
      year,
      iso,
      age,
      valid: false,
      reason: 'Bloqueado (SOUSA_GUARDIAN / ECA & LGPD): idade mínima de 13 anos completos.',
    };
  }
  if (age > 120) {
    return {
      day: safeDay,
      month,
      year,
      iso,
      age,
      valid: false,
      reason: 'Informe uma data de nascimento válida (até 120 anos).',
    };
  }
  return {
    day: safeDay,
    month,
    year,
    iso,
    age,
    valid: true,
    reason: `Idade validada: ${age} anos (ECA / LGPD OK).`,
  };
}

export const SousaDobCalendar: React.FC<SousaDobCalendarProps> = ({
  day,
  month,
  year,
  onChange,
}) => {
  const [gridOpen, setGridOpen] = useState(false);
  const currentYear = new Date().getFullYear();
  const minYear = currentYear - 120;
  const maxYear = currentYear;

  const maxDay = daysInMonth(year, month);
  const safeDay = Math.min(day, maxDay);
  const evaluation = useMemo(() => evaluateDob(safeDay, month, year), [safeDay, month, year]);

  const emit = (nextDay: number, nextMonth: number, nextYear: number) => {
    const clampedYear = Math.max(minYear, Math.min(maxYear, nextYear));
    const normalizedMonth = ((nextMonth % 12) + 12) % 12;
    const md = daysInMonth(clampedYear, normalizedMonth);
    const clampedDay = Math.max(1, Math.min(nextDay, md));
    onChange(evaluateDob(clampedDay, normalizedMonth, clampedYear));
  };

  const stepDay = (delta: number) => {
    const d = new Date(year, month, safeDay + delta);
    emit(d.getDate(), d.getMonth(), d.getFullYear());
  };

  const stepMonth = (delta: number) => {
    const total = year * 12 + month + delta;
    emit(safeDay, ((total % 12) + 12) % 12, Math.floor(total / 12));
  };

  const stepYear = (delta: number) => emit(safeDay, month, year + delta);

  const years = useMemo(
    () => Array.from({ length: maxYear - minYear + 1 }, (_, i) => maxYear - i),
    [maxYear, minYear]
  );
  const days = useMemo(() => Array.from({ length: maxDay }, (_, i) => i + 1), [maxDay]);
  const firstWeekday = new Date(year, month, 1).getDay();

  return (
    <div className="rounded-xl border-2 border-[#0A1642]/20 bg-white p-3">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A1642]">
          <Calendar className="h-4 w-4 text-[#C98A12]" />
          {`${String(safeDay).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${year}`}
        </span>
        <button
          type="button"
          onClick={() => setGridOpen((v) => !v)}
          className="min-h-[36px] rounded-lg border border-[#0A1642]/25 bg-[#F4F7FB] px-2.5 text-[11px] font-extrabold text-[#0A1642] hover:bg-[#E7EEF9]"
        >
          {gridOpen ? 'Ocultar grade do mês' : 'Ver grade do mês'}
        </button>
      </div>

      {/* Controles independentes DIA (< >), MÊS (< >) e ANO (< >) */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {/* DIA */}
        <div className="rounded-lg border border-[#0A1642]/15 bg-[#F8FAFD] p-2">
          <div className="mb-1 text-center text-[10px] font-extrabold tracking-wider text-[#0A1642] uppercase">
            Dia
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepDay(-1)}
              aria-label="Dia anterior"
              className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0A1642] text-[#FFD700] hover:bg-[#14296E]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <select
              aria-label="Selecionar dia"
              value={safeDay}
              onChange={(e) => emit(Number(e.target.value), month, year)}
              className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-1.5 text-center text-xs font-extrabold text-[#0A1642]"
            >
              {days.map((d) => (
                <option key={d} value={d}>
                  {String(d).padStart(2, '0')}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => stepDay(1)}
              aria-label="Próximo dia"
              className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0A1642] text-[#FFD700] hover:bg-[#14296E]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* MÊS */}
        <div className="rounded-lg border border-[#0A1642]/15 bg-[#F8FAFD] p-2">
          <div className="mb-1 text-center text-[10px] font-extrabold tracking-wider text-[#0A1642] uppercase">
            Mês
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="Mês anterior"
              className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0A1642] text-[#FFD700] hover:bg-[#14296E]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <select
              aria-label="Selecionar mês"
              value={month}
              onChange={(e) => emit(safeDay, Number(e.target.value), year)}
              className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-1 text-center text-xs font-extrabold text-[#0A1642]"
            >
              {MONTHS.map((m, idx) => (
                <option key={m} value={idx}>
                  {m.slice(0, 3)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="Próximo mês"
              className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0A1642] text-[#FFD700] hover:bg-[#14296E]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ANO */}
        <div className="rounded-lg border border-[#0A1642]/15 bg-[#F8FAFD] p-2">
          <div className="mb-1 text-center text-[10px] font-extrabold tracking-wider text-[#0A1642] uppercase">
            Ano
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepYear(-1)}
              aria-label="Ano anterior"
              className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0A1642] text-[#FFD700] hover:bg-[#14296E]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <select
              aria-label="Selecionar ano"
              value={year}
              onChange={(e) => emit(safeDay, month, Number(e.target.value))}
              className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-1 text-center text-xs font-extrabold text-[#0A1642]"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => stepYear(1)}
              aria-label="Próximo ano"
              className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0A1642] text-[#FFD700] hover:bg-[#14296E]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Saltos rápidos de década */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-slate-600">Salto rápido:</span>
        {[-10, -5, 5, 10].map((delta) => (
          <button
            key={delta}
            type="button"
            onClick={() => stepYear(delta)}
            className="min-h-[34px] rounded-md border border-[#D4AF37] bg-[#FFFDF2] px-2.5 text-[11px] font-extrabold text-[#0A1642] hover:bg-[#FFD700]/25"
          >
            {delta > 0 ? `+${delta}a` : `${delta}a`}
          </button>
        ))}
      </div>

      {gridOpen && (
        <div className="mt-2.5 grid grid-cols-7 gap-1 border-t border-slate-200 pt-2.5">
          {WEEKDAYS.map((w, idx) => (
            <div key={idx} className="text-center text-[10px] font-extrabold text-slate-500">
              {w}
            </div>
          ))}
          {Array.from({ length: firstWeekday }).map((_, i) => (
            <div key={`pad-${i}`} />
          ))}
          {days.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => emit(d, month, year)}
              className={`min-h-[36px] rounded-md text-xs font-extrabold transition ${
                d === safeDay
                  ? 'border border-[#FFD700] bg-[#0A1642] text-[#FFD700]'
                  : 'border border-slate-200 bg-white text-[#0A1642] hover:bg-[#EDF2FA]'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      )}

      <div
        className={`mt-2 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
          evaluation.valid
            ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
            : 'border border-red-200 bg-red-50 text-red-900'
        }`}
      >
        {evaluation.reason}
      </div>
    </div>
  );
};
