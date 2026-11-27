import {
  AlertCircle,
  Check,
  CheckSquare,
  Copy,
  Cpu,
  Download,
  FileImage,
  Newspaper,
  Sparkles,
  Square,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  copyTextToClipboard,
  downloadMarkdownFile,
  fetchGrantFactPacket,
  formatPct,
  postGrantNarrative,
} from '../lib/api';
import type {
  GrantFactPacket,
  GrantOption,
  NarrativeResponse,
  ReportingMonth,
} from '../shared/types';
import { RiskIndicator } from './RiskBadge';

interface GrantReportingViewProps {
  grants: GrantOption[];
  useAi: boolean;
  onToggleAi: (useAi: boolean) => void;
  onOpenExportModal: (
    title: string,
    subtitle: string,
    filename: string,
    content: string
  ) => void;
}

const MONTHS: { value: ReportingMonth; label: string }[] = [
  { value: '2025-09', label: 'September 2025' },
  { value: '2025-08', label: 'August 2025' },
  { value: '2025-07', label: 'July 2025' },
];

export function GrantReportingView({
  grants,
  useAi,
  onToggleAi,
  onOpenExportModal,
}: GrantReportingViewProps) {
  const [selectedGrantId, setSelectedGrantId] = useState<string>('GRANT_AA_2025');
  const [selectedMonth, setSelectedMonth] = useState<ReportingMonth>('2025-09');
  const [packet, setPacket] = useState<GrantFactPacket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [assetScope, setAssetScope] = useState<'month' | 'all'>('month');
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);

  const [narrative, setNarrative] = useState<NarrativeResponse | null>(null);
  const [generating, setGenerating] = useState(false);
  const [narrativeError, setNarrativeError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (grants.length > 0 && !grants.some((g) => g.grantId === selectedGrantId)) {
      setSelectedGrantId(grants[0].grantId);
    }
  }, [grants, selectedGrantId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNarrative(null);
    setNarrativeError(null);

    fetchGrantFactPacket(selectedGrantId, selectedMonth)
      .then((res) => {
        if (cancelled) return;
        setPacket(res);
        // Default to month assets when present; otherwise show all grant assets clearly
        if (res.mediaAssetsForMonth.length > 0) {
          setAssetScope('month');
          setSelectedAssetIds(res.mediaAssetsForMonth.map((a) => a.recordId));
        } else {
          setAssetScope('all');
          setSelectedAssetIds(res.allGrantMediaAssets.map((a) => a.recordId));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load grant data.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedGrantId, selectedMonth]);

  const visibleAssets = useMemo(() => {
    if (!packet) return [];
    return assetScope === 'month'
      ? packet.mediaAssetsForMonth
      : packet.allGrantMediaAssets;
  }, [packet, assetScope]);

  const toggleAsset = (recordId: string) => {
    setSelectedAssetIds((prev) =>
      prev.includes(recordId)
        ? prev.filter((id) => id !== recordId)
        : [...prev, recordId]
    );
  };

  const handleGenerateGrantReport = async (forceDeterministic?: boolean) => {
    const aiFlag = forceDeterministic ? false : useAi;
    if (forceDeterministic && useAi) {
      onToggleAi(false);
    }
    setGenerating(true);
    setNarrativeError(null);
    try {
      const res = await postGrantNarrative({
        grantId: selectedGrantId,
        month: selectedMonth,
        selectedAssetIds,
        useAi: aiFlag,
      });
      setNarrative(res);
    } catch (err) {
      setNarrativeError(
        err instanceof Error ? err.message : 'Failed to generate grant narrative.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const financeChartData = useMemo(() => {
    if (!packet) return [];
    return packet.financeLines.map((l) => ({
      name: l.budgetLine,
      utilizedPct: Math.round(l.cumulativeUtilizationRate * 1000) / 10,
      cumulativeUnits: l.cumulativeUtilizedUnits,
      approvedUnits: l.approvedBudgetUnits,
    }));
  }, [packet]);

  return (
    <div className="space-y-6">
      {/* Selection Header */}
      <section className="bg-white border border-stone-200 rounded-lg p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              Grant Reporting Assistant
            </p>
            <h1 className="text-xl font-bold text-stone-950 mt-0.5">
              Evidence-Grounded Donor Report Composer
            </h1>
            <p className="text-xs text-stone-500 mt-1">
              Assemble verified finance utilization, performance outcomes, milestones, deterministic risks, and synthetic media before generating report prose.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label
                htmlFor="grant-select"
                className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1"
              >
                Grant &amp; Donor
              </label>
              <select
                id="grant-select"
                value={selectedGrantId}
                onChange={(e) => setSelectedGrantId(e.target.value)}
                className="h-9 px-3 text-sm bg-white border border-stone-300 rounded-md text-stone-900 focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
              >
                {grants.map((g) => (
                  <option key={g.grantId} value={g.grantId}>
                    {g.donor} — {g.grantName} ({g.grantId})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="grant-month-select"
                className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1"
              >
                Reporting Month
              </label>
              <select
                id="grant-month-select"
                value={selectedMonth}
                onChange={(e) =>
                  setSelectedMonth(e.target.value as ReportingMonth)
                }
                className="h-9 px-3 text-sm bg-white border border-stone-300 rounded-md text-stone-900 focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {packet && (
          <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 tabular-nums">
            <span>
              <strong className="text-slate-800">Period:</strong>{' '}
              {packet.profile.periodStart} to {packet.profile.periodEnd}
            </span>
            <span className="text-slate-300">·</span>
            <span>
              <strong className="text-slate-800">Covered Districts:</strong>{' '}
              {packet.profile.coveredDistricts.join(', ')}
            </span>
            <span className="text-slate-300">·</span>
            <span>
              <strong className="text-slate-800">Report Status:</strong>{' '}
              {packet.performance.reportStatus}
            </span>
            <span className="text-slate-300">·</span>
            <span>
              <strong className="text-slate-800">Due Date:</strong>{' '}
              <span className="font-mono">{packet.performance.reportDueDate}</span>
            </span>
          </div>
        )}
      </section>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {error}
        </div>
      )}

      {loading && !packet ? (
        <div className="space-y-6">
          <div className="h-32 bg-white border border-slate-200 rounded-lg animate-pulse" />
          <div className="h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />
        </div>
      ) : packet ? (
        <>
          {/* Fact Panel 1: 4-Column Grant KPIs */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    PBL Completion
                  </span>
                  <RiskIndicator
                    level={packet.riskAssessment.indicators[0].riskLevel}
                    compact
                  />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-display font-bold text-slate-900 tabular-nums">
                    {formatPct(packet.performance.pblCompletionRate)}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {packet.performance.schoolsCompletedPbl} /{' '}
                    {packet.performance.sampledSchoolRecords} schools
                  </span>
                </div>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Evidence Submission
                  </span>
                  <RiskIndicator
                    level={packet.riskAssessment.indicators[1].riskLevel}
                    compact
                  />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-display font-bold text-slate-900 tabular-nums">
                    {formatPct(packet.performance.evidenceSubmissionRate)}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {packet.performance.schoolsWithEvidence} /{' '}
                    {packet.performance.sampledSchoolRecords} schools
                  </span>
                </div>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    PBL Attendance
                  </span>
                  <RiskIndicator
                    level={packet.riskAssessment.indicators[2].riskLevel}
                    compact
                  />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-display font-bold text-slate-900 tabular-nums">
                    {formatPct(packet.performance.attendanceRate)}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {packet.performance.totalAttendance.toLocaleString()} /{' '}
                    {packet.performance.totalEnrollment.toLocaleString()} enr.
                  </span>
                </div>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Cumulative Utilization
                  </span>
                  <span className="text-xs font-medium text-emerald-700">
                    Within plan
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-display font-bold text-slate-900 tabular-nums">
                    {formatPct(packet.financeTotals.aggregateUtilizationRate)}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {packet.financeTotals.totalCumulativeUtilizedUnits} /{' '}
                    {packet.financeTotals.totalApprovedUnits} units
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Fact Panel 2: Finance Utilization & Milestones + Covered Districts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Finance Schedule */}
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Grant Finance Utilization Schedule
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Synthetic budget units · {packet.financeTotals.totalMonthlyUtilizedUnits} units utilized in {packet.month}
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                  {formatPct(packet.financeTotals.aggregateUtilizationRate)} cumulative
                </span>
              </div>

              <div className="h-[190px] w-full mb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={financeChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#e2e8f0"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={150}
                      tick={{ fontSize: 11, fill: '#334155' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [`${Number(val).toFixed(1)}%`, 'Cumulative Utilization']}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#e2e8f0',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="utilizedPct"
                      fill="#FBBF24"
                      radius={[0, 3, 3, 0]}
                      barSize={16}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto border-t border-stone-100 pt-3">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-stone-500 border-b border-stone-200">
                      <th className="text-left pb-2 font-semibold">Budget Line</th>
                      <th className="text-right pb-2 font-semibold">Approved</th>
                      <th className="text-right pb-2 font-semibold">Monthly</th>
                      <th className="text-right pb-2 font-semibold">Cumulative</th>
                      <th className="text-right pb-2 font-semibold">Rate</th>
                      <th className="text-left pl-3 pb-2 font-semibold">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 tabular-nums">
                    {packet.financeLines.map((line) => (
                      <tr key={line.budgetLine}>
                        <td className="py-2 font-medium text-stone-900">
                          {line.budgetLine}
                        </td>
                        <td className="py-2 text-right font-mono text-stone-600">
                          {line.approvedBudgetUnits}
                        </td>
                        <td className="py-2 text-right font-mono text-stone-600">
                          {line.monthlyUtilizedUnits}
                        </td>
                        <td className="py-2 text-right font-mono text-stone-900">
                          {line.cumulativeUtilizedUnits}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold text-amber-800">
                          {formatPct(line.cumulativeUtilizationRate)}
                        </td>
                        <td className="py-2 pl-3 text-stone-500">
                          {line.financeNote}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Milestones, Risk & Covered Districts */}
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="text-base font-bold text-slate-900">
                    Milestones &amp; Risk Status
                  </h2>
                  <RiskIndicator level={packet.riskAssessment.overallRisk} />
                </div>

                <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-md p-3 mb-4">
                  {packet.riskAssessment.summaryExplanation}
                </p>

                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Reporting Milestones
                </h3>
                <div className="divide-y divide-slate-100 border-t border-b border-slate-200 mb-4">
                  {packet.performance.milestones.map((m) => (
                    <div
                      key={m.name}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-medium text-slate-900">{m.name}</div>
                        <div className="text-slate-500">Owner: {m.owner}</div>
                      </div>
                      <span
                        className={`font-semibold whitespace-nowrap ${
                          m.status.toLowerCase().includes('completed')
                            ? 'text-emerald-700'
                            : 'text-orange-700'
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                  ))}
                </div>

                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Covered Districts (Primary PBL Cross-Check)
                </h3>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-200">
                      <th className="text-left pb-1.5 font-medium">District</th>
                      <th className="text-right pb-1.5 font-medium">Comp.</th>
                      <th className="text-right pb-1.5 font-medium">Evid.</th>
                      <th className="text-right pb-1.5 font-medium">Att.</th>
                      <th className="text-right pb-1.5 font-medium">Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {packet.coveredDistrictMetrics.map((d) => (
                      <tr key={d.name}>
                        <td className="py-2 font-medium text-slate-900">
                          {d.name}
                        </td>
                        <td className="py-2 text-right font-mono">
                          {formatPct(d.participationRate)}
                        </td>
                        <td className="py-2 text-right font-mono">
                          {formatPct(d.evidenceRate)}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold">
                          {formatPct(d.attendanceRate)}
                        </td>
                        <td className="py-2 text-right">
                          <RiskIndicator level={d.overallRisk} compact />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Fact Panel 3: Linked Evidence & Synthetic Media Assets */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Linked Evidence &amp; Synthetic Media Records
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select records to cite in the generated grant narrative · {selectedAssetIds.length} selected
                </p>
              </div>
              <div className="inline-flex border border-stone-300 rounded-md overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setAssetScope('month')}
                  className={`px-3 py-1.5 font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-yellow ${
                    assetScope === 'month'
                      ? 'bg-stone-900 text-brand-yellow'
                      : 'bg-white text-stone-600 hover:text-stone-950'
                  }`}
                >
                  Selected Month ({packet.mediaAssetsForMonth.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAssetScope('all')}
                  className={`px-3 py-1.5 font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-yellow ${
                    assetScope === 'all'
                      ? 'bg-stone-900 text-brand-yellow'
                      : 'bg-white text-stone-600 hover:text-stone-950'
                  }`}
                >
                  All Grant Period ({packet.allGrantMediaAssets.length})
                </button>
              </div>
            </div>

            <div className="p-5">
              {visibleAssets.length === 0 ? (
                <div className="py-6 px-4 text-center bg-amber-50/40 border border-dashed border-stone-300 rounded-md">
                  <p className="text-sm text-stone-800 font-medium">
                    No media records are tagged specifically to {selectedMonth} for{' '}
                    {packet.profile.grantName}.
                  </p>
                  <p className="text-xs text-stone-500 mt-1">
                    Media records for this grant are tagged to 2025-08 and 2025-09. Switch to &ldquo;All Grant Period&rdquo; to inspect or cite grant-wide synthetic assets.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAssetScope('all')}
                    className="mt-3 px-3 py-1.5 text-xs font-semibold text-stone-950 bg-brand-yellow hover:bg-brand-yellow-hover border border-brand-yellow-hover/50 rounded cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-1"
                  >
                    Show All Grant Period Assets ({packet.allGrantMediaAssets.length})
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {visibleAssets.map((asset) => {
                    const isSelected = selectedAssetIds.includes(asset.recordId);
                    return (
                      <div
                        key={asset.recordId}
                        onClick={() => toggleAsset(asset.recordId)}
                        className={`border rounded-lg overflow-hidden transition-colors cursor-pointer flex flex-col ${
                          isSelected
                            ? 'border-brand-yellow ring-1 ring-brand-yellow bg-brand-yellow-soft/40'
                            : 'border-stone-200 bg-white hover:border-stone-300'
                        }`}
                      >
                        {/* Image Container (Zero-Broken-Image Policy) */}
                        <div className="aspect-[16/10] bg-stone-100 border-b border-stone-200 overflow-hidden relative flex items-center justify-center">
                          {asset.assetAvailable && asset.assetUrl ? (
                            <img
                              src={asset.assetUrl}
                              alt={asset.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="p-4 text-center flex flex-col items-center justify-center gap-1.5">
                              <FileImage className="w-6 h-6 text-stone-400" />
                              <span className="text-xs font-semibold text-stone-700">
                                {asset.title}
                              </span>
                              <span className="text-[11px] text-stone-500 max-w-[220px]">
                                Indexed in CSV ({asset.fileName}); image binary omitted from synthetic package
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-amber-800">
                                {asset.recordType === 'news_clipping' ? (
                                  <Newspaper className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <FileImage className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>{asset.recordId}</span>
                                <span className="text-stone-400 font-normal">
                                  · {asset.reportingMonth}
                                </span>
                              </div>
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-amber-700 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-stone-400 shrink-0" />
                              )}
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 mt-1">
                              {asset.title}
                            </h3>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                              {asset.summaryOrCaption}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                            {asset.district} · {asset.usageNote}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Report-Ready Grant Section Composer: Clear Separation of Computed Facts vs Generated Narrative */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Report-Ready Grant Section Composer
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Computed facts are isolated on the right; generated narrative cites only verified fact IDs ([F1]–[F8]) and selected media records
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => handleGenerateGrantReport(false)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-stone-950 bg-brand-yellow hover:bg-brand-yellow-hover border border-brand-yellow-hover/50 disabled:opacity-60 rounded-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-2"
                >
                  {useAi ? (
                    <Sparkles className="w-3.5 h-3.5" />
                  ) : (
                    <Cpu className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {generating
                      ? 'Composing Report...'
                      : useAi
                      ? 'Generate Concise Grant Brief'
                      : 'Generate Executive Grant Section'}
                  </span>
                </button>
              </div>
            </div>

            <div className="p-6">
              {narrativeError && (
                <div className="mb-5 p-4 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{narrativeError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleGenerateGrantReport(true)}
                    className="px-3 py-1.5 bg-white border border-red-300 text-red-900 font-medium rounded hover:bg-red-100 cursor-pointer"
                  >
                    Generate with Deterministic Mode (AI Off)
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left: Generated Narrative Area */}
                <div className="lg:col-span-7">
                  {!narrative ? (
                    <div className="p-6 border border-dashed border-slate-300 rounded-md bg-slate-50/50 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        Structured Grant Draft Ready to Assemble
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Click &ldquo;Generate Grant Section&rdquo; above to produce a 4-section donor-ready report covering Executive Performance, Finance Utilization &amp; Milestones, Risk Diagnosis &amp; District Priorities, and Cited Media Evidence.
                      </p>
                      <div className="pt-3 border-t border-slate-200">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Baseline CSV Material Reference
                        </span>
                        <p className="text-xs text-slate-600 italic mt-1">
                          &ldquo;{packet.performance.draftReportText}&rdquo;
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                        <div className="text-xs text-slate-500">
                          <span className="font-semibold text-slate-900">
                            Generated Grant Narrative
                          </span>{' '}
                          ·{' '}
                          {narrative.mode === 'ai'
                            ? 'Concise Leadership Brief (Deterministic)'
                            : 'Executive Donor Narrative (Deterministic)'}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextToClipboard(
                                narrative.markdownText
                              );
                              if (ok) {
                                setCopied(true);
                                setTimeout(() => setCopied(false), 2000);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            {copied ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadMarkdownFile(
                                `${selectedGrantId}_${selectedMonth}_Report.md`,
                                narrative.markdownText
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>.md</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenExportModal(
                                narrative.title,
                                narrative.scopeLabel,
                                `${selectedGrantId}_${selectedMonth}_Report.md`,
                                narrative.markdownText
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-stone-950 border border-brand-yellow bg-brand-yellow-soft rounded hover:bg-brand-yellow/40 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-yellow"
                          >
                            <span>Preview &amp; Print</span>
                          </button>
                        </div>
                      </div>

                      {narrative.sections.map((sec) => (
                        <div key={sec.heading}>
                          <h3 className="text-sm font-bold text-stone-900 mb-1">
                            {sec.heading}
                          </h3>
                          <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                            {sec.body}
                          </p>
                        </div>
                      ))}

                      <div className="pt-3 border-t border-stone-200 text-[11px] text-stone-500">
                        {narrative.disclaimer}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: Deterministic Computed Source Facts (Always visible for auditability) */}
                <div className="lg:col-span-5 bg-amber-50/40 border border-stone-200 rounded-md p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-3">
                    Computed Source Facts (Audit Trail)
                  </h3>
                  <div className="space-y-2.5">
                    {packet.sourceFacts.map((fact) => (
                      <div
                        key={fact.id}
                        className="pb-2.5 border-b border-stone-200 last:border-b-0 last:pb-0"
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-xs font-semibold text-amber-800">
                            [{fact.id}]
                          </span>
                          <span className="text-xs font-semibold text-stone-900">
                            {fact.label}
                          </span>
                        </div>
                        <p className="text-xs text-stone-700 mt-0.5 tabular-nums">
                          {fact.value}
                        </p>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          Source: {fact.source}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
