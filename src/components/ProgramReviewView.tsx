import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Database,
  Filter,
  Search,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchSchools, formatDeltaPp, formatPct } from '../lib/api';
import type {
  DashboardPayload,
  GeographyPerformance,
  ProgramFilters,
  SchoolListResponse,
} from '../shared/types';
import { getRiskBarClass, RiskIndicator } from './RiskBadge';

interface ProgramReviewViewProps {
  data: DashboardPayload | null;
  loading: boolean;
  filters: ProgramFilters;
  onDrillDown: (patch: Partial<ProgramFilters>) => void;
  onOpenReviewPrep: () => void;
}

function DeltaLabel({
  delta,
  prevLabel,
}: {
  delta: number | null;
  prevLabel: string | null;
}) {
  if (delta === null || !prevLabel) {
    return (
      <span className="text-xs text-slate-400 tabular-nums">
        Baseline period (no prior MoM)
      </span>
    );
  }
  const positive = delta >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs font-medium tabular-nums ${
        positive ? 'text-emerald-700' : 'text-red-700'
      }`}
    >
      {positive ? (
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>{formatDeltaPp(delta)}</span>
      <span className="text-slate-400 font-normal ml-0.5">vs {prevLabel}</span>
    </span>
  );
}

export function ProgramReviewView({
  data,
  loading,
  filters,
  onDrillDown,
  onOpenReviewPrep,
}: ProgramReviewViewProps) {
  const [geoLevel, setGeoLevel] = useState<'district' | 'block'>('district');
  const [geoSlice, setGeoSlice] = useState<'priority' | 'top' | 'all'>('priority');
  const [geoSearch, setGeoSearch] = useState('');

  // School audit drilldown state
  const [showSchoolAudit, setShowSchoolAudit] = useState(false);
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolRiskFilter, setSchoolRiskFilter] = useState('ALL');
  const [schoolPage, setSchoolPage] = useState(1);
  const [schoolList, setSchoolList] = useState<SchoolListResponse | null>(null);
  const [loadingSchools, setLoadingSchools] = useState(false);

  // Switch automatically to block view when a specific district is selected
  useEffect(() => {
    if (filters.district !== 'ALL') {
      setGeoLevel('block');
    }
  }, [filters.district]);

  useEffect(() => {
    setSchoolPage(1);
  }, [filters, schoolSearch, schoolRiskFilter]);

  useEffect(() => {
    if (!showSchoolAudit) return;
    let cancelled = false;
    setLoadingSchools(true);
    fetchSchools(filters, {
      search: schoolSearch,
      risk: schoolRiskFilter,
      page: schoolPage,
      pageSize: 15,
    })
      .then((res) => {
        if (!cancelled) setSchoolList(res);
      })
      .catch(() => {
        if (!cancelled) setSchoolList(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingSchools(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showSchoolAudit, filters, schoolSearch, schoolRiskFilter, schoolPage]);

  const displayedGeos = useMemo<GeographyPerformance[]>(() => {
    if (!data) return [];
    let list: GeographyPerformance[];
    if (geoLevel === 'district') {
      if (geoSlice === 'priority') list = data.priorityDistricts;
      else if (geoSlice === 'top') list = data.topDistricts;
      else list = data.districts;
    } else {
      if (geoSlice === 'priority') list = data.priorityBlocks;
      else if (geoSlice === 'top') list = data.topBlocks;
      else list = data.blocks;
    }

    if (geoSearch.trim().length > 0) {
      const q = geoSearch.trim().toLowerCase();
      const source = geoLevel === 'district' ? data.districts : data.blocks;
      return source.filter(
        (g) =>
          g.name.toLowerCase().includes(q) ||
          g.district.toLowerCase().includes(q)
      );
    }
    return list;
  }, [data, geoLevel, geoSlice, geoSearch]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-32 bg-white border border-slate-200 rounded-lg animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />
          <div className="lg:col-span-5 h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <p className="text-sm text-slate-600">Unable to load program dashboard metrics.</p>
      </div>
    );
  }

  const { kpis, movement, riskAssessment, schoolRiskDistribution } = data;
  const prevMonthShort = movement.previousMonth
    ? movement.previousMonth === '2025-08'
      ? 'Aug 2025'
      : 'Jul 2025'
    : null;

  return (
    <div className="space-y-6">
      {/* KPI Strip — Single-elevation 4-column hairline-divided grid */}
      <section
        aria-label="Key Program Indicators"
        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          {/* KPI 1: Participation */}
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                PBL Participation
              </span>
              <RiskIndicator
                level={riskAssessment.indicators[0].riskLevel}
                compact
              />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-3xl font-display font-bold text-slate-900 tabular-nums">
                {formatPct(kpis.participationRate)}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                {kpis.participatingSchools.toLocaleString()} /{' '}
                {kpis.totalSchools.toLocaleString()} schools
              </span>
            </div>
            <div className="mt-2.5">
              <DeltaLabel
                delta={movement.participationRateDeltaPp}
                prevLabel={prevMonthShort}
              />
            </div>
          </div>

          {/* KPI 2: Evidence Submission */}
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Evidence Submission
              </span>
              <RiskIndicator
                level={riskAssessment.indicators[1].riskLevel}
                compact
              />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-3xl font-display font-bold text-slate-900 tabular-nums">
                {formatPct(kpis.evidenceRate)}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                {kpis.evidenceSchools.toLocaleString()} /{' '}
                {kpis.totalSchools.toLocaleString()} schools
              </span>
            </div>
            <div className="mt-2.5">
              <DeltaLabel
                delta={movement.evidenceRateDeltaPp}
                prevLabel={prevMonthShort}
              />
            </div>
          </div>

          {/* KPI 3: Student Attendance */}
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                PBL Attendance Rate
              </span>
              <RiskIndicator
                level={riskAssessment.indicators[2].riskLevel}
                compact
              />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-3xl font-display font-bold text-slate-900 tabular-nums">
                {formatPct(kpis.attendanceRate)}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                {kpis.totalAttendance.toLocaleString()} att.
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <DeltaLabel
                delta={movement.attendanceRateDeltaPp}
                prevLabel={prevMonthShort}
              />
            </div>
          </div>

          {/* KPI 4: Enrollment & Deterministic Risk */}
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Scope Risk &amp; Enrollment
              </span>
              <RiskIndicator level={riskAssessment.overallRisk} compact />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-3xl font-display font-bold text-slate-900 tabular-nums">
                {kpis.totalEnrollment.toLocaleString()}
              </span>
              <span className="text-xs text-slate-500">enrolled</span>
            </div>
            <div className="mt-2.5 text-xs text-slate-600 tabular-nums flex flex-wrap items-center gap-x-2">
              <span className="text-emerald-700 font-medium">
                {schoolRiskDistribution.onTrack.toLocaleString()} On Track
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-amber-700 font-medium">
                {schoolRiskDistribution.behind.toLocaleString()} Behind
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-orange-700 font-medium">
                {schoolRiskDistribution.atRisk.toLocaleString()} At Risk
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-red-700 font-medium">
                {schoolRiskDistribution.critical.toLocaleString()} Critical
              </span>
            </div>
          </div>
        </div>

        {/* Formula Transparency Strip */}
        <div className="px-5 py-2.5 bg-amber-50/50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-700">
          <span>
            <strong className="font-semibold text-stone-900">Attendance Formula:</strong>{' '}
            {kpis.attendanceFormulaNote}
          </span>
          <span className="text-stone-500 tabular-nums">
            Thresholds: On Track ≥75% · Behind 60–74.9% · At Risk 35–59.9% · Critical &lt;35%
          </span>
        </div>
      </section>

      {/* Main Analytics Row: 3-Month Trend + Deterministic Risk Explanation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: 3-Month Trend Chart */}
        <section className="lg:col-span-7 bg-white border border-stone-200 rounded-lg p-5 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-bold text-stone-950">
                3-Month Implementation Trajectory
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                July to September 2025 progression across current geography, grade, and subject filters
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-stone-900 inline-block" />
                Participation
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-brand-yellow inline-block" />
                Evidence
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-orange-600 inline-block" />
                Attendance
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data.trends}
                margin={{ top: 10, right: 18, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="monthLabel"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    `${Number(value).toFixed(1)}%`,
                    String(name),
                  ]}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#e2e8f0',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={75}
                  stroke="#059669"
                  strokeDasharray="4 4"
                  label={{
                    value: 'On Track (75%)',
                    position: 'insideTopRight',
                    fill: '#059669',
                    fontSize: 10,
                  }}
                />
                <ReferenceLine
                  y={60}
                  stroke="#d97706"
                  strokeDasharray="3 3"
                  label={{
                    value: 'Behind (60%)',
                    position: 'insideBottomRight',
                    fill: '#d97706',
                    fontSize: 10,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="participationRate"
                  name="Participation %"
                  stroke="#1c1917"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#1c1917' }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="evidenceRate"
                  name="Evidence %"
                  stroke="#FBBF24"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#F59E0B' }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="attendanceRate"
                  name="Attendance %"
                  stroke="#ea580c"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#ea580c' }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Monthly Trend Table Summary */}
          <div className="mt-4 pt-4 border-t border-slate-100 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-500 border-b border-slate-100">
                  <th className="text-left font-medium pb-2">Month</th>
                  <th className="text-right font-medium pb-2">Schools</th>
                  <th className="text-right font-medium pb-2">Participation</th>
                  <th className="text-right font-medium pb-2">Evidence</th>
                  <th className="text-right font-medium pb-2">Attendance</th>
                  <th className="text-right font-medium pb-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {data.trends.map((t) => (
                  <tr
                    key={t.month}
                    className={
                      filters.month === t.month ? 'bg-slate-50 font-medium' : ''
                    }
                  >
                    <td className="py-2 text-slate-900">{t.monthLabel}</td>
                    <td className="py-2 text-right text-slate-600">
                      {t.participatingSchools.toLocaleString()} / {t.totalSchools.toLocaleString()}
                    </td>
                    <td className="py-2 text-right text-slate-900">
                      {t.participationRate.toFixed(1)}%
                    </td>
                    <td className="py-2 text-right text-slate-900">
                      {t.evidenceRate.toFixed(1)}%
                    </td>
                    <td className="py-2 text-right text-slate-900">
                      {t.attendanceRate.toFixed(1)}%
                    </td>
                    <td className="py-2 text-right">
                      <RiskIndicator level={t.overallRisk} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Deterministic Risk Explanation + Grade & Subject Breakdown */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Deterministic Risk &amp; Gap Diagnosis
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Code-based classification using worst-indicator threshold rule
                </p>
              </div>
              <RiskIndicator level={riskAssessment.overallRisk} />
            </div>

            <p className="mt-3 text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-md p-3">
              {riskAssessment.summaryExplanation}
            </p>

            {/* Indicator Breakdown Bars */}
            <div className="mt-4 space-y-3.5">
              {riskAssessment.indicators.map((ind) => (
                <div key={ind.indicator}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-800">
                      {ind.indicator}
                    </span>
                    <div className="flex items-center gap-2.5 tabular-nums">
                      <span className="font-mono font-semibold text-slate-900">
                        {formatPct(ind.rate)}
                      </span>
                      <RiskIndicator level={ind.riskLevel} compact />
                    </div>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-sm overflow-hidden relative">
                    <div
                      className={`h-full ${getRiskBarClass(ind.riskLevel)}`}
                      style={{ width: `${Math.min(100, Math.round(ind.rate * 100))}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-px bg-slate-800/40"
                      style={{ left: '75%' }}
                      title="75% On Track threshold"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{ind.explanation}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Grade & Subject Breakdown */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Attendance by Grade
              </h3>
              <div className="space-y-1.5 text-xs tabular-nums">
                {data.gradeBreakdown.map((g) => (
                  <button
                    key={g.grade}
                    type="button"
                    onClick={() =>
                      onDrillDown({
                        grade: filters.grade === g.grade ? 'ALL' : g.grade,
                      })
                    }
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow ${
                      filters.grade === g.grade
                        ? 'bg-brand-yellow-soft text-stone-950 font-semibold ring-1 ring-brand-yellow'
                        : 'hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <span>{g.grade}</span>
                    <span className="font-mono">{formatPct(g.attendanceRate)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                Attendance by Subject
              </h3>
              <div className="space-y-1.5 text-xs tabular-nums">
                {data.subjectBreakdown.map((s) => (
                  <button
                    key={s.subject}
                    type="button"
                    onClick={() =>
                      onDrillDown({
                        subject: filters.subject === s.subject ? 'ALL' : s.subject,
                      })
                    }
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow ${
                      filters.subject === s.subject
                        ? 'bg-brand-yellow-soft text-stone-950 font-semibold ring-1 ring-brand-yellow'
                        : 'hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <span>{s.subject}</span>
                    <span className="font-mono">{formatPct(s.attendanceRate)}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onOpenReviewPrep}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-stone-950 cursor-pointer rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow"
              >
                <span>Open Review Briefing</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* District & Block Performance Explorer */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              District &amp; Block Performance Explorer
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare high-performing and priority follow-up geographies · Click any row to drill down
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Level switcher */}
            <div className="inline-flex border border-stone-300 rounded-md overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setGeoLevel('district')}
                className={`px-3 py-1.5 font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-yellow ${
                  geoLevel === 'district'
                    ? 'bg-stone-900 text-brand-yellow'
                    : 'bg-white text-stone-600 hover:text-stone-950'
                }`}
              >
                Districts ({data.districts.length})
              </button>
              <button
                type="button"
                onClick={() => setGeoLevel('block')}
                className={`px-3 py-1.5 font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-yellow ${
                  geoLevel === 'block'
                    ? 'bg-stone-900 text-brand-yellow'
                    : 'bg-white text-stone-600 hover:text-stone-950'
                }`}
              >
                Blocks ({data.blocks.length})
              </button>
            </div>

            {/* Slice switcher */}
            <div className="inline-flex border border-stone-300 rounded-md overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setGeoSlice('priority')}
                className={`px-2.5 py-1.5 font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stone-900 ${
                  geoSlice === 'priority'
                    ? 'bg-brand-yellow text-stone-950'
                    : 'bg-white text-stone-600 hover:text-stone-950'
                }`}
              >
                Priority Follow-Up
              </button>
              <button
                type="button"
                onClick={() => setGeoSlice('top')}
                className={`px-2.5 py-1.5 font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stone-900 ${
                  geoSlice === 'top'
                    ? 'bg-brand-yellow text-stone-950'
                    : 'bg-white text-stone-600 hover:text-stone-950'
                }`}
              >
                Top Performers
              </button>
              <button
                type="button"
                onClick={() => setGeoSlice('all')}
                className={`px-2.5 py-1.5 font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stone-900 ${
                  geoSlice === 'all'
                    ? 'bg-brand-yellow text-stone-950'
                    : 'bg-white text-stone-600 hover:text-stone-950'
                }`}
              >
                All Ranked
              </button>
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={geoSearch}
                onChange={(e) => setGeoSearch(e.target.value)}
                placeholder={`Filter ${geoLevel}s...`}
                className="h-8 pl-8 pr-2.5 text-xs border border-stone-300 rounded-md bg-white text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40 w-44"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="text-left px-5 py-2.5">
                  {geoLevel === 'district' ? 'District' : 'Block'}
                </th>
                <th className="text-right px-4 py-2.5">Schools</th>
                <th className="text-right px-4 py-2.5">Participation</th>
                <th className="text-right px-4 py-2.5">Evidence</th>
                <th className="text-right px-4 py-2.5">Attendance</th>
                <th className="text-right px-4 py-2.5">MoM Att.</th>
                <th className="text-left px-4 py-2.5">Risk Status</th>
                <th className="text-left px-5 py-2.5">Primary Gap Driver</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {displayedGeos.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-sm text-slate-500">
                    No geographies match the current search and filter criteria.
                  </td>
                </tr>
              ) : (
                displayedGeos.map((g) => (
                  <tr
                    key={g.name}
                    onClick={() => {
                      if (g.level === 'district') {
                        onDrillDown({ district: g.name, block: 'ALL' });
                      } else {
                        onDrillDown({ district: g.district, block: g.name });
                      }
                    }}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span>{g.name}</span>
                        {g.outlierCount > 0 && (
                          <span
                            title={`${g.outlierCount} school record(s) have >1,000 single-grade enrollment`}
                            className="text-[11px] font-normal text-amber-700"
                          >
                            (DQ flag)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600">
                      {g.totalSchools.toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-900">
                      {formatPct(g.participationRate)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-900">
                      {formatPct(g.evidenceRate)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                      {formatPct(g.attendanceRate)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs">
                      {g.momAttendanceDeltaPp === null ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <span
                          className={
                            g.momAttendanceDeltaPp >= 0
                              ? 'text-emerald-700'
                              : 'text-red-700'
                          }
                        >
                          {g.momAttendanceDeltaPp >= 0 ? '+' : ''}
                          {g.momAttendanceDeltaPp.toFixed(1)} pp
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <RiskIndicator level={g.overallRisk} compact />
                    </td>
                    <td className="px-5 py-2.5 text-xs text-slate-600 max-w-xs truncate">
                      {g.overallRisk === 'On Track'
                        ? 'All 3 indicators ≥75%'
                        : `${g.limitingIndicator} below 75% threshold`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Data Quality Flags Notice (when outliers exist in filtered scope) */}
      {data.dataQualityFlags.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-bold text-slate-900">
                Deterministic Data Quality Notice · {data.dataQualityFlags.length}{' '}
                Enrollment Outlier Record(s) Detected
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                The records below report single-grade enrollment exceeding 1,000 students. They are preserved in aggregate totals so computed figures reconcile exactly with official Grant Performance CSV tables, while flagged here for MIS audit.
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="text-left pb-1.5 font-medium">School</th>
                      <th className="text-left pb-1.5 font-medium">Geography</th>
                      <th className="text-left pb-1.5 font-medium">Month</th>
                      <th className="text-left pb-1.5 font-medium">Flag Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.dataQualityFlags.slice(0, 5).map((dq) => (
                      <tr key={`${dq.reportingMonth}_${dq.schoolCode}`}>
                        <td className="py-1.5 font-mono text-slate-900 whitespace-nowrap">
                          {dq.schoolName} ({dq.schoolCode})
                        </td>
                        <td className="py-1.5 text-slate-600 whitespace-nowrap">
                          {dq.block}
                        </td>
                        <td className="py-1.5 font-mono text-slate-600">
                          {dq.reportingMonth}
                        </td>
                        <td className="py-1.5 text-slate-600">{dq.issue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* School-Level Audit Table (Expandable) */}
      <section className="bg-white border border-stone-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-amber-50/40 border-b border-stone-200">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-amber-800" />
            <h3 className="text-sm font-bold text-stone-900">
              School-Level Record Audit ({kpis.totalSchools.toLocaleString()} records in scope)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowSchoolAudit((v) => !v)}
            className="text-xs font-semibold text-amber-800 hover:text-stone-950 cursor-pointer"
          >
            {showSchoolAudit ? 'Hide School Table' : 'Inspect Individual Schools'}
          </button>
        </div>

        {showSchoolAudit && (
          <div>
            <div className="px-5 py-3 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={schoolSearch}
                    onChange={(e) => setSchoolSearch(e.target.value)}
                    placeholder="Search school name, code, block..."
                    className="h-8 pl-8 pr-2.5 text-xs border border-stone-300 rounded-md bg-white text-stone-900 focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40 w-60"
                  />
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs text-stone-600">
                  <Filter className="w-3.5 h-3.5 text-stone-400" />
                  <select
                    value={schoolRiskFilter}
                    onChange={(e) => setSchoolRiskFilter(e.target.value)}
                    className="h-8 px-2 text-xs border border-stone-300 rounded-md bg-white text-stone-900 focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
                  >
                    <option value="ALL">All Risk Tiers</option>
                    <option value="Critical">Critical</option>
                    <option value="At Risk">At Risk</option>
                    <option value="Behind">Behind</option>
                    <option value="On Track">On Track</option>
                  </select>
                </div>
              </div>
              {schoolList && (
                <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
                  <span>
                    Showing {(schoolList.page - 1) * schoolList.pageSize + 1}–
                    {Math.min(
                      schoolList.page * schoolList.pageSize,
                      schoolList.total
                    )}{' '}
                    of {schoolList.total.toLocaleString()}
                  </span>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={schoolPage <= 1}
                      onClick={() => setSchoolPage((p) => Math.max(1, p - 1))}
                      className="p-1 border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        schoolList.page * schoolList.pageSize >= schoolList.total
                      }
                      onClick={() => setSchoolPage((p) => p + 1)}
                      className="p-1 border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      aria-label="Next page"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                    <th className="text-left px-5 py-2 font-semibold">School &amp; Code</th>
                    <th className="text-left px-3 py-2 font-semibold">Block</th>
                    <th className="text-left px-3 py-2 font-semibold">Month</th>
                    <th className="text-left px-3 py-2 font-semibold">Conducted</th>
                    <th className="text-left px-3 py-2 font-semibold">Evidence</th>
                    <th className="text-left px-3 py-2 font-semibold">Classes</th>
                    <th className="text-right px-3 py-2 font-semibold">Enroll.</th>
                    <th className="text-right px-3 py-2 font-semibold">Attend.</th>
                    <th className="text-right px-3 py-2 font-semibold">Att. Rate</th>
                    <th className="text-left px-5 py-2 font-semibold">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {loadingSchools ? (
                    <tr>
                      <td colSpan={10} className="px-5 py-6 text-center text-slate-500">
                        Loading normalized school records...
                      </td>
                    </tr>
                  ) : !schoolList || schoolList.records.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-5 py-6 text-center text-slate-500">
                        No school records match your search.
                      </td>
                    </tr>
                  ) : (
                    schoolList.records.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-5 py-2 whitespace-nowrap">
                          <div className="font-medium text-slate-900">{s.schoolName}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {s.schoolCode}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                          {s.block}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-600">
                          {s.reportingMonth}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {s.conducted ? 'Yes' : 'No'}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {s.evidenceSubmitted ? 'Yes' : 'No'}
                        </td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                          {s.classesConductedRaw}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-700">
                          {s.totalEnrollment.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-700">
                          {s.totalAttendance.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                          {formatPct(s.attendanceRate)}
                        </td>
                        <td className="px-5 py-2 whitespace-nowrap">
                          <RiskIndicator level={s.computedRiskStatus} compact />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
