import { Cpu, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import type {
  FilterOptionsPayload,
  GradeFilter,
  MonthFilter,
  ProgramFilters,
  SubjectFilter,
} from '../shared/types';

interface FilterToolbarProps {
  options: FilterOptionsPayload | null;
  filters: ProgramFilters;
  onChange: (next: ProgramFilters) => void;
  onReset: () => void;
  useAi: boolean;
  onToggleAi: (useAi: boolean) => void;
  hideProgramFilters?: boolean;
}

export function FilterToolbar({
  options,
  filters,
  onChange,
  onReset,
  useAi,
  onToggleAi,
  hideProgramFilters = false,
}: FilterToolbarProps) {
  const availableBlocks =
    !options
      ? []
      : filters.district === 'ALL'
      ? options.allBlocks
      : options.blocksByDistrict[filters.district] || [];

  const hasNonDefaultFilters =
    filters.month !== '2025-09' ||
    filters.district !== 'ALL' ||
    filters.block !== 'ALL' ||
    filters.grade !== 'ALL' ||
    filters.subject !== 'ALL';

  return (
    <div className="bg-amber-50/40 border-b border-stone-200 no-print">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        {!hideProgramFilters ? (
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500 mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-700" />
              Scope
            </span>

            {/* Month */}
            <select
              aria-label="Reporting Month"
              value={filters.month}
              onChange={(e) =>
                onChange({ ...filters, month: e.target.value as MonthFilter })
              }
              className="h-9 px-2.5 text-sm bg-white border border-stone-300 rounded-md text-stone-900 focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
            >
              <option value="2025-09">September 2025</option>
              <option value="2025-08">August 2025</option>
              <option value="2025-07">July 2025</option>
              <option value="ALL">All Months (Jul–Sep)</option>
            </select>

            {/* District */}
            <select
              aria-label="District"
              value={filters.district}
              onChange={(e) =>
                onChange({
                  ...filters,
                  district: e.target.value,
                  block: 'ALL',
                })
              }
              className="h-9 px-2.5 text-sm bg-white border border-stone-300 rounded-md text-stone-900 focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
            >
              <option value="ALL">All Districts ({options?.districts.length ?? 0})</option>
              {options?.districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            {/* Block */}
            <select
              aria-label="Block"
              value={filters.block}
              onChange={(e) => onChange({ ...filters, block: e.target.value })}
              className="h-9 px-2.5 text-sm bg-white border border-stone-300 rounded-md text-stone-900 focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40 max-w-[210px]"
            >
              <option value="ALL">
                All Blocks ({availableBlocks.length})
              </option>
              {availableBlocks.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            {/* Grade */}
            <select
              aria-label="Grade"
              value={filters.grade}
              onChange={(e) =>
                onChange({ ...filters, grade: e.target.value as GradeFilter })
              }
              className="h-9 px-2.5 text-sm bg-white border border-stone-300 rounded-md text-stone-900 focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
            >
              <option value="ALL">All Grades (6–8)</option>
              <option value="Class 6">Class 6</option>
              <option value="Class 7">Class 7</option>
              <option value="Class 8">Class 8</option>
            </select>

            {/* Subject */}
            <select
              aria-label="Subject"
              value={filters.subject}
              onChange={(e) =>
                onChange({
                  ...filters,
                  subject: e.target.value as SubjectFilter,
                })
              }
              className="h-9 px-2.5 text-sm bg-white border border-stone-300 rounded-md text-stone-900 focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
            >
              <option value="ALL">All Subjects</option>
              <option value="Math and Science">Math &amp; Science (Both)</option>
              <option value="Science">Science</option>
              <option value="Math">Math</option>
            </select>

            {hasNonDefaultFilters && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-medium text-stone-600 hover:text-stone-950 hover:bg-brand-yellow-soft rounded-md transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-yellow"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        ) : (
          <div className="text-xs text-stone-600">
            Grant Reporting Workspace · Metrics &amp; risks are computed deterministically from verified CSV schedules
          </div>
        )}

        {/* Narrative Engine Mode Control (explicitly shows AI Off / On capability) */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-medium text-stone-500 hidden md:inline">
            Narrative Engine:
          </span>
          <div
            role="group"
            aria-label="Narrative Generation Mode"
            className="inline-flex border border-stone-300 rounded-md overflow-hidden bg-white"
          >
            <button
              type="button"
              onClick={() => onToggleAi(false)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-yellow ${
                !useAi
                  ? 'bg-stone-900 text-brand-yellow'
                  : 'text-stone-600 hover:text-stone-950'
              }`}
              title="All dashboards, risks, and report drafts run 100% deterministically without calling AI"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Deterministic (AI Off)</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleAi(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stone-900 ${
                useAi
                  ? 'bg-brand-yellow text-stone-950'
                  : 'text-stone-600 hover:text-stone-950'
              }`}
              title="Synthesizes report prose from computed JSON fact packets using server-side Gemini"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Gemini Grounded</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
