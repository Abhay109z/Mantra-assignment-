import { Check, ClipboardList, Copy, Download, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { copyTextToClipboard, downloadMarkdownFile } from '../lib/api';
import type {
  MonthlyReviewSummaryPayload,
  RecommendedAction,
} from '../shared/types';

interface ActionPlanViewProps {
  summary: MonthlyReviewSummaryPayload | null;
  loading: boolean;
}

const STORAGE_STATUS_KEY = 'm4c_pbl_action_statuses_v1';
const STORAGE_CUSTOM_KEY = 'm4c_pbl_custom_actions_v1';

export function ActionPlanView({ summary, loading }: ActionPlanViewProps) {
  const [statusOverrides, setStatusOverrides] = useState<
    Record<string, RecommendedAction['status']>
  >(() => {
    try {
      const raw = localStorage.getItem(STORAGE_STATUS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [customActions, setCustomActions] = useState<RecommendedAction[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CUSTOM_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newOwner, setNewOwner] = useState('District Program Lead');
  const [newPriority, setNewPriority] =
    useState<RecommendedAction['priority']>('P2 - High');
  const [newDueDate, setNewDueDate] = useState('2025-10-15');
  const [newGeography, setNewGeography] = useState('');
  const [newMetric, setNewMetric] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_STATUS_KEY, JSON.stringify(statusOverrides));
    } catch {
      // Ignore storage quota errors
    }
  }, [statusOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_KEY, JSON.stringify(customActions));
    } catch {
      // Ignore storage quota errors
    }
  }, [customActions]);

  const combinedActions = useMemo<RecommendedAction[]>(() => {
    const base = (summary?.recommendedActions || []).map((a) => ({
      ...a,
      status: statusOverrides[a.id] || a.status,
    }));
    const custom = customActions.map((a) => ({
      ...a,
      status: statusOverrides[a.id] || a.status,
    }));
    return [...base, ...custom];
  }, [summary, customActions, statusOverrides]);

  const handleStatusChange = (
    id: string,
    status: RecommendedAction['status']
  ) => {
    setStatusOverrides((prev) => ({ ...prev, [id]: status }));
  };

  const handleAddAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const item: RecommendedAction = {
      id: `CUSTOM_${Date.now()}`,
      title: newTitle.trim(),
      owner: newOwner.trim() || 'Program Manager',
      priority: newPriority,
      dueDate: newDueDate || '2025-10-15',
      status: 'Open',
      scopeType: 'District',
      geographyOrScope: newGeography.trim() || summary?.scopeLabel || 'Program Wide',
      linkedMetric: newMetric.trim() || 'Monthly review follow-up',
      rationale: 'Added manually during monthly leadership review.',
    };
    setCustomActions((prev) => [...prev, item]);
    setNewTitle('');
    setNewGeography('');
    setNewMetric('');
    setShowAddForm(false);
  };

  const exportMarkdown = useMemo(() => {
    const lines = [
      `# PBL Program Follow-Up Action Plan — ${summary?.scopeLabel || 'Current Scope'}`,
      ``,
      `| Priority | Action | Owner | Due Date | Status | Linked Metric |`,
      `| --- | --- | --- | --- | --- | --- |`,
      ...combinedActions.map(
        (a) =>
          `| ${a.priority} | ${a.title} | ${a.owner} | ${a.dueDate} | ${a.status} | ${a.linkedMetric} |`
      ),
    ];
    return lines.join('\n');
  }, [combinedActions, summary]);

  const counts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let completed = 0;
    for (const a of combinedActions) {
      if (a.status === 'Completed') completed++;
      else if (a.status === 'In Progress') inProgress++;
      else open++;
    }
    return { open, inProgress, completed };
  }, [combinedActions]);

  if (loading && !summary) {
    return (
      <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />
    );
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border border-stone-200 rounded-lg overflow-hidden">
        <div className="px-6 py-5 border-b border-stone-200 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-stone-500">
              <span className="font-semibold uppercase tracking-wider text-amber-800">
                Action Register
              </span>
              <span>·</span>
              <span>{summary?.scopeLabel || 'Active Scope'}</span>
              <span>·</span>
              <span className="tabular-nums">
                {counts.open} Open · {counts.inProgress} In Progress ·{' '}
                {counts.completed} Completed
              </span>
            </div>
            <h1 className="text-xl font-bold text-stone-950 mt-1">
              Recommended Follow-Up Actions
            </h1>
            <p className="text-xs text-stone-500 mt-1">
              Actions are deterministically linked to the highest-severity district, block, grade, evidence-gap, and data-quality findings in the selected scope.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-950 bg-brand-yellow hover:bg-brand-yellow-hover border border-brand-yellow-hover/50 rounded-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-2"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Action</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await copyTextToClipboard(exportMarkdown);
                if (ok) {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Table</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadMarkdownFile('PBL_Action_Plan.md', exportMarkdown)
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .md</span>
            </button>
          </div>
        </div>

        {/* Inline Add Action Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddAction}
            className="px-6 py-4 bg-amber-50/40 border-b border-stone-200 grid grid-cols-1 md:grid-cols-12 gap-3"
          >
            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Action Title
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Schedule block mentoring visit in District E - Block 004"
                className="w-full h-9 px-2.5 text-xs bg-white border border-stone-300 rounded-md focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Owner
              </label>
              <input
                type="text"
                value={newOwner}
                onChange={(e) => setNewOwner(e.target.value)}
                className="w-full h-9 px-2.5 text-xs bg-white border border-stone-300 rounded-md focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Priority
              </label>
              <select
                value={newPriority}
                onChange={(e) =>
                  setNewPriority(
                    e.target.value as RecommendedAction['priority']
                  )
                }
                className="w-full h-9 px-2 text-xs bg-white border border-stone-300 rounded-md focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
              >
                <option value="P1 - Immediate">P1 - Immediate</option>
                <option value="P2 - High">P2 - High</option>
                <option value="P3 - Standard">P3 - Standard</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Due Date
              </label>
              <input
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="w-full h-9 px-2 text-xs bg-white border border-stone-300 rounded-md focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
              />
            </div>
            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Target Geography / Scope
              </label>
              <input
                type="text"
                value={newGeography}
                onChange={(e) => setNewGeography(e.target.value)}
                placeholder="e.g., District T · Block 003"
                className="w-full h-9 px-2.5 text-xs bg-white border border-stone-300 rounded-md focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
              />
            </div>
            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Linked Metric
              </label>
              <input
                type="text"
                value={newMetric}
                onChange={(e) => setNewMetric(e.target.value)}
                placeholder="e.g., Attendance 51.4% (At Risk)"
                className="w-full h-9 px-2.5 text-xs bg-white border border-stone-300 rounded-md focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40"
              />
            </div>
            <div className="md:col-span-2 flex items-end gap-2">
              <button
                type="submit"
                className="flex-1 h-9 text-xs font-semibold text-brand-yellow bg-stone-900 hover:bg-stone-800 rounded-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-yellow"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="h-9 px-2.5 text-xs text-stone-600 hover:text-stone-950 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Action Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="text-left px-6 py-3">Priority &amp; Action</th>
                <th className="text-left px-4 py-3">Scope &amp; Linked Metric</th>
                <th className="text-left px-4 py-3">Owner</th>
                <th className="text-left px-4 py-3">Due Date</th>
                <th className="text-left px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {combinedActions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-500">
                    <ClipboardList className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                    No follow-up actions generated for this filter selection.
                  </td>
                </tr>
              ) : (
                combinedActions.map((action) => (
                  <tr key={action.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-6 py-4 max-w-md">
                      <div className="flex items-center gap-2 text-xs mb-1">
                        <span
                          className={`font-semibold ${
                            action.priority.startsWith('P1')
                              ? 'text-red-700'
                              : action.priority.startsWith('P2')
                              ? 'text-orange-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {action.priority}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500">{action.scopeType}</span>
                      </div>
                      <div className="font-semibold text-slate-900 leading-snug">
                        {action.title}
                      </div>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        {action.rationale}
                      </p>
                    </td>
                    <td className="px-4 py-4 max-w-xs">
                      <div className="text-xs font-semibold text-stone-900">
                        {action.geographyOrScope}
                      </div>
                      <div className="text-xs font-mono text-amber-800 mt-1 tabular-nums">
                        {action.linkedMetric}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-xs text-stone-700 whitespace-nowrap">
                      {action.owner}
                    </td>
                    <td className="px-4 py-4 text-xs font-mono text-stone-600 whitespace-nowrap tabular-nums">
                      {action.dueDate}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <select
                        aria-label={`Status for ${action.title}`}
                        value={action.status}
                        onChange={(e) =>
                          handleStatusChange(
                            action.id,
                            e.target.value as RecommendedAction['status']
                          )
                        }
                        className={`h-8 px-2.5 text-xs font-medium border rounded-md bg-white focus:outline-none focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/40 ${
                          action.status === 'Completed'
                            ? 'border-emerald-300 text-emerald-800'
                            : action.status === 'In Progress'
                            ? 'border-brand-yellow text-amber-900'
                            : 'border-stone-300 text-stone-700'
                        }`}
                      >
                        <option value="Open">Open</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
