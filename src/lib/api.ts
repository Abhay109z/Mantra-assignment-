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

function toQueryString(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      sp.set(key, String(val));
    }
  }
  return sp.toString();
}

async function apiGet<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

async function apiPost<T>(url: string, payload: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export function fetchFilterOptions(): Promise<FilterOptionsPayload> {
  return apiGet<FilterOptionsPayload>('/api/filters');
}

export function fetchDashboard(filters: ProgramFilters): Promise<DashboardPayload> {
  const qs = toQueryString({
    month: filters.month,
    district: filters.district,
    block: filters.block,
    grade: filters.grade,
    subject: filters.subject,
  });
  return apiGet<DashboardPayload>(`/api/dashboard?${qs}`);
}

export function fetchSchools(
  filters: ProgramFilters,
  opts: { search?: string; risk?: string; page?: number; pageSize?: number }
): Promise<SchoolListResponse> {
  const qs = toQueryString({
    month: filters.month,
    district: filters.district,
    block: filters.block,
    grade: filters.grade,
    subject: filters.subject,
    search: opts.search,
    risk: opts.risk,
    page: opts.page,
    pageSize: opts.pageSize,
  });
  return apiGet<SchoolListResponse>(`/api/schools?${qs}`);
}

export function fetchReviewSummary(
  filters: ProgramFilters
): Promise<MonthlyReviewSummaryPayload> {
  const qs = toQueryString({
    month: filters.month,
    district: filters.district,
    block: filters.block,
    grade: filters.grade,
    subject: filters.subject,
  });
  return apiGet<MonthlyReviewSummaryPayload>(`/api/review-summary?${qs}`);
}

export function fetchGrantFactPacket(
  grantId: string,
  month: ReportingMonth
): Promise<GrantFactPacket> {
  return apiGet<GrantFactPacket>(
    `/api/grants/${encodeURIComponent(grantId)}?month=${encodeURIComponent(month)}`
  );
}

export function postGrantNarrative(params: {
  grantId: string;
  month: ReportingMonth;
  selectedAssetIds: string[];
  useAi: boolean;
}): Promise<NarrativeResponse> {
  return apiPost<NarrativeResponse>('/api/narratives/grant', params);
}

export function postProgramNarrative(params: {
  filters: ProgramFilters;
  useAi: boolean;
}): Promise<NarrativeResponse> {
  return apiPost<NarrativeResponse>('/api/narratives/program', {
    ...params.filters,
    useAi: params.useAi,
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
