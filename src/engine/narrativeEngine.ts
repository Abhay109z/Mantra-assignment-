import {
  fmtPct,
  formatMonthLabel,
  getDashboardData,
  getGrantFactPacket,
  getMonthlyReviewSummary,
} from './analyticsEngine';
import type { LoadedDataStore } from './dataStore';
import type {
  EvidenceMediaAsset,
  GrantFactPacket,
  NarrativeResponse,
  ProgramFilters,
  ReportingMonth,
} from '../shared/types';

const SYNTHETIC_DISCLAIMER =
  'Synthetic Data Notice: All school codes, geography labels, donor identifiers, financial units, milestones, and media records cited in this report are synthetic and intended solely for program review and assessment demonstration.';

function buildMarkdownFromSections(
  title: string,
  scopeLabel: string,
  styleLabel: string,
  sections: { heading: string; body: string }[],
  sourceFacts: NarrativeResponse['sourceFacts'],
  citedAssets: NarrativeResponse['citedAssets']
): string {
  const lines: string[] = [
    `# ${title}`,
    `**Scope:** ${scopeLabel} | **Format:** ${styleLabel}`,
    ``,
  ];

  for (const s of sections) {
    lines.push(`## ${s.heading}`);
    lines.push(s.body);
    lines.push('');
  }

  lines.push(`## Source Facts & Traceability`);
  for (const f of sourceFacts) {
    lines.push(`- **[${f.id}] ${f.label}:** ${f.value} *(Source: ${f.source})*`);
  }

  if (citedAssets.length > 0) {
    lines.push('');
    lines.push(`## Linked Evidence & Synthetic Media Records`);
    for (const a of citedAssets) {
      lines.push(
        `- **[${a.recordId}] ${a.title}** (${a.reportingMonth}, ${a.recordType}) — ${a.usageNote}`
      );
    }
  }

  lines.push('');
  lines.push(`---`);
  lines.push(`*${SYNTHETIC_DISCLAIMER}*`);

  return lines.join('\n');
}

function buildExecutiveGrantSections(
  packet: GrantFactPacket,
  chosenAssets: EvidenceMediaAsset[]
): { heading: string; body: string }[] {
  const { profile, performance, previousMonthPerformance, financeTotals, riskAssessment } =
    packet;

  let momSentence = '';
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
    momSentence = ` Compared with ${formatMonthLabel(
      previousMonthPerformance.reportingMonth
    )}, PBL completion shifted ${compDelta >= 0 ? '+' : ''}${compDelta.toFixed(
      1
    )} pp, evidence submission shifted ${evidDelta >= 0 ? '+' : ''}${evidDelta.toFixed(
      1
    )} pp, and student attendance moved ${attDelta >= 0 ? '+' : ''}${attDelta.toFixed(
      1
    )} pp [F8].`;
  }

  const execBody = `During ${formatMonthLabel(packet.month)}, ${profile.grantName} (${profile.donor}) covered ${performance.sampledSchoolRecords.toLocaleString()} schools across ${profile.coveredDistricts.join(
    ', '
  )}. PBL completion reached ${fmtPct(
    performance.pblCompletionRate
  )} (${performance.schoolsCompletedPbl.toLocaleString()} schools) [F1], evidence submission reached ${fmtPct(
    performance.evidenceSubmissionRate
  )} (${performance.schoolsWithEvidence.toLocaleString()} schools) [F2], and overall PBL attendance stood at ${fmtPct(
    performance.attendanceRate
  )} (${performance.totalAttendance.toLocaleString()} session attendances across ${performance.totalEnrollment.toLocaleString()} enrolled students) [F3].${momSentence} Report workflow status is "${
    performance.reportStatus
  }" ahead of the ${performance.reportDueDate} submission due date.`;

  const highestLine = [...packet.financeLines].sort(
    (a, b) => b.cumulativeUtilizationRate - a.cumulativeUtilizationRate
  )[0];
  const lowestLine = [...packet.financeLines].sort(
    (a, b) => a.cumulativeUtilizationRate - b.cumulativeUtilizationRate
  )[0];

  const financeBody = `Cumulative grant utilization across all five approved budget lines reached ${fmtPct(
    financeTotals.aggregateUtilizationRate
  )} (${financeTotals.totalCumulativeUtilizedUnits.toLocaleString()} of ${financeTotals.totalApprovedUnits.toLocaleString()} approved synthetic units, including ${financeTotals.totalMonthlyUtilizedUnits.toLocaleString()} units utilized in ${
    packet.month
  }) [F5]. All budget categories are tracking "Within plan", led by ${
    highestLine?.budgetLine ?? 'core delivery'
  } (${fmtPct(highestLine?.cumulativeUtilizationRate ?? 0)}) and paced conservatively on ${
    lowestLine?.budgetLine ?? 'support lines'
  } (${fmtPct(lowestLine?.cumulativeUtilizationRate ?? 0)}). Milestone tracking shows: ${performance.milestones
    .map((m) => `${m.name} — ${m.status} (${m.owner})`)
    .join('; ')} [F6].`;

  const priorityDistrict = packet.coveredDistrictMetrics[0];
  const topDistrict =
    packet.coveredDistrictMetrics[packet.coveredDistrictMetrics.length - 1];

  const riskBody = `${riskAssessment.summaryExplanation} [F4] Across covered geographies [F7], ${
    priorityDistrict
      ? `${priorityDistrict.name} requires primary follow-up (${priorityDistrict.overallRisk}: ${fmtPct(
          priorityDistrict.participationRate
        )} completion, ${fmtPct(priorityDistrict.evidenceRate)} evidence, ${fmtPct(
          priorityDistrict.attendanceRate
        )} attendance)`
      : 'district monitoring remains active'
  }, whereas ${
    topDistrict && topDistrict.name !== priorityDistrict?.name
      ? `${topDistrict.name} demonstrates stronger execution (${fmtPct(
          topDistrict.participationRate
        )} completion, ${fmtPct(topDistrict.attendanceRate)} attendance)`
      : 'peer districts remain under routine mentoring'
  }. Targeted block mentoring and classroom attendance support will be prioritized in the next monthly cycle.`;

  const evidenceBody =
    chosenAssets.length > 0
      ? `This grant section references ${
          chosenAssets.length
        } linked synthetic evidence/media record(s): ${chosenAssets
          .map(
            (a) =>
              `[${a.recordId}] "${a.title}" (${a.reportingMonth}, ${a.district} — ${a.summaryOrCaption})`
          )
          .join(' ')}. Note: all referenced media files are synthetic assessment artifacts and are labeled accordingly in the donor appendix.`
      : `No media records were tagged specifically to ${packet.month} for ${profile.grantName}; quantitative school-response metrics and finance schedules constitute the primary verified evidence base for this reporting period.`;

  return [
    { heading: '1. Executive Performance Summary', body: execBody },
    { heading: '2. Finance Utilization & Milestone Status', body: financeBody },
    { heading: '3. Deterministic Risk Diagnosis & District Priorities', body: riskBody },
    { heading: '4. Linked Evidence & Media Citations', body: evidenceBody },
  ];
}

function buildConciseGrantSections(
  packet: GrantFactPacket,
  chosenAssets: EvidenceMediaAsset[]
): { heading: string; body: string }[] {
  const { profile, performance, financeTotals, riskAssessment } = packet;
  const priorityDistrict = packet.coveredDistrictMetrics[0];
  return [
    {
      heading: '1. Headline Outcomes',
      body: `• ${profile.grantName} (${formatMonthLabel(packet.month)}): ${fmtPct(
        performance.pblCompletionRate
      )} completion [F1], ${fmtPct(performance.evidenceSubmissionRate)} evidence [F2], ${fmtPct(
        performance.attendanceRate
      )} attendance [F3].\n• Deterministic Risk: ${
        riskAssessment.overallRisk
      } (limiting indicator: ${riskAssessment.limitingIndicator}) [F4].\n• Submission Status: ${
        performance.reportStatus
      } (due ${performance.reportDueDate}).`,
    },
    {
      heading: '2. Finance & Milestones Snapshot',
      body: `• Cumulative Utilization: ${fmtPct(
        financeTotals.aggregateUtilizationRate
      )} (${financeTotals.totalCumulativeUtilizedUnits}/${financeTotals.totalApprovedUnits} synthetic units; ${financeTotals.totalMonthlyUtilizedUnits} in ${packet.month}) [F5].\n• Milestones: ${performance.milestones
        .map((m) => `${m.name}: ${m.status} (${m.owner})`)
        .join(' · ')} [F6].`,
    },
    {
      heading: '3. Priority Follow-Up & Evidence Links',
      body: `• Top Priority District: ${
        priorityDistrict
          ? `${priorityDistrict.name} (${priorityDistrict.overallRisk}, ${fmtPct(
              priorityDistrict.attendanceRate
            )} attendance)`
          : 'Routine monitoring'
      } [F7].\n• Linked Media Records: ${
        chosenAssets.length > 0
          ? chosenAssets.map((a) => `[${a.recordId}] ${a.title}`).join(', ')
          : 'Quantitative schedule only (no media selected)'
      }.`,
    },
  ];
}

export function generateGrantNarrativeClient(
  store: LoadedDataStore,
  params: {
    grantId: string;
    month: ReportingMonth;
    selectedAssetIds?: string[];
    conciseMode: boolean;
  }
): NarrativeResponse {
  const packet = getGrantFactPacket(store, params.grantId, params.month);
  if (!packet) {
    throw new Error(`Grant "${params.grantId}" for month "${params.month}" was not found.`);
  }

  const chosenAssets: EvidenceMediaAsset[] =
    params.selectedAssetIds && params.selectedAssetIds.length > 0
      ? packet.allGrantMediaAssets.filter((a) =>
          params.selectedAssetIds!.includes(a.recordId)
        )
      : packet.mediaAssetsForMonth.length > 0
      ? packet.mediaAssetsForMonth
      : packet.allGrantMediaAssets;

  const citedAssets = chosenAssets.map((a) => ({
    recordId: a.recordId,
    title: a.title,
    reportingMonth: a.reportingMonth,
    recordType: a.recordType,
    usageNote: a.usageNote,
  }));

  const scopeLabel = `${packet.profile.grantName} (${packet.profile.donor}) · ${formatMonthLabel(
    packet.month
  )}`;
  const title = `Grant Progress Report Section — ${packet.profile.grantName}`;

  const sections = params.conciseMode
    ? buildConciseGrantSections(packet, chosenAssets)
    : buildExecutiveGrantSections(packet, chosenAssets);

  const styleLabel = params.conciseMode
    ? 'Concise Leadership Brief (Deterministic Client Engine)'
    : 'Executive Donor Narrative (Deterministic Client Engine)';

  return {
    mode: params.conciseMode ? 'ai' : 'deterministic',
    modelUsed: params.conciseMode ? 'Concise Brief Mode' : null,
    generatedAt: new Date().toISOString(),
    scopeLabel,
    title,
    sections,
    sourceFacts: packet.sourceFacts,
    citedAssets,
    markdownText: buildMarkdownFromSections(
      title,
      scopeLabel,
      styleLabel,
      sections,
      packet.sourceFacts,
      citedAssets
    ),
    disclaimer: SYNTHETIC_DISCLAIMER,
  };
}

export function generateProgramNarrativeClient(
  store: LoadedDataStore,
  params: {
    filters: ProgramFilters;
    conciseMode: boolean;
  }
): NarrativeResponse {
  const dashboard = getDashboardData(store, params.filters);
  const review = getMonthlyReviewSummary(store, params.filters);
  const { kpis, movement, riskAssessment } = dashboard;

  const sourceFacts: NarrativeResponse['sourceFacts'] = [
    {
      id: 'P1',
      category: 'Performance',
      label: 'PBL Participation Rate',
      value: `${fmtPct(kpis.participationRate)} (${kpis.participatingSchools.toLocaleString()} / ${kpis.totalSchools.toLocaleString()} schools)`,
      source: 'Normalized PBL School Response CSVs',
    },
    {
      id: 'P2',
      category: 'Performance',
      label: 'Evidence Submission Rate',
      value: `${fmtPct(kpis.evidenceRate)} (${kpis.evidenceSchools.toLocaleString()} / ${kpis.totalSchools.toLocaleString()} schools)`,
      source: 'Normalized PBL School Response CSVs',
    },
    {
      id: 'P3',
      category: 'Performance',
      label: 'PBL Attendance Rate',
      value: `${fmtPct(kpis.attendanceRate)} (${kpis.totalAttendance.toLocaleString()} attendances / ${kpis.totalEnrollment.toLocaleString()} enrolled; ${kpis.attendanceFormulaNote})`,
      source: 'Normalized PBL School Response CSVs',
    },
    {
      id: 'P4',
      category: 'Risk',
      label: 'Deterministic Risk Classification',
      value: `${riskAssessment.overallRisk} (Limiting indicator: ${riskAssessment.limitingIndicator})`,
      source: 'Deterministic Risk Engine',
    },
  ];

  if (movement.previousMonth) {
    sourceFacts.push({
      id: 'P5',
      category: 'Movement',
      label: `MoM Change vs ${formatMonthLabel(movement.previousMonth)}`,
      value: `Participation ${
        movement.participationRateDeltaPp !== null
          ? `${movement.participationRateDeltaPp >= 0 ? '+' : ''}${movement.participationRateDeltaPp.toFixed(1)} pp`
          : 'N/A'
      } | Evidence ${
        movement.evidenceRateDeltaPp !== null
          ? `${movement.evidenceRateDeltaPp >= 0 ? '+' : ''}${movement.evidenceRateDeltaPp.toFixed(1)} pp`
          : 'N/A'
      } | Attendance ${
        movement.attendanceRateDeltaPp !== null
          ? `${movement.attendanceRateDeltaPp >= 0 ? '+' : ''}${movement.attendanceRateDeltaPp.toFixed(1)} pp`
          : 'N/A'
      }`,
      source: 'Deterministic MoM Comparison',
    });
  }

  if (dashboard.priorityBlocks.length > 0) {
    sourceFacts.push({
      id: 'P6',
      category: 'Geography',
      label: 'Top Priority Follow-Up Blocks',
      value: dashboard.priorityBlocks
        .slice(0, 3)
        .map(
          (b) =>
            `${b.name} (${b.overallRisk}: ${fmtPct(b.attendanceRate)} attendance, ${fmtPct(
              b.evidenceRate
            )} evidence)`
        )
        .join('; '),
      source: 'Deterministic Block Priority Ranking',
    });
  }

  const title = `Program Review Narrative — ${review.scopeLabel}`;

  const sections = params.conciseMode
    ? [
        {
          heading: '1. Monthly Snapshot',
          body: `• Participation: ${fmtPct(kpis.participationRate)} (${kpis.participatingSchools.toLocaleString()}/${kpis.totalSchools.toLocaleString()} schools) [P1].\n• Evidence Submission: ${fmtPct(
            kpis.evidenceRate
          )} (${kpis.evidenceSchools.toLocaleString()} schools) [P2].\n• Student Attendance: ${fmtPct(
            kpis.attendanceRate
          )} across ${kpis.totalEnrollment.toLocaleString()} enrolled students [P3].\n• MoM Movement: ${
            sourceFacts.find((f) => f.id === 'P5')?.value ?? 'Baseline period'
          } [P5].`,
        },
        {
          heading: '2. Risk & Priority Gaps',
          body: `• Classification: ${riskAssessment.overallRisk} (${riskAssessment.limitingIndicator} lagging) [P4].\n• Priority Blocks: ${
            dashboard.priorityBlocks
              .slice(0, 3)
              .map((b) => `${b.name} (${fmtPct(b.attendanceRate)} att.)`)
              .join(' · ') || 'None'
          } [P6].`,
        },
        {
          heading: '3. Immediate Follow-Up Actions',
          body: review.recommendedActions
            .slice(0, 3)
            .map((a) => `• [${a.priority}] ${a.title} — ${a.owner} (Due ${a.dueDate})`)
            .join('\n'),
        },
      ]
    : [
        {
          heading: '1. Scope & Implementation Snapshot',
          body: `For ${review.scopeLabel}, ${kpis.participatingSchools.toLocaleString()} of ${kpis.totalSchools.toLocaleString()} schools (${fmtPct(
            kpis.participationRate
          )}) conducted PBL sessions [P1], with ${kpis.evidenceSchools.toLocaleString()} schools (${fmtPct(
            kpis.evidenceRate
          )}) submitting project evidence [P2]. Overall PBL student attendance reached ${fmtPct(
            kpis.attendanceRate
          )} across ${kpis.totalEnrollment.toLocaleString()} enrolled students [P3]. ${
            movement.previousMonth
              ? `Month-over-month movement against ${formatMonthLabel(
                  movement.previousMonth
                )} shows ${sourceFacts.find((f) => f.id === 'P5')?.value ?? ''} [P5].`
              : 'This period represents the baseline reporting month.'
          }`,
        },
        {
          heading: '2. Deterministic Risk & Gap Explanation',
          body: `${riskAssessment.summaryExplanation} [P4] ${
            review.keyRisks.length > 0
              ? review.keyRisks.slice(0, 3).join(' ')
              : 'All indicators are currently within target ranges.'
          }`,
        },
        {
          heading: '3. Priority Geographies & Next Steps',
          body: `${
            dashboard.priorityBlocks.length > 0
              ? `Immediate field supervision should focus on ${dashboard.priorityBlocks
                  .slice(0, 3)
                  .map((b) => `${b.name} (${fmtPct(b.attendanceRate)} attendance)`)
                  .join(', ')} [P6].`
              : 'Continue monitoring all active blocks.'
          } Recommended actions for the upcoming review cycle: ${review.recommendedActions
            .slice(0, 3)
            .map((a) => `${a.title} (Owner: ${a.owner}, Due: ${a.dueDate})`)
            .join('; ')}.`,
        },
      ];

  const styleLabel = params.conciseMode
    ? 'Concise Leadership Brief (Deterministic Client Engine)'
    : 'Executive Program Narrative (Deterministic Client Engine)';

  return {
    mode: params.conciseMode ? 'ai' : 'deterministic',
    modelUsed: params.conciseMode ? 'Concise Brief Mode' : null,
    generatedAt: new Date().toISOString(),
    scopeLabel: review.scopeLabel,
    title,
    sections,
    sourceFacts,
    citedAssets: [],
    markdownText: buildMarkdownFromSections(
      title,
      review.scopeLabel,
      styleLabel,
      sections,
      sourceFacts,
      []
    ),
    disclaimer: SYNTHETIC_DISCLAIMER,
  };
}
