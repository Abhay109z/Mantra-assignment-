import { useCallback, useEffect, useState } from 'react';
import { ActionPlanView } from './components/ActionPlanView';
import { ExportModal } from './components/ExportModal';
import { FilterToolbar } from './components/FilterToolbar';
import { GrantReportingView } from './components/GrantReportingView';
import { ProgramReviewView } from './components/ProgramReviewView';
import { ReviewPrepView } from './components/ReviewPrepView';
import { type AppView, TopNav } from './components/TopNav';
import {
  fetchDashboard,
  fetchFilterOptions,
  fetchReviewSummary,
} from './lib/api';
import type {
  DashboardPayload,
  FilterOptionsPayload,
  MonthlyReviewSummaryPayload,
  ProgramFilters,
} from './shared/types';

const DEFAULT_FILTERS: ProgramFilters = {
  month: '2025-09',
  district: 'ALL',
  block: 'ALL',
  grade: 'ALL',
  subject: 'ALL',
};

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('review');
  const [filters, setFilters] = useState<ProgramFilters>(DEFAULT_FILTERS);
  const [useAi, setUseAi] = useState<boolean>(false);

  const [filterOptions, setFilterOptions] = useState<FilterOptionsPayload | null>(
    null
  );
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [reviewSummary, setReviewSummary] =
    useState<MonthlyReviewSummaryPayload | null>(null);

  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [exportState, setExportState] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
    filename: string;
    content: string;
  }>({
    open: false,
    title: '',
    subtitle: '',
    filename: '',
    content: '',
  });

  useEffect(() => {
    fetchFilterOptions()
      .then(setFilterOptions)
      .catch((err) =>
        setLoadError(
          err instanceof Error ? err.message : 'Failed to load filter metadata.'
        )
      );
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingDashboard(true);
    setLoadingSummary(true);
    setLoadError(null);

    Promise.all([fetchDashboard(filters), fetchReviewSummary(filters)])
      .then(([dash, rev]) => {
        if (cancelled) return;
        setDashboard(dash);
        setReviewSummary(rev);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Failed to load program intelligence data.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDashboard(false);
          setLoadingSummary(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [filters]);

  const handleDrillDown = useCallback((patch: Partial<ProgramFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleOpenExportModal = useCallback(
    (title: string, subtitle: string, filename: string, content: string) => {
      setExportState({
        open: true,
        title,
        subtitle,
        filename,
        content,
      });
    },
    []
  );

  const handleHeaderExport = () => {
    if (reviewSummary) {
      handleOpenExportModal(
        'Monthly PBL Program Review Brief',
        reviewSummary.scopeLabel,
        `PBL_Program_Brief_${filters.month}.md`,
        reviewSummary.markdownExport
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-stone-900 flex flex-col">
      <TopNav
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenExport={handleHeaderExport}
      />

      <FilterToolbar
        options={filterOptions}
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        useAi={useAi}
        onToggleAi={setUseAi}
        hideProgramFilters={activeView === 'grants'}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {loadError && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
            {loadError}
          </div>
        )}

        {activeView === 'review' && (
          <ProgramReviewView
            data={dashboard}
            loading={loadingDashboard}
            filters={filters}
            onDrillDown={handleDrillDown}
            onOpenReviewPrep={() => setActiveView('prep')}
          />
        )}

        {activeView === 'prep' && (
          <ReviewPrepView
            summary={reviewSummary}
            loading={loadingSummary}
            filters={filters}
            useAi={useAi}
            onToggleAi={setUseAi}
            onOpenExportModal={handleOpenExportModal}
          />
        )}

        {activeView === 'grants' && (
          <GrantReportingView
            grants={filterOptions?.grants || []}
            useAi={useAi}
            onToggleAi={setUseAi}
            onOpenExportModal={handleOpenExportModal}
          />
        )}

        {activeView === 'actions' && (
          <ActionPlanView summary={reviewSummary} loading={loadingSummary} />
        )}
      </main>

      <footer className="border-t border-stone-200 bg-white mt-auto no-print">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
          <span className="font-medium text-stone-700">
            Mantra4Change · PBL Program Intelligence &amp; Grant Reporting Assistant
          </span>
          <span>
            Synthetic assessment dataset (Jul–Sep 2025) · All school codes, geographies, finance units, and media records are synthetic.
          </span>
        </div>
      </footer>

      <ExportModal
        open={exportState.open}
        title={exportState.title}
        subtitle={exportState.subtitle}
        filename={exportState.filename}
        markdownContent={exportState.content}
        onClose={() => setExportState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
