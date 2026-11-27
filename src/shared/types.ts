export type RiskLevel = 'On Track' | 'Behind' | 'At Risk' | 'Critical';

export type ReportingMonth = '2025-07' | '2025-08' | '2025-09';
export type MonthFilter = ReportingMonth | 'ALL';
export type GradeFilter = 'ALL' | 'Class 6' | 'Class 7' | 'Class 8';
export type SubjectFilter = 'ALL' | 'Math' | 'Science' | 'Math and Science';

export interface ProgramFilters {
  month: MonthFilter;
  district: string;
  block: string;
  grade: GradeFilter;
  subject: SubjectFilter;
}

export interface PblSchoolRecord {
  id: string;
  reportingMonth: ReportingMonth;
  timestamp: string;
  schoolName: string;
  schoolCode: string;
  district: string;
  block: string;
  conducted: boolean;
  evidenceSubmitted: boolean;
  classesConductedRaw: string;
  classesConducted: ('Class 6' | 'Class 7' | 'Class 8')[];
  subjectRaw: string;
  class6Enrollment: number;
  class6SciAttendance: number;
  class6MathAttendance: number;
  class7Enrollment: number;
  class7SciAttendance: number;
  class7MathAttendance: number;
  class8Enrollment: number;
  class8SciAttendance: number;
  class8MathAttendance: number;
  totalEnrollment: number;
  totalAttendance: number;
  attendanceRate: number;
  csvRiskStatus: RiskLevel;
  computedRiskStatus: RiskLevel;
  isEnrollmentOutlier: boolean;
  outlierNote: string | null;
}

export interface IndicatorRisk {
  indicator: 'Participation' | 'Evidence Submission' | 'Attendance';
  rate: number;
  riskLevel: RiskLevel;
  gapToOnTrackPp: number;
  explanation: string;
}

export interface RiskAssessment {
  overallRisk: RiskLevel;
  limitingIndicator: 'Participation' | 'Evidence Submission' | 'Attendance';
  indicators: IndicatorRisk[];
  summaryExplanation: string;
}

export interface KpiMetrics {
  totalSchools: number;
  participatingSchools: number;
  participationRate: number;
  evidenceSchools: number;
  evidenceRate: number;
  totalEnrollment: number;
  totalAttendance: number;
  attendanceRate: number;
  attendanceFormulaNote: string;
}

export interface MetricMovement {
  previousMonth: ReportingMonth | null;
  participatingSchoolsDelta: number | null;
  participationRateDeltaPp: number | null;
  evidenceRateDeltaPp: number | null;
  attendanceRateDeltaPp: number | null;
  totalAttendanceDelta: number | null;
}

export interface TrendPoint {
  month: ReportingMonth;
  monthLabel: string;
  totalSchools: number;
  participatingSchools: number;
  participationRate: number;
  evidenceRate: number;
  attendanceRate: number;
  totalEnrollment: number;
  totalAttendance: number;
  overallRisk: RiskLevel;
}

export interface GeographyPerformance {
  name: string;
  district: string;
  level: 'district' | 'block';
  totalSchools: number;
  participatingSchools: number;
  participationRate: number;
  evidenceSchools: number;
  evidenceRate: number;
  totalEnrollment: number;
  totalAttendance: number;
  attendanceRate: number;
  overallRisk: RiskLevel;
  limitingIndicator: 'Participation' | 'Evidence Submission' | 'Attendance';
  riskReason: string;
  priorityScore: number;
  momAttendanceDeltaPp: number | null;
  momEvidenceDeltaPp: number | null;
  momParticipationDeltaPp: number | null;
  outlierCount: number;
}

export interface RiskDistribution {
  onTrack: number;
  behind: number;
  atRisk: number;
  critical: number;
}

export interface DataQualityFlag {
  schoolCode: string;
  schoolName: string;
  district: string;
  block: string;
  reportingMonth: ReportingMonth;
  issue: string;
  impactNote: string;
}

export interface DashboardPayload {
  filters: ProgramFilters;
  kpis: KpiMetrics;
  movement: MetricMovement;
  riskAssessment: RiskAssessment;
  schoolRiskDistribution: RiskDistribution;
  districtRiskDistribution: RiskDistribution;
  trends: TrendPoint[];
  districts: GeographyPerformance[];
  blocks: GeographyPerformance[];
  topDistricts: GeographyPerformance[];
  priorityDistricts: GeographyPerformance[];
  topBlocks: GeographyPerformance[];
  priorityBlocks: GeographyPerformance[];
  gradeBreakdown: {
    grade: 'Class 6' | 'Class 7' | 'Class 8';
    enrollment: number;
    scienceAttendance: number;
    mathAttendance: number;
    attendanceRate: number;
    schoolsConducting: number;
    riskLevel: RiskLevel;
  }[];
  subjectBreakdown: {
    subject: 'Science' | 'Math';
    totalAttendance: number;
    totalEnrollment: number;
    attendanceRate: number;
    riskLevel: RiskLevel;
  }[];
  dataQualityFlags: DataQualityFlag[];
}

export interface FilterOptionsPayload {
  months: { value: ReportingMonth; label: string }[];
  districts: string[];
  blocksByDistrict: Record<string, string[]>;
  allBlocks: string[];
  grades: GradeFilter[];
  subjects: SubjectFilter[];
  grants: GrantOption[];
}

export interface RecommendedAction {
  id: string;
  title: string;
  owner: string;
  priority: 'P1 - Immediate' | 'P2 - High' | 'P3 - Standard';
  dueDate: string;
  status: 'Open' | 'In Progress' | 'Completed';
  scopeType: 'District' | 'Block' | 'Grade' | 'Subject' | 'Grant';
  geographyOrScope: string;
  linkedMetric: string;
  rationale: string;
}

export interface MonthlyReviewSummaryPayload {
  month: MonthFilter;
  scopeLabel: string;
  kpis: KpiMetrics;
  movement: MetricMovement;
  riskAssessment: RiskAssessment;
  achievements: string[];
  momHighlights: string[];
  keyRisks: string[];
  priorityDistricts: GeographyPerformance[];
  priorityBlocks: GeographyPerformance[];
  discussionPoints: string[];
  recommendedActions: RecommendedAction[];
  markdownExport: string;
}

export interface GrantOption {
  grantId: string;
  donor: string;
  grantName: string;
  periodStart: string;
  periodEnd: string;
  coveredDistricts: string[];
}

export interface GrantFinanceLine {
  budgetLine: string;
  approvedBudgetUnits: number;
  monthlyUtilizedUnits: number;
  cumulativeUtilizedUnits: number;
  cumulativeUtilizationRate: number;
  financeNote: string;
}

export interface GrantMilestone {
  name: string;
  status: string;
  owner: string;
}

export interface GrantPerformanceRecord {
  grantId: string;
  donor: string;
  grantName: string;
  reportingMonth: ReportingMonth;
  periodEndDate: string;
  reportDueDate: string;
  reportStatus: string;
  coveredDistricts: string[];
  sampledSchoolRecords: number;
  schoolsCompletedPbl: number;
  pblCompletionRate: number;
  schoolsWithEvidence: number;
  evidenceSubmissionRate: number;
  totalEnrollment: number;
  totalAttendance: number;
  attendanceRate: number;
  riskStatus: RiskLevel;
  milestoneSummaryRaw: string;
  milestones: GrantMilestone[];
  draftReportText: string;
}

export interface EvidenceMediaAsset {
  recordId: string;
  recordType: 'image' | 'news_clipping';
  grantId: string;
  donor: string;
  reportingMonth: ReportingMonth;
  district: string;
  title: string;
  summaryOrCaption: string;
  fileName: string;
  relativePath: string;
  assetUrl: string | null;
  assetAvailable: boolean;
  usageNote: string;
}

export interface GrantFactPacket {
  profile: GrantOption;
  month: ReportingMonth;
  performance: GrantPerformanceRecord;
  previousMonthPerformance: GrantPerformanceRecord | null;
  financeLines: GrantFinanceLine[];
  financeTotals: {
    totalApprovedUnits: number;
    totalMonthlyUtilizedUnits: number;
    totalCumulativeUtilizedUnits: number;
    aggregateUtilizationRate: number;
  };
  riskAssessment: RiskAssessment;
  coveredDistrictMetrics: GeographyPerformance[];
  mediaAssetsForMonth: EvidenceMediaAsset[];
  allGrantMediaAssets: EvidenceMediaAsset[];
  sourceFacts: {
    id: string;
    category: 'Performance' | 'Finance' | 'Milestone' | 'Geography' | 'Evidence';
    label: string;
    value: string;
    source: string;
  }[];
  grantActions: RecommendedAction[];
}

export interface NarrativeResponse {
  mode: 'deterministic' | 'ai';
  modelUsed: string | null;
  generatedAt: string;
  scopeLabel: string;
  title: string;
  sections: {
    heading: string;
    body: string;
  }[];
  sourceFacts: {
    id: string;
    category: string;
    label: string;
    value: string;
    source: string;
  }[];
  citedAssets: {
    recordId: string;
    title: string;
    reportingMonth: string;
    recordType: string;
    usageNote: string;
  }[];
  markdownText: string;
  disclaimer: string;
}

export interface SchoolListResponse {
  total: number;
  page: number;
  pageSize: number;
  records: PblSchoolRecord[];
}
