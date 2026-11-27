import { classifyRateDeterministic, getDataStore } from './dataStore.ts';
import type {
  DashboardPayload,
  DataQualityFlag,
  FilterOptionsPayload,
  GeographyPerformance,
  GradeFilter,
  GrantFactPacket,
  IndicatorRisk,
  KpiMetrics,
  MetricMovement,
  MonthFilter,
  MonthlyReviewSummaryPayload,
  PblSchoolRecord,
  ProgramFilters,
  RecommendedAction,
  ReportingMonth,
  RiskAssessment,
  RiskDistribution,
  RiskLevel,
  SchoolListResponse,
  SubjectFilter,
  TrendPoint,
} from '../src/shared/types.ts';

const MONTHS: { value: ReportingMonth; label: string }[] = [
  { value: '2025-07', label: 'July 2025' },
  { value: '2025-08', label: 'August 2025' },
  { value: '2025-09', label: 'September 2025' },
];

const RISK_SEVERITY: Record<RiskLevel, number> = {
  Critical: 4,
  'At Risk': 3,
  Behind: 2,
  'On Track': 1,
};

export function formatMonthLabel(month: MonthFilter): string {
  if (month === 'ALL') return 'Jul–Sep 2025 (All Months)';
  const found = MONTHS.find((m) => m.value === month);
  return found ? found.label : month;
}

export function getPreviousMonth(month: ReportingMonth): ReportingMonth | null {
  if (month === '2025-09') return '2025-08';
  if (month === '2025-08') return '2025-07';
  return null;
}

export function roundPct(rate: number): number {
  return Math.round(rate * 1000) / 10;
}

export function fmtPct(rate: number): string {
  return `${roundPct(rate).toFixed(1)}%`;
}

function getRowSliceMetrics(
  record: PblSchoolRecord,
  grade: GradeFilter,
  subject: SubjectFilter
): {
  participating: boolean;
  evidenceSubmitted: boolean;
  enrollment: number;
  attendance: number;
  sessionMultiplier: number;
} {
  const participating =
    grade === 'ALL'
      ? record.conducted
      : record.conducted && record.classesConducted.includes(grade);

  const evidenceSubmitted = participating && record.evidenceSubmitted;

  let enrollment = 0;
  let sciAtt = 0;
  let mathAtt = 0;

  if (grade === 'Class 6') {
    enrollment = record.class6Enrollment;
    sciAtt = record.class6SciAttendance;
    mathAtt = record.class6MathAttendance;
  } else if (grade === 'Class 7') {
    enrollment = record.class7Enrollment;
    sciAtt = record.class7SciAttendance;
    mathAtt = record.class7MathAttendance;
  } else if (grade === 'Class 8') {
    enrollment = record.class8Enrollment;
    sciAtt = record.class8SciAttendance;
    mathAtt = record.class8MathAttendance;
  } else {
    enrollment = record.totalEnrollment;
    sciAtt =
      record.class6SciAttendance +
      record.class7SciAttendance +
      record.class8SciAttendance;
    mathAtt =
      record.class6MathAttendance +
      record.class7MathAttendance +
      record.class8MathAttendance;
  }

  let attendance = sciAtt + mathAtt;
  let sessionMultiplier = 2;

  if (subject === 'Science') {
    attendance = sciAtt;
    sessionMultiplier = 1;
  } else if (subject === 'Math') {
    attendance = mathAtt;
    sessionMultiplier = 1;
  }

  return {
    participating,
    evidenceSubmitted,
    enrollment,
    attendance,
    sessionMultiplier,
  };
}

function matchesSubjectFilter(record: PblSchoolRecord, subject: SubjectFilter): boolean {
  if (subject === 'ALL') return true;
  if (subject === 'Math and Science') {
    return record.subjectRaw === 'Math and Science';
  }
  if (subject === 'Science') {
    return record.subjectRaw === 'Science' || record.subjectRaw === 'Math and Science';
  }
  if (subject === 'Math') {
    return record.subjectRaw === 'Math' || record.subjectRaw === 'Math and Science';
  }
  return true;
}

function filterRecords(
  records: PblSchoolRecord[],
  filters: ProgramFilters
): PblSchoolRecord[] {
  return records.filter((r) => {
    if (filters.month !== 'ALL' && r.reportingMonth !== filters.month) return false;
    if (filters.district !== 'ALL' && r.district !== filters.district) return false;
    if (filters.block !== 'ALL' && r.block !== filters.block) return false;
    if (!matchesSubjectFilter(r, filters.subject)) return false;
    return true;
  });
}

export function computeKpis(
  records: PblSchoolRecord[],
  grade: GradeFilter,
  subject: SubjectFilter
): KpiMetrics {
  const totalSchools = records.length;
  let participatingSchools = 0;
  let evidenceSchools = 0;
  let totalEnrollment = 0;
  let totalAttendance = 0;
  const sessionMultiplier = subject === 'Science' || subject === 'Math' ? 1 : 2;

  for (const r of records) {
    const slice = getRowSliceMetrics(r, grade, subject);
    if (slice.participating) participatingSchools++;
    if (slice.evidenceSubmitted) evidenceSchools++;
    totalEnrollment += slice.enrollment;
    totalAttendance += slice.attendance;
  }

  const participationRate = totalSchools > 0 ? participatingSchools / totalSchools : 0;
  const evidenceRate = totalSchools > 0 ? evidenceSchools / totalSchools : 0;
  const attendanceRate =
    totalEnrollment > 0 ? totalAttendance / (sessionMultiplier * totalEnrollment) : 0;

  const gradeDesc = grade === 'ALL' ? 'Classes 6–8' : grade;
  const attendanceFormulaNote =
    sessionMultiplier === 2
      ? `Total Science + Math PBL attendance ÷ (2 sessions × ${gradeDesc} enrollment)`
      : `${subject} PBL session attendance ÷ (1 session × ${gradeDesc} enrollment) among schools teaching ${subject}`;

  return {
    totalSchools,
    participatingSchools,
    participationRate,
    evidenceSchools,
    evidenceRate,
    totalEnrollment,
    totalAttendance,
    attendanceRate,
    attendanceFormulaNote,
  };
}

export function buildRiskAssessment(
  participationRate: number,
  evidenceRate: number,
  attendanceRate: number
): RiskAssessment {
  const specs: {
    indicator: IndicatorRisk['indicator'];
    rate: number;
  }[] = [
    { indicator: 'Participation', rate: participationRate },
    { indicator: 'Evidence Submission', rate: evidenceRate },
    { indicator: 'Attendance', rate: attendanceRate },
  ];

  const indicators: IndicatorRisk[] = specs.map(({ indicator, rate }) => {
    const riskLevel = classifyRateDeterministic(rate);
    const gapToOnTrackPp = Math.max(0, Math.round((0.75 - rate) * 1000) / 10);
    const pctStr = fmtPct(rate);
    let explanation = '';
    if (riskLevel === 'On Track') {
      const margin = Math.round((rate - 0.75) * 1000) / 10;
      explanation = `${indicator} is ${pctStr} (On Track: +${margin.toFixed(1)} pp above the 75.0% threshold).`;
    } else if (riskLevel === 'Behind') {
      explanation = `${indicator} is ${pctStr} (Behind: ${gapToOnTrackPp.toFixed(1)} pp below the 75.0% On Track threshold; 60%–74.9% band).`;
    } else if (riskLevel === 'At Risk') {
      explanation = `${indicator} is ${pctStr} (At Risk: ${gapToOnTrackPp.toFixed(1)} pp below 75.0% On Track; 35%–59.9% band).`;
    } else {
      explanation = `${indicator} is ${pctStr} (Critical: below 35.0% floor and ${gapToOnTrackPp.toFixed(1)} pp below On Track).`;
    }
    return {
      indicator,
      rate,
      riskLevel,
      gapToOnTrackPp,
      explanation,
    };
  });

  // Worst-case deterministic rule: overall status equals the highest risk severity (lowest rate on tie)
  const sortedBySeverity = [...indicators].sort((a, b) => {
    const sevDiff = RISK_SEVERITY[b.riskLevel] - RISK_SEVERITY[a.riskLevel];
    if (sevDiff !== 0) return sevDiff;
    return a.rate - b.rate;
  });

  const limiting = sortedBySeverity[0];
  const laggingList = indicators.filter((i) => i.riskLevel !== 'On Track');

  let summaryExplanation = '';
  if (laggingList.length === 0) {
    summaryExplanation = `All three core indicators meet or exceed the 75.0% On Track threshold (Participation ${fmtPct(participationRate)}, Evidence ${fmtPct(evidenceRate)}, Attendance ${fmtPct(attendanceRate)}).`;
  } else {
    const laggingSummary = laggingList
      .map((i) => `${i.indicator} at ${fmtPct(i.rate)} (${i.riskLevel})`)
      .join('; ');
    summaryExplanation = `Classified as ${limiting.riskLevel} driven primarily by ${limiting.indicator} (${fmtPct(limiting.rate)}, ${limiting.gapToOnTrackPp.toFixed(1)} pp below 75.0% On Track). Indicators requiring attention: ${laggingSummary}.`;
  }

  return {
    overallRisk: limiting.riskLevel,
    limitingIndicator: limiting.indicator,
    indicators,
    summaryExplanation,
  };
}

function computeRiskDistributionFromLevels(levels: RiskLevel[]): RiskDistribution {
  const dist: RiskDistribution = { onTrack: 0, behind: 0, atRisk: 0, critical: 0 };
  for (const level of levels) {
    if (level === 'On Track') dist.onTrack++;
    else if (level === 'Behind') dist.behind++;
    else if (level === 'At Risk') dist.atRisk++;
    else dist.critical++;
  }
  return dist;
}

function computeGeographyGroup(
  records: PblSchoolRecord[],
  prevRecords: PblSchoolRecord[],
  level: 'district' | 'block',
  grade: GradeFilter,
  subject: SubjectFilter
): GeographyPerformance[] {
  const currentMap = new Map<string, PblSchoolRecord[]>();
  for (const r of records) {
    const key = level === 'district' ? r.district : r.block;
    const list = currentMap.get(key) || [];
    list.push(r);
    currentMap.set(key, list);
  }

  const prevMap = new Map<string, PblSchoolRecord[]>();
  for (const r of prevRecords) {
    const key = level === 'district' ? r.district : r.block;
    const list = prevMap.get(key) || [];
    list.push(r);
    prevMap.set(key, list);
  }

  const results: GeographyPerformance[] = [];

  for (const [name, groupRows] of currentMap.entries()) {
    const kpis = computeKpis(groupRows, grade, subject);
    const risk = buildRiskAssessment(
      kpis.participationRate,
      kpis.evidenceRate,
      kpis.attendanceRate
    );
    const prevRows = prevMap.get(name);
    let momAttendanceDeltaPp: number | null = null;
    let momEvidenceDeltaPp: number | null = null;
    let momParticipationDeltaPp: number | null = null;

    if (prevRows && prevRows.length > 0) {
      const prevKpis = computeKpis(prevRows, grade, subject);
      momAttendanceDeltaPp =
        Math.round((kpis.attendanceRate - prevKpis.attendanceRate) * 1000) / 10;
      momEvidenceDeltaPp =
        Math.round((kpis.evidenceRate - prevKpis.evidenceRate) * 1000) / 10;
      momParticipationDeltaPp =
        Math.round((kpis.participationRate - prevKpis.participationRate) * 1000) / 10;
    }

    const totalGapPp = risk.indicators.reduce((sum, i) => sum + i.gapToOnTrackPp, 0);
    const priorityScore =
      Math.round(
        (RISK_SEVERITY[risk.overallRisk] * 100 +
          totalGapPp +
          Math.min(25, Math.log10(Math.max(1, kpis.totalSchools)) * 10)) *
          10
      ) / 10;

    const outlierCount = groupRows.filter((r) => r.isEnrollmentOutlier).length;

    results.push({
      name,
      district: groupRows[0]?.district || name,
      level,
      totalSchools: kpis.totalSchools,
      participatingSchools: kpis.participatingSchools,
      participationRate: kpis.participationRate,
      evidenceSchools: kpis.evidenceSchools,
      evidenceRate: kpis.evidenceRate,
      totalEnrollment: kpis.totalEnrollment,
      totalAttendance: kpis.totalAttendance,
      attendanceRate: kpis.attendanceRate,
      overallRisk: risk.overallRisk,
      limitingIndicator: risk.limitingIndicator,
      riskReason: risk.summaryExplanation,
      priorityScore,
      momAttendanceDeltaPp,
      momEvidenceDeltaPp,
      momParticipationDeltaPp,
      outlierCount,
    });
  }

  return results;
}

export function getFilterOptions(): FilterOptionsPayload {
  const store = getDataStore();
  return {
    months: MONTHS,
    districts: store.districts,
    blocksByDistrict: store.blocksByDistrict,
    allBlocks: store.allBlocks,
    grades: ['ALL', 'Class 6', 'Class 7', 'Class 8'],
    subjects: ['ALL', 'Math and Science', 'Science', 'Math'],
    grants: store.grants,
  };
}

export function getDashboardData(filters: ProgramFilters): DashboardPayload {
  const store = getDataStore();
  const filtered = filterRecords(store.pblRecords, filters);
  const kpis = computeKpis(filtered, filters.grade, filters.subject);
  const riskAssessment = buildRiskAssessment(
    kpis.participationRate,
    kpis.evidenceRate,
    kpis.attendanceRate
  );

  // Month-over-Month movement
  let previousMonth: ReportingMonth | null = null;
  let comparisonCurrentRecords: PblSchoolRecord[] = filtered;
  let comparisonPrevRecords: PblSchoolRecord[] = [];

  if (filters.month === 'ALL') {
    previousMonth = '2025-07';
    comparisonCurrentRecords = filterRecords(store.pblRecords, {
      ...filters,
      month: '2025-09',
    });
    comparisonPrevRecords = filterRecords(store.pblRecords, {
      ...filters,
      month: '2025-07',
    });
  } else {
    previousMonth = getPreviousMonth(filters.month);
    if (previousMonth) {
      comparisonPrevRecords = filterRecords(store.pblRecords, {
        ...filters,
        month: previousMonth,
      });
    }
  }

  let movement: MetricMovement = {
    previousMonth,
    participatingSchoolsDelta: null,
    participationRateDeltaPp: null,
    evidenceRateDeltaPp: null,
    attendanceRateDeltaPp: null,
    totalAttendanceDelta: null,
  };

  if (previousMonth && comparisonPrevRecords.length > 0) {
    const currKpi = computeKpis(comparisonCurrentRecords, filters.grade, filters.subject);
    const prevKpi = computeKpis(comparisonPrevRecords, filters.grade, filters.subject);
    movement = {
      previousMonth,
      participatingSchoolsDelta:
        currKpi.participatingSchools - prevKpi.participatingSchools,
      participationRateDeltaPp:
        Math.round((currKpi.participationRate - prevKpi.participationRate) * 1000) / 10,
      evidenceRateDeltaPp:
        Math.round((currKpi.evidenceRate - prevKpi.evidenceRate) * 1000) / 10,
      attendanceRateDeltaPp:
        Math.round((currKpi.attendanceRate - prevKpi.attendanceRate) * 1000) / 10,
      totalAttendanceDelta: currKpi.totalAttendance - prevKpi.totalAttendance,
    };
  }

  // 3-Month Trend across Jul, Aug, Sep (always reflects current geography/grade/subject filters)
  const trends: TrendPoint[] = MONTHS.map(({ value, label }) => {
    const monthRows = filterRecords(store.pblRecords, {
      ...filters,
      month: value,
    });
    const mKpi = computeKpis(monthRows, filters.grade, filters.subject);
    const mRisk = buildRiskAssessment(
      mKpi.participationRate,
      mKpi.evidenceRate,
      mKpi.attendanceRate
    );
    return {
      month: value,
      monthLabel: label,
      totalSchools: mKpi.totalSchools,
      participatingSchools: mKpi.participatingSchools,
      participationRate: roundPct(mKpi.participationRate),
      evidenceRate: roundPct(mKpi.evidenceRate),
      attendanceRate: roundPct(mKpi.attendanceRate),
      totalEnrollment: mKpi.totalEnrollment,
      totalAttendance: mKpi.totalAttendance,
      overallRisk: mRisk.overallRisk,
    };
  });

  // District & Block performance
  const districts = computeGeographyGroup(
    filtered,
    comparisonPrevRecords,
    'district',
    filters.grade,
    filters.subject
  );
  const blocks = computeGeographyGroup(
    filtered,
    comparisonPrevRecords,
    'block',
    filters.grade,
    filters.subject
  );

  const priorityDistricts = [...districts]
    .sort((a, b) => b.priorityScore - a.priorityScore || a.attendanceRate - b.attendanceRate)
    .slice(0, 8);

  const topDistricts = [...districts]
    .sort(
      (a, b) =>
        RISK_SEVERITY[a.overallRisk] - RISK_SEVERITY[b.overallRisk] ||
        b.attendanceRate + b.evidenceRate + b.participationRate -
          (a.attendanceRate + a.evidenceRate + a.participationRate)
    )
    .slice(0, 8);

  const priorityBlocks = [...blocks]
    .sort((a, b) => b.priorityScore - a.priorityScore || a.attendanceRate - b.attendanceRate)
    .slice(0, 10);

  const topBlocks = [...blocks]
    .sort(
      (a, b) =>
        RISK_SEVERITY[a.overallRisk] - RISK_SEVERITY[b.overallRisk] ||
        b.attendanceRate + b.evidenceRate + b.participationRate -
          (a.attendanceRate + a.evidenceRate + a.participationRate)
    )
    .slice(0, 10);

  // School & District Risk distributions
  const schoolRiskDistribution = computeRiskDistributionFromLevels(
    filtered.map((r) => {
      const slice = getRowSliceMetrics(r, filters.grade, filters.subject);
      if (!slice.participating) return 'Critical';
      const rate =
        slice.enrollment > 0
          ? slice.attendance / (slice.sessionMultiplier * slice.enrollment)
          : 0;
      return classifyRateDeterministic(rate);
    })
  );

  const districtRiskDistribution = computeRiskDistributionFromLevels(
    districts.map((d) => d.overallRisk)
  );

  // Grade Breakdown
  const grades: ('Class 6' | 'Class 7' | 'Class 8')[] = ['Class 6', 'Class 7', 'Class 8'];
  const gradeBreakdown = grades.map((g) => {
    let enrollment = 0;
    let scienceAttendance = 0;
    let mathAttendance = 0;
    let schoolsConducting = 0;

    for (const r of filtered) {
      if (r.conducted && r.classesConducted.includes(g)) schoolsConducting++;
      if (g === 'Class 6') {
        enrollment += r.class6Enrollment;
        scienceAttendance += r.class6SciAttendance;
        mathAttendance += r.class6MathAttendance;
      } else if (g === 'Class 7') {
        enrollment += r.class7Enrollment;
        scienceAttendance += r.class7SciAttendance;
        mathAttendance += r.class7MathAttendance;
      } else {
        enrollment += r.class8Enrollment;
        scienceAttendance += r.class8SciAttendance;
        mathAttendance += r.class8MathAttendance;
      }
    }

    const numerator =
      filters.subject === 'Science'
        ? scienceAttendance
        : filters.subject === 'Math'
        ? mathAttendance
        : scienceAttendance + mathAttendance;
    const mult = filters.subject === 'Science' || filters.subject === 'Math' ? 1 : 2;
    const attendanceRate = enrollment > 0 ? numerator / (mult * enrollment) : 0;

    return {
      grade: g,
      enrollment,
      scienceAttendance,
      mathAttendance,
      attendanceRate,
      schoolsConducting,
      riskLevel: classifyRateDeterministic(attendanceRate),
    };
  });

  // Subject Breakdown
  let totalEnr = 0;
  let totalSci = 0;
  let totalMath = 0;
  for (const r of filtered) {
    if (filters.grade === 'Class 6') {
      totalEnr += r.class6Enrollment;
      totalSci += r.class6SciAttendance;
      totalMath += r.class6MathAttendance;
    } else if (filters.grade === 'Class 7') {
      totalEnr += r.class7Enrollment;
      totalSci += r.class7SciAttendance;
      totalMath += r.class7MathAttendance;
    } else if (filters.grade === 'Class 8') {
      totalEnr += r.class8Enrollment;
      totalSci += r.class8SciAttendance;
      totalMath += r.class8MathAttendance;
    } else {
      totalEnr += r.totalEnrollment;
      totalSci +=
        r.class6SciAttendance + r.class7SciAttendance + r.class8SciAttendance;
      totalMath +=
        r.class6MathAttendance + r.class7MathAttendance + r.class8MathAttendance;
    }
  }

  const sciRate = totalEnr > 0 ? totalSci / totalEnr : 0;
  const mathRate = totalEnr > 0 ? totalMath / totalEnr : 0;

  const subjectBreakdown = [
    {
      subject: 'Science' as const,
      totalAttendance: totalSci,
      totalEnrollment: totalEnr,
      attendanceRate: sciRate,
      riskLevel: classifyRateDeterministic(sciRate),
    },
    {
      subject: 'Math' as const,
      totalAttendance: totalMath,
      totalEnrollment: totalEnr,
      attendanceRate: mathRate,
      riskLevel: classifyRateDeterministic(mathRate),
    },
  ];

  // Data Quality Flags
  const dataQualityFlags: DataQualityFlag[] = filtered
    .filter((r) => r.isEnrollmentOutlier)
    .slice(0, 20)
    .map((r) => ({
      schoolCode: r.schoolCode,
      schoolName: r.schoolName,
      district: r.district,
      block: r.block,
      reportingMonth: r.reportingMonth,
      issue: r.outlierNote || 'Enrollment anomaly detected.',
      impactNote: `Pulls ${r.block} attendance rate downward; verify raw grade enrollment register.`,
    }));

  return {
    filters,
    kpis,
    movement,
    riskAssessment,
    schoolRiskDistribution,
    districtRiskDistribution,
    trends,
    districts: [...districts].sort((a, b) => b.priorityScore - a.priorityScore),
    blocks: [...blocks].sort((a, b) => b.priorityScore - a.priorityScore),
    topDistricts,
    priorityDistricts,
    topBlocks,
    priorityBlocks,
    gradeBreakdown,
    subjectBreakdown,
    dataQualityFlags,
  };
}

export function getFilteredSchools(
  filters: ProgramFilters,
  options: { search?: string; risk?: string; page?: number; pageSize?: number }
): SchoolListResponse {
  const store = getDataStore();
  let rows = filterRecords(store.pblRecords, filters);

  if (options.risk && options.risk !== 'ALL') {
    rows = rows.filter((r) => r.computedRiskStatus === options.risk);
  }

  if (options.search && options.search.trim().length > 0) {
    const q = options.search.trim().toLowerCase();
    rows = rows.filter(
      (r) =>
        r.schoolName.toLowerCase().includes(q) ||
        r.schoolCode.toLowerCase().includes(q) ||
        r.district.toLowerCase().includes(q) ||
        r.block.toLowerCase().includes(q)
    );
  }

  rows.sort((a, b) => {
    const sevDiff =
      RISK_SEVERITY[b.computedRiskStatus] - RISK_SEVERITY[a.computedRiskStatus];
    if (sevDiff !== 0) return sevDiff;
    return a.attendanceRate - b.attendanceRate;
  });

  const pageSize = Math.min(100, Math.max(5, options.pageSize || 25));
  const page = Math.max(1, options.page || 1);
  const start = (page - 1) * pageSize;

  return {
    total: rows.length,
    page,
    pageSize,
    records: rows.slice(start, start + pageSize),
  };
}

function getReviewDueDate(month: MonthFilter, daysOffset: number): string {
  const baseMonth = month === 'ALL' ? '2025-09' : month;
  const [y, m] = baseMonth.split('-').map(Number);
  const nextMonthDate = new Date(Date.UTC(y, m, daysOffset));
  return nextMonthDate.toISOString().slice(0, 10);
}

export function generateDeterministicActions(
  dashboard: DashboardPayload
): RecommendedAction[] {
  const actions: RecommendedAction[] = [];
  const month = dashboard.filters.month;

  // 1. Worst Priority District action
  const topPriorityDistrict = dashboard.priorityDistricts[0];
  if (topPriorityDistrict && topPriorityDistrict.overallRisk !== 'On Track') {
    actions.push({
      id: `ACT_DIST_${topPriorityDistrict.name.replace(/\s+/g, '_')}`,
      title: `Conduct targeted review & attendance recovery plan in ${topPriorityDistrict.name}`,
      owner: 'District Program Lead',
      priority:
        topPriorityDistrict.overallRisk === 'Critical' ||
        topPriorityDistrict.overallRisk === 'At Risk'
          ? 'P1 - Immediate'
          : 'P2 - High',
      dueDate: getReviewDueDate(month, 10),
      status: 'Open',
      scopeType: 'District',
      geographyOrScope: topPriorityDistrict.name,
      linkedMetric: `${topPriorityDistrict.limitingIndicator}: ${fmtPct(
        topPriorityDistrict.limitingIndicator === 'Attendance'
          ? topPriorityDistrict.attendanceRate
          : topPriorityDistrict.limitingIndicator === 'Evidence Submission'
          ? topPriorityDistrict.evidenceRate
          : topPriorityDistrict.participationRate
      )} (${topPriorityDistrict.overallRisk})`,
      rationale: topPriorityDistrict.riskReason,
    });
  }

  // 2. Worst Priority Block action
  const topPriorityBlock = dashboard.priorityBlocks[0];
  if (topPriorityBlock && topPriorityBlock.overallRisk !== 'On Track') {
    actions.push({
      id: `ACT_BLK_${topPriorityBlock.name.replace(/[^a-zA-Z0-9]+/g, '_')}`,
      title: `Deploy field mentoring visits across lagging schools in ${topPriorityBlock.name}`,
      owner: 'Block Field Coordinator',
      priority:
        topPriorityBlock.overallRisk === 'Critical'
          ? 'P1 - Immediate'
          : 'P2 - High',
      dueDate: getReviewDueDate(month, 14),
      status: 'Open',
      scopeType: 'Block',
      geographyOrScope: topPriorityBlock.name,
      linkedMetric: `Attendance ${fmtPct(topPriorityBlock.attendanceRate)} | Evidence ${fmtPct(
        topPriorityBlock.evidenceRate
      )} (${topPriorityBlock.totalSchools} schools)`,
      rationale: topPriorityBlock.riskReason,
    });
  }

  // 3. Evidence-to-Participation conversion gap
  const evidenceGapPp =
    Math.round(
      (dashboard.kpis.participationRate - dashboard.kpis.evidenceRate) * 1000
    ) / 10;
  const missingEvidenceCount = Math.max(
    0,
    dashboard.kpis.participatingSchools - dashboard.kpis.evidenceSchools
  );
  if (missingEvidenceCount > 0) {
    actions.push({
      id: `ACT_EVID_CONV_${month}`,
      title: `Close evidence upload gap for ${missingEvidenceCount.toLocaleString()} participating schools without proof`,
      owner: 'M&E Lead',
      priority: evidenceGapPp >= 15 ? 'P1 - Immediate' : 'P2 - High',
      dueDate: getReviewDueDate(month, 8),
      status: 'In Progress',
      scopeType: 'Subject',
      geographyOrScope:
        dashboard.filters.district === 'ALL'
          ? 'All Filtered Districts'
          : dashboard.filters.district,
      linkedMetric: `Evidence ${fmtPct(dashboard.kpis.evidenceRate)} vs Participation ${fmtPct(
        dashboard.kpis.participationRate
      )} (${evidenceGapPp.toFixed(1)} pp drop-off)`,
      rationale: `${missingEvidenceCount.toLocaleString()} schools conducted PBL sessions but did not submit project evidence, creating avoidable reporting risk.`,
    });
  }

  // 4. Lowest Grade attendance action
  const lowestGrade = [...dashboard.gradeBreakdown].sort(
    (a, b) => a.attendanceRate - b.attendanceRate
  )[0];
  if (lowestGrade && lowestGrade.riskLevel !== 'On Track') {
    actions.push({
      id: `ACT_GRADE_${lowestGrade.grade.replace(/\s+/g, '_')}`,
      title: `Run teacher facilitation refresher focused on ${lowestGrade.grade} student attendance`,
      owner: 'Academic Pedagogy Specialist',
      priority:
        lowestGrade.riskLevel === 'At Risk' || lowestGrade.riskLevel === 'Critical'
          ? 'P2 - High'
          : 'P3 - Standard',
      dueDate: getReviewDueDate(month, 18),
      status: 'Open',
      scopeType: 'Grade',
      geographyOrScope: lowestGrade.grade,
      linkedMetric: `${lowestGrade.grade} Attendance: ${fmtPct(
        lowestGrade.attendanceRate
      )} (${lowestGrade.riskLevel})`,
      rationale: `${lowestGrade.grade} has the lowest attendance across Classes 6–8 (${lowestGrade.enrollment.toLocaleString()} enrolled), trailing the 75.0% On Track benchmark by ${Math.max(
        0,
        Math.round((0.75 - lowestGrade.attendanceRate) * 1000) / 10
      ).toFixed(1)} pp.`,
    });
  }

  // 5. Data quality or Grant reporting reconciliation action
  if (dashboard.dataQualityFlags.length > 0) {
    const sample = dashboard.dataQualityFlags[0];
    actions.push({
      id: `ACT_DQ_${sample.schoolCode}`,
      title: `Audit anomalous grade enrollment entries flagged in ${dashboard.dataQualityFlags.length} school record(s)`,
      owner: 'Data & MIS Analyst',
      priority: 'P2 - High',
      dueDate: getReviewDueDate(month, 12),
      status: 'Open',
      scopeType: 'Grant',
      geographyOrScope: `${sample.district} (${sample.schoolCode})`,
      linkedMetric: `${dashboard.dataQualityFlags.length} school(s) >1,000 single-grade enrollment`,
      rationale: `Example: ${sample.schoolName} (${sample.schoolCode}) in ${sample.block}. Verifying extreme enrollment values will prevent artificial distortion in block/grant attendance denominators.`,
    });
  } else {
    actions.push({
      id: `ACT_GRANT_PACK_${month}`,
      title: `Finalize donor grant evidence pack and align milestone sign-off before monthly due date`,
      owner: 'Grants & Partnerships Lead',
      priority: 'P3 - Standard',
      dueDate: getReviewDueDate(month, 10),
      status: 'Open',
      scopeType: 'Grant',
      geographyOrScope: 'Active Grants (AA, BB, CC)',
      linkedMetric: `Overall Attendance ${fmtPct(dashboard.kpis.attendanceRate)} (${
        dashboard.riskAssessment.overallRisk
      })`,
      rationale: `Attach verified monthly district outcomes, finance utilization notes, and synthetic media records to support donor review cycles.`,
    });
  }

  return actions.slice(0, 5);
}

export function getMonthlyReviewSummary(
  filters: ProgramFilters
): MonthlyReviewSummaryPayload {
  const dashboard = getDashboardData(filters);
  const scopeParts: string[] = [formatMonthLabel(filters.month)];
  if (filters.district !== 'ALL') scopeParts.push(filters.district);
  if (filters.block !== 'ALL') scopeParts.push(filters.block);
  if (filters.grade !== 'ALL') scopeParts.push(filters.grade);
  if (filters.subject !== 'ALL') scopeParts.push(filters.subject);
  const scopeLabel = scopeParts.join(' · ');

  const { kpis, movement, riskAssessment } = dashboard;

  // Achievements
  const achievements: string[] = [];
  if (kpis.participationRate >= 0.75) {
    achievements.push(
      `Strong PBL reach: ${kpis.participatingSchools.toLocaleString()} of ${kpis.totalSchools.toLocaleString()} schools (${fmtPct(
        kpis.participationRate
      )}) conducted PBL sessions, exceeding the 75.0% On Track benchmark.`
    );
  } else {
    achievements.push(
      `${kpis.participatingSchools.toLocaleString()} of ${kpis.totalSchools.toLocaleString()} schools (${fmtPct(
        kpis.participationRate
      )}) delivered PBL sessions across the selected scope.`
    );
  }
  if (kpis.evidenceRate >= 0.75) {
    achievements.push(
      `Evidence compliance reached ${fmtPct(kpis.evidenceRate)} (${kpis.evidenceSchools.toLocaleString()} schools), crossing the On Track threshold.`
    );
  }
  if (dashboard.topDistricts.length > 0) {
    const topTwo = dashboard.topDistricts
      .slice(0, 2)
      .map(
        (d) =>
          `${d.name} (${fmtPct(d.participationRate)} participation, ${fmtPct(
            d.attendanceRate
          )} attendance)`
      )
      .join(' and ');
    achievements.push(`Top-performing districts: ${topTwo}.`);
  }
  const onTrackSchools = dashboard.schoolRiskDistribution.onTrack;
  if (onTrackSchools > 0 && kpis.totalSchools > 0) {
    achievements.push(
      `${onTrackSchools.toLocaleString()} schools (${fmtPct(
        onTrackSchools / kpis.totalSchools
      )}) achieved On Track (>=75%) student PBL attendance.`
    );
  }

  // Month-over-Month Highlights
  const momHighlights: string[] = [];
  if (movement.previousMonth) {
    const prevLabel = formatMonthLabel(movement.previousMonth);
    const sign = (v: number | null) =>
      v === null ? 'N/A' : `${v >= 0 ? '+' : ''}${v.toFixed(1)} pp`;
    momHighlights.push(
      `Participation rate moved ${sign(
        movement.participationRateDeltaPp
      )} vs ${prevLabel} (${
        movement.participatingSchoolsDelta !== null
          ? `${movement.participatingSchoolsDelta >= 0 ? '+' : ''}${movement.participatingSchoolsDelta.toLocaleString()} schools`
          : 'N/A'
      }).`
    );
    momHighlights.push(
      `Evidence submission moved ${sign(movement.evidenceRateDeltaPp)} vs ${prevLabel}, currently at ${fmtPct(
        kpis.evidenceRate
      )}.`
    );
    momHighlights.push(
      `Overall PBL attendance moved ${sign(
        movement.attendanceRateDeltaPp
      )} vs ${prevLabel} (${
        movement.totalAttendanceDelta !== null
          ? `${movement.totalAttendanceDelta >= 0 ? '+' : ''}${movement.totalAttendanceDelta.toLocaleString()} session attendances`
          : 'N/A'
      }).`
    );
  } else {
    momHighlights.push(
      `${formatMonthLabel(
        filters.month
      )} is the baseline reporting period in the 3-month dataset; month-over-month deltas become available from August 2025 onward.`
    );
  }

  // Key Risks
  const keyRisks: string[] = [];
  for (const ind of riskAssessment.indicators) {
    if (ind.riskLevel !== 'On Track') {
      keyRisks.push(ind.explanation);
    }
  }
  const nonConducted = kpis.totalSchools - kpis.participatingSchools;
  if (nonConducted > 0) {
    keyRisks.push(
      `${nonConducted.toLocaleString()} school(s) did not conduct PBL in this period (classified Critical) and require direct block follow-up.`
    );
  }
  const missingEvidence = Math.max(0, kpis.participatingSchools - kpis.evidenceSchools);
  if (missingEvidence > 0) {
    keyRisks.push(
      `${missingEvidence.toLocaleString()} participating schools have not uploaded evidence (${fmtPct(
        kpis.participationRate - kpis.evidenceRate
      )} gap between delivery and documentation).`
    );
  }
  if (dashboard.dataQualityFlags.length > 0) {
    keyRisks.push(
      `${dashboard.dataQualityFlags.length} school record(s) show single-grade enrollment >1,000 students, which depresses computed attendance rates in affected blocks.`
    );
  }

  // Leadership Discussion Points
  const discussionPoints: string[] = [];
  const leadRiskDistrict = dashboard.priorityDistricts[0];
  const leadRiskBlock = dashboard.priorityBlocks[0];
  if (leadRiskDistrict) {
    discussionPoints.push(
      `What field constraints explain ${leadRiskDistrict.name} remaining ${leadRiskDistrict.overallRisk} (${leadRiskDistrict.limitingIndicator} at ${fmtPct(
        leadRiskDistrict.limitingIndicator === 'Attendance'
          ? leadRiskDistrict.attendanceRate
          : leadRiskDistrict.limitingIndicator === 'Evidence Submission'
          ? leadRiskDistrict.evidenceRate
          : leadRiskDistrict.participationRate
      )}), and what mentoring capacity can be reallocated next month?`
    );
  }
  if (leadRiskBlock) {
    discussionPoints.push(
      `Can block coordinators prioritize school-level visits in ${leadRiskBlock.name} (${leadRiskBlock.totalSchools} schools, ${fmtPct(
        leadRiskBlock.attendanceRate
      )} attendance) before the next monthly review cycle?`
    );
  }
  discussionPoints.push(
    `Participation (${fmtPct(kpis.participationRate)}) outpaces attendance (${fmtPct(
      kpis.attendanceRate
    )}) by ${(roundPct(kpis.participationRate) - roundPct(kpis.attendanceRate)).toFixed(
      1
    )} pp — how do we shift focus from school-level activation to classroom-level student turnout?`
  );
  if (missingEvidence > 0) {
    discussionPoints.push(
      `Which operational friction points are delaying evidence uploads in ${missingEvidence.toLocaleString()} participating schools, and can M&E simplify submission reminders?`
    );
  }
  if (dashboard.dataQualityFlags.length > 0) {
    discussionPoints.push(
      `Should MIS validate and correct the ${dashboard.dataQualityFlags.length} flagged enrollment outlier records before the next donor reporting cycle?`
    );
  }

  const recommendedActions = generateDeterministicActions(dashboard);

  const mdLines = [
    `# Monthly PBL Program Review Brief — ${scopeLabel}`,
    ``,
    `> Deterministic Program Intelligence Summary (Synthetic Assessment Data)`,
    ``,
    `## Key Performance Indicators`,
    `- **Overall Risk Classification:** ${riskAssessment.overallRisk} (${riskAssessment.summaryExplanation})`,
    `- **Schools Participating:** ${kpis.participatingSchools.toLocaleString()} / ${kpis.totalSchools.toLocaleString()} (${fmtPct(kpis.participationRate)})`,
    `- **Evidence Submitted:** ${kpis.evidenceSchools.toLocaleString()} / ${kpis.totalSchools.toLocaleString()} (${fmtPct(kpis.evidenceRate)})`,
    `- **Total Enrollment:** ${kpis.totalEnrollment.toLocaleString()}`,
    `- **Total PBL Attendance:** ${kpis.totalAttendance.toLocaleString()} (${fmtPct(kpis.attendanceRate)})`,
    ``,
    `## Key Achievements`,
    ...achievements.map((a) => `- ${a}`),
    ``,
    `## Month-over-Month Movement`,
    ...momHighlights.map((m) => `- ${m}`),
    ``,
    `## Priority Risks & Gaps`,
    ...(keyRisks.length > 0 ? keyRisks.map((r) => `- ${r}`) : ['- No critical or lagging indicators detected.']),
    ``,
    `## Priority Districts for Follow-Up`,
    ...dashboard.priorityDistricts.slice(0, 5).map(
      (d) =>
        `- **${d.name}** (${d.overallRisk}): Participation ${fmtPct(
          d.participationRate
        )}, Evidence ${fmtPct(d.evidenceRate)}, Attendance ${fmtPct(d.attendanceRate)} — ${d.limitingIndicator} lagging.`
    ),
    ``,
    `## Leadership Discussion Points`,
    ...discussionPoints.map((p, idx) => `${idx + 1}. ${p}`),
    ``,
    `## Recommended Next Actions`,
    ...recommendedActions.map(
      (a) =>
        `- **[${a.priority}]** ${a.title} — *Owner:* ${a.owner} | *Due:* ${a.dueDate} | *Metric:* ${a.linkedMetric}`
    ),
  ];

  return {
    month: filters.month,
    scopeLabel,
    kpis,
    movement,
    riskAssessment,
    achievements,
    momHighlights,
    keyRisks,
    priorityDistricts: dashboard.priorityDistricts.slice(0, 5),
    priorityBlocks: dashboard.priorityBlocks.slice(0, 6),
    discussionPoints,
    recommendedActions,
    markdownExport: mdLines.join('\n'),
  };
}

export function getGrantFactPacket(
  grantId: string,
  month: ReportingMonth
): GrantFactPacket | null {
  const store = getDataStore();
  const profile = store.grants.find((g) => g.grantId === grantId);
  if (!profile) return null;

  const performance = store.grantPerformance.find(
    (p) => p.grantId === grantId && p.reportingMonth === month
  );
  if (!performance) return null;

  const prevMonth = getPreviousMonth(month);
  const previousMonthPerformance = prevMonth
    ? store.grantPerformance.find(
        (p) => p.grantId === grantId && p.reportingMonth === prevMonth
      ) || null
    : null;

  const financeLines = store.grantFinance
    .filter((f) => f.grantId === grantId && f.reportingMonth === month)
    .map((f) => f.line);

  const totalApprovedUnits = financeLines.reduce(
    (s, l) => s + l.approvedBudgetUnits,
    0
  );
  const totalMonthlyUtilizedUnits = financeLines.reduce(
    (s, l) => s + l.monthlyUtilizedUnits,
    0
  );
  const totalCumulativeUtilizedUnits = financeLines.reduce(
    (s, l) => s + l.cumulativeUtilizedUnits,
    0
  );
  const aggregateUtilizationRate =
    totalApprovedUnits > 0
      ? totalCumulativeUtilizedUnits / totalApprovedUnits
      : 0;

  const riskAssessment = buildRiskAssessment(
    performance.pblCompletionRate,
    performance.evidenceSubmissionRate,
    performance.attendanceRate
  );

  // Cross-check live primary PBL records for the grant's covered districts
  const coveredSet = new Set(profile.coveredDistricts);
  const coveredCurrentRows = store.pblRecords.filter(
    (r) => r.reportingMonth === month && coveredSet.has(r.district)
  );
  const coveredPrevRows = prevMonth
    ? store.pblRecords.filter(
        (r) => r.reportingMonth === prevMonth && coveredSet.has(r.district)
      )
    : [];

  const coveredDistrictMetrics = computeGeographyGroup(
    coveredCurrentRows,
    coveredPrevRows,
    'district',
    'ALL',
    'ALL'
  ).sort((a, b) => b.priorityScore - a.priorityScore);

  const allGrantMediaAssets = store.mediaAssets.filter(
    (m) => m.grantId === grantId
  );
  const mediaAssetsForMonth = allGrantMediaAssets.filter(
    (m) => m.reportingMonth === month
  );

  // Deterministic traceable source facts
  const sourceFacts: GrantFactPacket['sourceFacts'] = [
    {
      id: 'F1',
      category: 'Performance',
      label: 'PBL Completion Rate',
      value: `${fmtPct(performance.pblCompletionRate)} (${performance.schoolsCompletedPbl.toLocaleString()} of ${performance.sampledSchoolRecords.toLocaleString()} schools)`,
      source: '02_Grant_Performance_and_Report_Material.csv',
    },
    {
      id: 'F2',
      category: 'Performance',
      label: 'Evidence Submission Rate',
      value: `${fmtPct(performance.evidenceSubmissionRate)} (${performance.schoolsWithEvidence.toLocaleString()} of ${performance.sampledSchoolRecords.toLocaleString()} schools)`,
      source: '02_Grant_Performance_and_Report_Material.csv',
    },
    {
      id: 'F3',
      category: 'Performance',
      label: 'Overall PBL Attendance Rate',
      value: `${fmtPct(performance.attendanceRate)} (${performance.totalAttendance.toLocaleString()} session attendances across ${performance.totalEnrollment.toLocaleString()} enrolled students)`,
      source: '02_Grant_Performance_and_Report_Material.csv',
    },
    {
      id: 'F4',
      category: 'Performance',
      label: 'Deterministic Risk Status',
      value: `${riskAssessment.overallRisk} (Limiting indicator: ${riskAssessment.limitingIndicator})`,
      source: 'Deterministic Risk Engine (On Track >=75%, Behind 60–74.9%, At Risk 35–59.9%, Critical <35%)',
    },
    {
      id: 'F5',
      category: 'Finance',
      label: 'Cumulative Budget Utilization',
      value: `${fmtPct(aggregateUtilizationRate)} (${totalCumulativeUtilizedUnits.toLocaleString()} of ${totalApprovedUnits.toLocaleString()} approved synthetic units; ${totalMonthlyUtilizedUnits.toLocaleString()} units in ${month})`,
      source: '01_Grant_Profile_and_Finance.csv',
    },
    {
      id: 'F6',
      category: 'Milestone',
      label: 'Milestone Status',
      value: performance.milestones
        .map((m) => `${m.name}: ${m.status} (${m.owner})`)
        .join(' | '),
      source: '02_Grant_Performance_and_Report_Material.csv',
    },
    {
      id: 'F7',
      category: 'Geography',
      label: 'Covered Districts Breakdown',
      value: coveredDistrictMetrics
        .map(
          (d) =>
            `${d.name}: ${fmtPct(d.participationRate)} completion, ${fmtPct(
              d.evidenceRate
            )} evidence, ${fmtPct(d.attendanceRate)} attendance (${d.overallRisk})`
        )
        .join('; '),
      source: `Primary PBL School Response CSV (${month})`,
    },
  ];

  if (previousMonthPerformance) {
    const compDelta =
      Math.round(
        (performance.pblCompletionRate -
          previousMonthPerformance.pblCompletionRate) *
          1000
      ) / 10;
    const evidDelta =
      Math.round(
        (performance.evidenceSubmissionRate -
          previousMonthPerformance.evidenceSubmissionRate) *
          1000
      ) / 10;
    const attDelta =
      Math.round(
        (performance.attendanceRate - previousMonthPerformance.attendanceRate) *
          1000
      ) / 10;
    sourceFacts.push({
      id: 'F8',
      category: 'Performance',
      label: `Month-over-Month Movement vs ${previousMonthPerformance.reportingMonth}`,
      value: `Completion ${compDelta >= 0 ? '+' : ''}${compDelta.toFixed(
        1
      )} pp | Evidence ${evidDelta >= 0 ? '+' : ''}${evidDelta.toFixed(
        1
      )} pp | Attendance ${attDelta >= 0 ? '+' : ''}${attDelta.toFixed(1)} pp`,
      source: '02_Grant_Performance_and_Report_Material.csv',
    });
  }

  // Deterministic grant-specific actions
  const worstCovered = coveredDistrictMetrics[0];
  const grantActions: RecommendedAction[] = [];

  if (worstCovered && worstCovered.overallRisk !== 'On Track') {
    grantActions.push({
      id: `GACT_${grantId}_DIST`,
      title: `Prioritize attendance and facilitation mentoring in ${worstCovered.name} under ${profile.grantName}`,
      owner: 'District Program Lead',
      priority:
        worstCovered.overallRisk === 'At Risk' ||
        worstCovered.overallRisk === 'Critical'
          ? 'P1 - Immediate'
          : 'P2 - High',
      dueDate: performance.reportDueDate,
      status: 'Open',
      scopeType: 'Grant',
      geographyOrScope: `${profile.donor} · ${worstCovered.name}`,
      linkedMetric: `${worstCovered.limitingIndicator}: ${fmtPct(
        worstCovered.attendanceRate
      )} attendance (${worstCovered.overallRisk})`,
      rationale: worstCovered.riskReason,
    });
  }

  const lowestBudgetLine = [...financeLines].sort(
    (a, b) => a.cumulativeUtilizationRate - b.cumulativeUtilizationRate
  )[0];
  if (lowestBudgetLine) {
    grantActions.push({
      id: `GACT_${grantId}_FIN`,
      title: `Review pacing on "${lowestBudgetLine.budgetLine}" budget line (${fmtPct(
        lowestBudgetLine.cumulativeUtilizationRate
      )} utilized)`,
      owner: 'Grants Finance Officer',
      priority: 'P3 - Standard',
      dueDate: performance.reportDueDate,
      status: 'Open',
      scopeType: 'Grant',
      geographyOrScope: `${profile.donor} · Finance`,
      linkedMetric: `${lowestBudgetLine.cumulativeUtilizedUnits}/${lowestBudgetLine.approvedBudgetUnits} synthetic units (${lowestBudgetLine.financeNote})`,
      rationale: `Lowest cumulative utilization line among the 5 approved budget categories for ${month}; align remaining field spend with Q3 closure.`,
    });
  }

  const missingAssetCount = allGrantMediaAssets.filter(
    (m) => !m.assetAvailable
  ).length;
  if (missingAssetCount > 0) {
    grantActions.push({
      id: `GACT_${grantId}_MEDIA`,
      title: `Verify missing image binary for indexed recognition record before donor appendix export`,
      owner: 'M&E Lead',
      priority: 'P2 - High',
      dueDate: performance.reportDueDate,
      status: 'Open',
      scopeType: 'Grant',
      geographyOrScope: `${profile.donor} · Evidence Index`,
      linkedMetric: `${missingAssetCount} indexed media record missing file binary`,
      rationale: `Record indexed in 03_Evidence_and_Media_Index.csv has metadata but no uploaded PNG in the synthetic media package.`,
    });
  }

  return {
    profile,
    month,
    performance,
    previousMonthPerformance,
    financeLines,
    financeTotals: {
      totalApprovedUnits,
      totalMonthlyUtilizedUnits,
      totalCumulativeUtilizedUnits,
      aggregateUtilizationRate,
    },
    riskAssessment,
    coveredDistrictMetrics,
    mediaAssetsForMonth,
    allGrantMediaAssets,
    sourceFacts,
    grantActions,
  };
}
