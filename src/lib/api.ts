import {
  getDashboardData,
  getFilterOptions,
  getFilteredSchools,
  getGrantFactPacket,
  getMonthlyReviewSummary,
} from '../engine/analyticsEngine';
import { loadDataStore } from '../engine/dataStore';
import {
  generateGrantNarrativeClient,
  generateProgramNarrativeClient,
} from '../engine/narrativeEngine';
import type {
  DashboardPayload,
  FilterOptionsPayload,
  GrantFactPacket,
  MonthlyReviewSummaryPayload,
  NarrativeResponse,
  ProgramFilters,
  ReportingMonth,
  SchoolListResponse,
} from '../shared/types';

export async function fetchFilterOptions(): Promise<FilterOptionsPayload> {
  const store = await loadDataStore();
  return getFilterOptions(store);
}

export async function fetchDashboard(
  filters: ProgramFilters
): Promise<DashboardPayload> {
  const store = await loadDataStore();
  return getDashboardData(store, filters);
}

export async function fetchSchools(
  filters: ProgramFilters,
  opts: { search?: string; risk?: string; page?: number; pageSize?: number }
): Promise<SchoolListResponse> {
  const store = await loadDataStore();
  return getFilteredSchools(store, filters, opts);
}

export async function fetchReviewSummary(
  filters: ProgramFilters
): Promise<MonthlyReviewSummaryPayload> {
  const store = await loadDataStore();
  return getMonthlyReviewSummary(store, filters);
}

export async function fetchGrantFactPacket(
  grantId: string,
  month: ReportingMonth
): Promise<GrantFactPacket> {
  const store = await loadDataStore();
  const packet = getGrantFactPacket(store, grantId, month);
  if (!packet) {
    throw new Error(`Grant "${grantId}" not found for month "${month}".`);
  }
  return packet;
}

export async function postGrantNarrative(params: {
  grantId: string;
  month: ReportingMonth;
  selectedAssetIds: string[];
  useAi: boolean;
}): Promise<NarrativeResponse> {
  const store = await loadDataStore();
  return generateGrantNarrativeClient(store, {
    grantId: params.grantId,
    month: params.month,
    selectedAssetIds: params.selectedAssetIds,
    conciseMode: params.useAi,
  });
}

export async function postProgramNarrative(params: {
  filters: ProgramFilters;
  useAi: boolean;
}): Promise<NarrativeResponse> {
  const store = await loadDataStore();
  return generateProgramNarrativeClient(store, {
    filters: params.filters,
    conciseMode: params.useAi,
  });
}

export function formatPct(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

export function formatDeltaPp(delta: number | null): string {
  if (delta === null) return 'Baseline';
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(1)} pp`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
