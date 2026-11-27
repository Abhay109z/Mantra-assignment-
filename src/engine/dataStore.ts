import { parseCsv } from './csvParser';
import type {
  EvidenceMediaAsset,
  GrantFinanceLine,
  GrantMilestone,
  GrantOption,
  GrantPerformanceRecord,
  PblSchoolRecord,
  ReportingMonth,
  RiskLevel,
} from '../shared/types';

const PBL_CSV_URLS = [
  '/assets/aistudio/PBL_School_Response_Data_July_2025_427f3645.csv',
  '/assets/aistudio/PBL_School_Response_Data_August_2025_cbba0bfe.csv',
  '/assets/aistudio/PBL_School_Response_Data_September_2025_a38db62d.csv',
];

const GRANT_FINANCE_URL =
  '/assets/aistudio/01_Grant_Profile_and_Finance_48fd295e.csv';
const GRANT_PERFORMANCE_URL =
  '/assets/aistudio/02_Grant_Performance_and_Report_Material_5345271e.csv';
const GRANT_MEDIA_URL =
  '/assets/aistudio/03_Evidence_and_Media_Index_7eaffa2d.csv';

const STATIC_MEDIA_MAP: Record<string, string> = {
  'student_project_activity_photo_01.png':
    '/assets/aistudio/student_project_activity_photo_01_bb2584b6.png',
  'student_project_activity_photo_02.png':
    '/assets/aistudio/student_project_activity_photo_02_e8c3d9ed.png',
  'student_project_activity_photo_03.png':
    '/assets/aistudio/student_project_activity_photo_03_3db5bce0.png',
  'synthetic_news_clip_aa_sep_2025.png':
    '/assets/aistudio/synthetic_news_clip_aa_sep_2025_212c49d2.png',
  'synthetic_news_clip_bb_sep_2025.png':
    '/assets/aistudio/synthetic_news_clip_bb_sep_2025_d13a1cc6.png',
  'synthetic_news_clip_cc_sep_2025.png':
    '/assets/aistudio/synthetic_news_clip_cc_sep_2025_2f0965f2.png',
  'synthetic_student_recognition_bb_sep_2025.png':
    '/assets/aistudio/synthetic_student_recognition_bb_sep_2025_51cdb0d3.png',
  'synthetic_student_recognition_cc_sep_2025.png':
    '/assets/aistudio/synthetic_student_recognition_cc_sep_2025_2f96ca01.png',
};

const ENROLLMENT_OUTLIER_THRESHOLD = 1000;

export function classifyRateDeterministic(rate: number): RiskLevel {
  if (rate >= 0.75) return 'On Track';
  if (rate >= 0.60) return 'Behind';
  if (rate >= 0.35) return 'At Risk';
  return 'Critical';
}

function toNum(val: string | undefined): number {
  if (!val) return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function parseClassesConducted(
  raw: string,
  conducted: boolean
): ('Class 6' | 'Class 7' | 'Class 8')[] {
  if (!conducted) return [];
  const lower = raw.toLowerCase();
  if (lower.includes('not conducted')) return [];
  const result: ('Class 6' | 'Class 7' | 'Class 8')[] = [];
  if (lower.includes('6')) result.push('Class 6');
  if (lower.includes('7')) result.push('Class 7');
  if (lower.includes('8')) result.push('Class 8');
  return result;
}

function parseMilestones(raw: string): GrantMilestone[] {
  if (!raw) return [];
  return raw
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const colonIdx = part.indexOf(':');
      if (colonIdx === -1) {
        return { name: part, status: 'Recorded', owner: 'Program Team' };
      }
      const name = part.slice(0, colonIdx).trim();
      const rest = part.slice(colonIdx + 1).trim();
      const parenMatch = rest.match(/^(.*?)\s*\((.*?)\)$/);
      if (parenMatch) {
        return {
          name,
          status: parenMatch[1].trim(),
          owner: parenMatch[2].trim(),
        };
      }
      return { name, status: rest, owner: 'Program Team' };
    });
}

function normalizeRiskLevel(raw: string, fallbackRate: number): RiskLevel {
  const cleaned = raw.trim();
  if (
    cleaned === 'On Track' ||
    cleaned === 'Behind' ||
    cleaned === 'At Risk' ||
    cleaned === 'Critical'
  ) {
    return cleaned;
  }
  return classifyRateDeterministic(fallbackRate);
}

async function fetchTextAsset(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load demo dataset asset: ${url} (${res.status})`);
  }
  return res.text();
}

export interface LoadedDataStore {
  pblRecords: PblSchoolRecord[];
  grants: GrantOption[];
  grantFinance: {
    grantId: string;
    reportingMonth: ReportingMonth;
    line: GrantFinanceLine;
  }[];
  grantPerformance: GrantPerformanceRecord[];
  mediaAssets: EvidenceMediaAsset[];
  districts: string[];
  blocksByDistrict: Record<string, string[]>;
  allBlocks: string[];
}

let cachedPromise: Promise<LoadedDataStore> | null = null;

export function loadDataStore(): Promise<LoadedDataStore> {
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    const [
      julyCsv,
      augCsv,
      sepCsv,
      financeCsv,
      perfCsv,
      mediaCsv,
    ] = await Promise.all([
      fetchTextAsset(PBL_CSV_URLS[0]),
      fetchTextAsset(PBL_CSV_URLS[1]),
      fetchTextAsset(PBL_CSV_URLS[2]),
      fetchTextAsset(GRANT_FINANCE_URL),
      fetchTextAsset(GRANT_PERFORMANCE_URL),
      fetchTextAsset(GRANT_MEDIA_URL),
    ]);

    const pblRecords: PblSchoolRecord[] = [];
    const districtSet = new Set<string>();
    const blocksByDistrictSet: Record<string, Set<string>> = {};

    for (const rawCsv of [julyCsv, augCsv, sepCsv]) {
      const rows = parseCsv(rawCsv);

      for (const row of rows) {
        const reportingMonth = row['Reporting Month'] as ReportingMonth;
        if (
          reportingMonth !== '2025-07' &&
          reportingMonth !== '2025-08' &&
          reportingMonth !== '2025-09'
        ) {
          continue;
        }

        const schoolName = row['What is the name of your school?'] || '';
        const schoolCode = row["What is your school's synthetic school code?"] || '';
        const district = row['What is the name of your district?'] || '';
        const block = row['Block Details'] || '';
        const conducted =
          (row['Was the PBL project conducted in your school this month?'] || '').toLowerCase() ===
          'yes';
        const evidenceSubmitted =
          (row['Was evidence submitted for the completed PBL project?'] || '').toLowerCase() ===
          'yes';
        const classesConductedRaw =
          row['In which class/classes did you conduct the PBL project?'] || 'Not conducted';
        const subjectRaw = row['Which subject do you teach?'] || 'Not applicable';

        const class6Enrollment = toNum(
          row['Total number of students enrolled in Class 6, including all sections']
        );
        const class6SciAttendance = toNum(
          row[
            'Average student attendance during the Class 6 PBL Science session. If you did not teach Science in Class 6, enter 0.'
          ]
        );
        const class6MathAttendance = toNum(
          row[
            'Average student attendance during the Class 6 PBL Math session. If you did not teach Math in Class 6, enter 0.'
          ]
        );

        const class7Enrollment = toNum(
          row['Total number of students enrolled in Class 7, including all sections']
        );
        const class7SciAttendance = toNum(
          row[
            'Average student attendance during the Class 7 PBL Science session. If you did not teach Science in Class 7, enter 0.'
          ]
        );
        const class7MathAttendance = toNum(
          row[
            'Average student attendance during the Class 7 PBL Math session. If you did not teach Math in Class 7, enter 0.'
          ]
        );

        const class8Enrollment = toNum(
          row['Total number of students enrolled in Class 8, including all sections']
        );
        const class8SciAttendance = toNum(
          row[
            'Average student attendance during the Class 8 PBL Science session. If you did not teach Science in Class 8, enter 0.'
          ]
        );
        const class8MathAttendance = toNum(
          row[
            'Average student attendance during the Class 8 PBL Math session. If you did not teach Math in Class 8, enter 0.'
          ]
        );

        const totalEnrollment = class6Enrollment + class7Enrollment + class8Enrollment;
        const totalAttendance =
          class6SciAttendance +
          class6MathAttendance +
          class7SciAttendance +
          class7MathAttendance +
          class8SciAttendance +
          class8MathAttendance;

        const attendanceRate =
          totalEnrollment > 0 ? totalAttendance / (2 * totalEnrollment) : 0;

        const csvRiskStatus = normalizeRiskLevel(
          row['Derived: Risk status'] || '',
          attendanceRate
        );
        const computedRiskStatus: RiskLevel = !conducted
          ? 'Critical'
          : classifyRateDeterministic(attendanceRate);

        const outlierGrades: string[] = [];
        if (class6Enrollment > ENROLLMENT_OUTLIER_THRESHOLD) {
          outlierGrades.push(`Class 6 (${class6Enrollment.toLocaleString()} enrolled)`);
        }
        if (class7Enrollment > ENROLLMENT_OUTLIER_THRESHOLD) {
          outlierGrades.push(`Class 7 (${class7Enrollment.toLocaleString()} enrolled)`);
        }
        if (class8Enrollment > ENROLLMENT_OUTLIER_THRESHOLD) {
          outlierGrades.push(`Class 8 (${class8Enrollment.toLocaleString()} enrolled)`);
        }

        const isEnrollmentOutlier = outlierGrades.length > 0;
        const outlierNote = isEnrollmentOutlier
          ? `Anomalous single-grade enrollment reported in ${outlierGrades.join(', ')}; retained in totals to match official grant reporting reconciliation.`
          : null;

        districtSet.add(district);
        if (!blocksByDistrictSet[district]) {
          blocksByDistrictSet[district] = new Set<string>();
        }
        blocksByDistrictSet[district].add(block);

        pblRecords.push({
          id: `${reportingMonth}_${schoolCode}`,
          reportingMonth,
          timestamp: row['Timestamp'] || '',
          schoolName,
          schoolCode,
          district,
          block,
          conducted,
          evidenceSubmitted,
          classesConductedRaw,
          classesConducted: parseClassesConducted(classesConductedRaw, conducted),
          subjectRaw,
          class6Enrollment,
          class6SciAttendance,
          class6MathAttendance,
          class7Enrollment,
          class7SciAttendance,
          class7MathAttendance,
          class8Enrollment,
          class8SciAttendance,
          class8MathAttendance,
          totalEnrollment,
          totalAttendance,
          attendanceRate,
          csvRiskStatus,
          computedRiskStatus,
          isEnrollmentOutlier,
          outlierNote,
        });
      }
    }

    // Parse Grant Profile & Finance CSV
    const grantMap = new Map<string, GrantOption>();
    const grantFinance: LoadedDataStore['grantFinance'] = [];
    for (const row of parseCsv(financeCsv)) {
      const grantId = row['grant_id'];
      const reportingMonth = row['reporting_month'] as ReportingMonth;
      const coveredDistricts = (row['covered_districts'] || '')
        .split(';')
        .map((d) => d.trim())
        .filter(Boolean);

      if (!grantMap.has(grantId)) {
        grantMap.set(grantId, {
          grantId,
          donor: row['donor'] || '',
          grantName: row['grant_name'] || '',
          periodStart: row['period_start'] || '',
          periodEnd: row['period_end'] || '',
          coveredDistricts,
        });
      }

      grantFinance.push({
        grantId,
        reportingMonth,
        line: {
          budgetLine: row['budget_line'] || '',
          approvedBudgetUnits: toNum(row['approved_budget_units']),
          monthlyUtilizedUnits: toNum(row['monthly_utilized_units']),
          cumulativeUtilizedUnits: toNum(row['cumulative_utilized_units']),
          cumulativeUtilizationRate: toNum(row['cumulative_utilization_rate']),
          financeNote: row['finance_note'] || '',
        },
      });
    }

    // Parse Grant Performance CSV
    const grantPerformance: GrantPerformanceRecord[] = [];
    for (const row of parseCsv(perfCsv)) {
      const attendanceRate = toNum(row['attendance_rate']);
      grantPerformance.push({
        grantId: row['grant_id'] || '',
        donor: row['donor'] || '',
        grantName: row['grant_name'] || '',
        reportingMonth: row['reporting_month'] as ReportingMonth,
        periodEndDate: row['period_end_date'] || '',
        reportDueDate: row['report_due_date'] || '',
        reportStatus: row['report_status'] || '',
        coveredDistricts: (row['covered_districts'] || '')
          .split(';')
          .map((d) => d.trim())
          .filter(Boolean),
        sampledSchoolRecords: toNum(row['sampled_school_records']),
        schoolsCompletedPbl: toNum(row['schools_completed_pbl']),
        pblCompletionRate: toNum(row['pbl_completion_rate']),
        schoolsWithEvidence: toNum(row['schools_with_evidence']),
        evidenceSubmissionRate: toNum(row['evidence_submission_rate']),
        totalEnrollment: toNum(row['total_enrollment']),
        totalAttendance: toNum(row['total_attendance']),
        attendanceRate,
        riskStatus: normalizeRiskLevel(row['risk_status'] || '', attendanceRate),
        milestoneSummaryRaw: row['milestone_summary'] || '',
        milestones: parseMilestones(row['milestone_summary'] || ''),
        draftReportText: row['draft_report_text'] || '',
      });
    }

    // Parse Evidence & Media Index CSV
    const mediaAssets: EvidenceMediaAsset[] = [];
    for (const row of parseCsv(mediaCsv)) {
      const fileName = row['file_name'] || '';
      const resolvedUrl = STATIC_MEDIA_MAP[fileName] ?? null;
      mediaAssets.push({
        recordId: row['record_id'] || '',
        recordType: row['record_type'] === 'news_clipping' ? 'news_clipping' : 'image',
        grantId: row['grant_id'] || '',
        donor: row['donor'] || '',
        reportingMonth: row['reporting_month'] as ReportingMonth,
        district: row['district'] || '',
        title: row['title'] || '',
        summaryOrCaption: row['summary_or_caption'] || '',
        fileName,
        relativePath: row['relative_path'] || '',
        assetUrl: resolvedUrl,
        assetAvailable: resolvedUrl !== null,
        usageNote: row['usage_note'] || '',
      });
    }

    const districts = Array.from(districtSet).sort((a, b) => a.localeCompare(b));
    const blocksByDistrict: Record<string, string[]> = {};
    const allBlocksSet = new Set<string>();

    for (const d of districts) {
      const sortedBlocks = Array.from(blocksByDistrictSet[d] || []).sort((a, b) =>
        a.localeCompare(b)
      );
      blocksByDistrict[d] = sortedBlocks;
      for (const b of sortedBlocks) allBlocksSet.add(b);
    }

    return {
      pblRecords,
      grants: Array.from(grantMap.values()),
      grantFinance,
      grantPerformance,
      mediaAssets,
      districts,
      blocksByDistrict,
      allBlocks: Array.from(allBlocksSet).sort((a, b) => a.localeCompare(b)),
    };
  })().catch((err) => {
    cachedPromise = null;
    throw err;
  });

  return cachedPromise;
}
