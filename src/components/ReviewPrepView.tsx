import {
  AlertCircle,
  Check,
  Copy,
  Cpu,
  Download,
  FileText,
  MessageSquare,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  copyTextToClipboard,
  downloadMarkdownFile,
  formatPct,
  postProgramNarrative,
} from '../lib/api';
import type {
  MonthlyReviewSummaryPayload,
  NarrativeResponse,
  ProgramFilters,
} from '../shared/types';
import { RiskIndicator } from './RiskBadge';

interface ReviewPrepViewProps {
  summary: MonthlyReviewSummaryPayload | null;
  loading: boolean;
  filters: ProgramFilters;
  useAi: boolean;
  onToggleAi: (useAi: boolean) => void;
  onOpenExportModal: (title: string, subtitle: string, filename: string, content: string) => void;
}

export function ReviewPrepView({
  summary,
  loading,
  filters,
  useAi,
  onToggleAi,
  onOpenExportModal,
}: ReviewPrepViewProps) {
  const [narrative, setNarrative] = useState<NarrativeResponse | null>(null);
  const [generating, setGenerating] = useState(false);
  const [narrativeError, setNarrativeError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedNarrative, setCopiedNarrative] = useState(false);

  // Clear narrative when scope changes so facts & prose never go out of sync
  useEffect(() => {
    setNarrative(null);
    setNarrativeError(null);
  }, [filters.month, filters.district, filters.block, filters.grade, filters.subject]);

  const handleGenerateNarrative = async (forceDeterministic?: boolean) => {
    const aiFlag = forceDeterministic ? false : useAi;
    if (forceDeterministic && useAi) {
      onToggleAi(false);
    }
    setGenerating(true);
    setNarrativeError(null);
    try {
      const res = await postProgramNarrative({ filters, useAi: aiFlag });
      setNarrative(res);
    } catch (err) {
      setNarrativeError(
        err instanceof Error ? err.message : 'Unable to generate narrative.'
      );
    } finally {
      setGenerating(false);
    }
  };

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="h-44 bg-white border border-slate-200 rounded-lg animate-pulse" />
        <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-600">
        No review summary available for this selection.
      </div>
    );
  }

  const summaryFilename = `PBL_Review_Brief_${filters.month}_${filters.district.replace(
    /\s+/g,
    '_'
  )}.md`;

  return (
    <div className="space-y-6">
      {/* Header Banner — Structured Monthly Review Briefing */}
      <section className="bg-white border border-stone-200 rounded-lg overflow-hidden">
        <div className="px-6 py-5 border-b border-stone-200 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 text-xs text-stone-500">
              <span className="font-semibold uppercase tracking-wider text-amber-800">
                Monthly Review Briefing
              </span>
              <span>·</span>
              <span>Deterministic Insights</span>
              <span>·</span>
              <span>{summary.scopeLabel}</span>
            </div>
            <h1 className="text-xl font-bold text-stone-950 mt-1">
              Leadership Review Preparation Pack
            </h1>
            <p className="text-sm text-stone-600 mt-1 max-w-3xl">
              {summary.riskAssessment.summaryExplanation}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                const ok = await copyTextToClipboard(summary.markdownExport);
                if (ok) {
                  setCopiedSummary(true);
                  setTimeout(() => setCopiedSummary(false), 2000);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 hover:bg-stone-50 rounded-md cursor-pointer"
            >
              {copiedSummary ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Copied Brief</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Summary</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenExportModal(
                  'Monthly Program Review Brief',
                  summary.scopeLabel,
                  summaryFilename,
                  summary.markdownExport
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-950 bg-brand-yellow hover:bg-brand-yellow-hover border border-brand-yellow-hover/50 rounded-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-2"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export / Print</span>
            </button>
          </div>
        </div>

        {/* 3-Column Structured Briefing Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Achievements */}
          <div className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-emerald-700" />
              <h2 className="text-sm font-bold text-slate-900">Key Achievements</h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-700">
              {summary.achievements.map((item, idx) => (
                <li key={idx} className="leading-relaxed flex gap-2">
                  <span className="text-slate-400 font-mono text-xs mt-0.5">
                    0{idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Month-over-Month Movement */}
          <div className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <FileText className="w-4 h-4 text-amber-700" />
              <h2 className="text-sm font-bold text-stone-900">
                Month-over-Month Movement
              </h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-700">
              {summary.momHighlights.map((item, idx) => (
                <li key={idx} className="leading-relaxed flex gap-2">
                  <span className="text-slate-400 font-mono text-xs mt-0.5">
                    0{idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Priority Risks */}
          <div className="p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-orange-700" />
                <h2 className="text-sm font-bold text-slate-900">
                  Risks &amp; Structural Gaps
                </h2>
              </div>
              <RiskIndicator level={summary.riskAssessment.overallRisk} compact />
            </div>
            <ul className="space-y-2.5 text-sm text-slate-700">
              {summary.keyRisks.length === 0 ? (
                <li className="text-emerald-700">
                  All indicators are On Track for the selected scope.
                </li>
              ) : (
                summary.keyRisks.map((item, idx) => (
                  <li key={idx} className="leading-relaxed flex gap-2">
                    <span className="text-slate-400 font-mono text-xs mt-0.5">
                      0{idx + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </section>

      {/* Priority Geographies & Leadership Discussion Prompts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">
              Priority Geographies for Review Agenda
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ranked deterministically by risk severity and total percentage-point gap below 75%
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                  <th className="text-left px-5 py-2 font-semibold">Geography</th>
                  <th className="text-right px-3 py-2 font-semibold">Part.</th>
                  <th className="text-right px-3 py-2 font-semibold">Evid.</th>
                  <th className="text-right px-3 py-2 font-semibold">Attend.</th>
                  <th className="text-left px-5 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {summary.priorityDistricts.map((d) => (
                  <tr key={d.name}>
                    <td className="px-5 py-2.5 font-medium text-slate-900">
                      {d.name}
                      <span className="text-slate-400 font-normal ml-1.5">
                        ({d.totalSchools})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatPct(d.participationRate)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatPct(d.evidenceRate)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold">
                      {formatPct(d.attendanceRate)}
                    </td>
                    <td className="px-5 py-2.5">
                      <RiskIndicator level={d.overallRisk} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-stone-200 rounded-lg p-5">
          <div className="flex items-center gap-2 mb-3">
            <MessageSquare className="w-4 h-4 text-amber-700" />
            <h2 className="text-base font-bold text-stone-900">
              Leadership Discussion Prompts
            </h2>
          </div>
          <p className="text-xs text-stone-500 mb-4">
            Structured decision questions generated directly from computed gaps and priority blocks
          </p>
          <ol className="space-y-3">
            {summary.discussionPoints.map((prompt, idx) => (
              <li
                key={idx}
                className="flex gap-3 text-sm text-stone-800 pb-3 border-b border-stone-100 last:border-b-0 last:pb-0"
              >
                <span className="font-mono text-xs font-semibold text-amber-800 mt-0.5 shrink-0">
                  Q{idx + 1}
                </span>
                <span className="leading-relaxed">{prompt}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* Tier 2.2: Program Reporting Assistant (Grounded Narrative + Fact Traceability) */}
      <section className="bg-white border border-stone-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-stone-950">
              Program Reporting Assistant
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Generate a concise, report-ready program narrative for <strong className="text-stone-800">{summary.scopeLabel}</strong> alongside exact source facts
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerateNarrative(false)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-stone-950 bg-brand-yellow hover:bg-brand-yellow-hover border border-brand-yellow-hover/50 disabled:opacity-60 rounded-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-2"
            >
              {useAi ? (
                <Sparkles className="w-3.5 h-3.5" />
              ) : (
                <Cpu className="w-3.5 h-3.5" />
              )}
              <span>
                {generating
                  ? 'Generating Narrative...'
                  : useAi
                  ? 'Generate Grounded Narrative (Gemini)'
                  : 'Generate Report Narrative (Deterministic)'}
              </span>
            </button>
          </div>
        </div>

        <div className="p-6">
          {narrativeError && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex flex-wrap items-center justify-between gap-3">
              <span>{narrativeError}</span>
              <button
                type="button"
                onClick={() => handleGenerateNarrative(true)}
                className="px-3 py-1.5 bg-white border border-red-300 text-red-900 font-medium rounded hover:bg-red-100 cursor-pointer"
              >
                Generate with Deterministic Mode (AI Off)
              </button>
            </div>
          )}

          {!narrative ? (
            <div className="py-8 text-center border border-dashed border-slate-300 rounded-md bg-slate-50/50">
              <p className="text-sm text-slate-700 font-medium">
                Ready to compose a traceable program report for {summary.scopeLabel}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-xl mx-auto">
                Click &ldquo;Generate Report Narrative&rdquo; above. The engine passes only verified computed metrics to produce structured executive prose with inline fact citations ([P1]–[P6]).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Narrative Prose */}
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div className="text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">
                      Generated Narrative
                    </span>{' '}
                    ·{' '}
                    {narrative.mode === 'ai'
                      ? `Gemini Grounded (${narrative.modelUsed})`
                      : 'Deterministic Rule-Based Engine (AI Off)'}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextToClipboard(narrative.markdownText);
                        if (ok) {
                          setCopiedNarrative(true);
                          setTimeout(() => setCopiedNarrative(false), 2000);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedNarrative ? (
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
                          `Program_Narrative_${filters.month}.md`,
                          narrative.markdownText
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>.md</span>
                    </button>
                  </div>
                </div>

                {narrative.sections.map((sec) => (
                  <div key={sec.heading}>
                    <h3 className="text-sm font-bold text-slate-900 mb-1">
                      {sec.heading}
                    </h3>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {sec.body}
                    </p>
                  </div>
                ))}
                <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                  {narrative.disclaimer}
                </p>
              </div>

              {/* Source Facts Traceability Column */}
              <div className="lg:col-span-5 bg-amber-50/40 border border-stone-200 rounded-md p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-3">
                  Verified Source Facts Used (Traceability)
                </h3>
                <div className="space-y-3">
                  {narrative.sourceFacts.map((fact) => (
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
          )}
        </div>
      </section>
    </div>
  );
}
