import { GoogleGenAI, Type } from '@google/genai';
import {
  fmtPct,
  formatMonthLabel,
  getDashboardData,
  getGrantFactPacket,
  getMonthlyReviewSummary,
} from './analyticsEngine.ts';
import type {
  EvidenceMediaAsset,
  GrantFactPacket,
  NarrativeResponse,
  ProgramFilters,
  ReportingMonth,
} from '../src/shared/types.ts';

const SYNTHETIC_DISCLAIMER =
  'Synthetic Data Notice: All school codes, geography labels, donor identifiers, financial units, milestones, and media records cited in this report are synthetic and intended solely for program review and assessment demonstration.';

const MODEL_ID = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Switch to Deterministic mode to generate reports without AI.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildMarkdownFromSections(
  title: string,
  scopeLabel: string,
  mode: 'deterministic' | 'ai',
  modelUsed: string | null,
  sections: { heading: string; body: string }[],
  sourceFacts: NarrativeResponse['sourceFacts'],
  citedAssets: NarrativeResponse['citedAssets']
): string {
  const lines: string[] = [
    `# ${title}`,
    `**Scope:** ${scopeLabel} | **Generation Mode:** ${
      mode === 'ai' ? `Grounded AI (${modelUsed})` : 'Deterministic Rule-Based Engine (AI Off)'
    }`,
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

export async function generateGrantNarrative(params: {
  grantId: string;
  month: ReportingMonth;
  selectedAssetIds?: string[];
  useAi: boolean;
}): Promise<NarrativeResponse> {
  const packet = getGrantFactPacket(params.grantId, params.month);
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

  if (!params.useAi) {
    const sections = buildDeterministicGrantSections(packet, chosenAssets);
    return {
      mode: 'deterministic',
      modelUsed: null,
      generatedAt: new Date().toISOString(),
      scopeLabel,
      title,
      sections,
      sourceFacts: packet.sourceFacts,
      citedAssets,
      markdownText: buildMarkdownFromSections(
        title,
        scopeLabel,
        'deterministic',
        null,
        sections,
        packet.sourceFacts,
        citedAssets
      ),
      disclaimer: SYNTHETIC_DISCLAIMER,
    };
  }

  // Server-side grounded Gemini narrative generation using ONLY the computed JSON fact packet
  const ai = getGeminiClient();
  const compactFactPayload = {
    grant: packet.profile,
    reportingMonth: packet.month,
    reportStatus: packet.performance.reportStatus,
    reportDueDate: packet.performance.reportDueDate,
    sourceFacts: packet.sourceFacts,
    financeLines: packet.financeLines.map((l) => ({
      budgetLine: l.budgetLine,
      approvedUnits: l.approvedBudgetUnits,
      monthlyUtilizedUnits: l.monthlyUtilizedUnits,
      cumulativeUtilizedUnits: l.cumulativeUtilizedUnits,
      cumulativeUtilizationPct: fmtPct(l.cumulativeUtilizationRate),
      note: l.financeNote,
    })),
    milestones: packet.performance.milestones,
    riskExplanation: packet.riskAssessment.summaryExplanation,
    coveredDistricts: packet.coveredDistrictMetrics.map((d) => ({
      district: d.name,
      schools: d.totalSchools,
      participationPct: fmtPct(d.participationRate),
      evidencePct: fmtPct(d.evidenceRate),
      attendancePct: fmtPct(d.attendanceRate),
      risk: d.overallRisk,
      limitingIndicator: d.limitingIndicator,
    })),
    selectedEvidenceAssets: chosenAssets.map((a) => ({
      recordId: a.recordId,
      recordType: a.recordType,
      month: a.reportingMonth,
      district: a.district,
      title: a.title,
      caption: a.summaryOrCaption,
      usageNote: a.usageNote,
    })),
  };

  const response = await ai.models.generateContent({
    model: MODEL_ID,
    contents: `Generate a concise, report-ready donor grant narrative using ONLY the verified structured fact packet below. Cite source fact IDs (e.g., [F1], [F5]) and selected evidence record IDs (e.g., [MEDIA_AA_01]) inline.\n\nFACT PACKET:\n${JSON.stringify(
      compactFactPayload,
      null,
      2
    )}`,
    config: {
      systemInstruction:
        'You are a senior education grants reporting analyst at Mantra4Change. Write crisp, executive, donor-ready prose grounded strictly in the provided JSON fact packet. NEVER invent numbers, schools, districts, dates, currency symbols (use "synthetic units"), or media records not explicitly in the JSON. Separate achievements, finance & milestone execution, risk diagnosis, and evidence citations across 4 clear sections.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                heading: { type: Type.STRING },
                body: { type: Type.STRING },
              },
              required: ['heading', 'body'],
            },
          },
        },
        required: ['sections'],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty narrative response.');
  }

  const parsed = JSON.parse(rawText) as { sections?: { heading: string; body: string }[] };
  if (!parsed.sections || parsed.sections.length === 0) {
    throw new Error('Gemini returned an invalid section structure.');
  }

  return {
    mode: 'ai',
    modelUsed: MODEL_ID,
    generatedAt: new Date().toISOString(),
    scopeLabel,
    title,
    sections: parsed.sections,
    sourceFacts: packet.sourceFacts,
    citedAssets,
    markdownText: buildMarkdownFromSections(
      title,
      scopeLabel,
      'ai',
      MODEL_ID,
      parsed.sections,
      packet.sourceFacts,
      citedAssets
    ),
    disclaimer: SYNTHETIC_DISCLAIMER,
  };
}

function buildDeterministicGrantSections(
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

export async function generateProgramNarrative(params: {
  filters: ProgramFilters;
  useAi: boolean;
}): Promise<NarrativeResponse> {
  const dashboard = getDashboardData(params.filters);
  const review = getMonthlyReviewSummary(params.filters);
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

  if (!params.useAi) {
    const sections = [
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

    return {
      mode: 'deterministic',
      modelUsed: null,
      generatedAt: new Date().toISOString(),
      scopeLabel: review.scopeLabel,
      title,
      sections,
      sourceFacts,
      citedAssets: [],
      markdownText: buildMarkdownFromSections(
        title,
        review.scopeLabel,
        'deterministic',
        null,
        sections,
        sourceFacts,
        []
      ),
      disclaimer: SYNTHETIC_DISCLAIMER,
    };
  }

  const ai = getGeminiClient();
  const factPayload = {
    scopeLabel: review.scopeLabel,
    sourceFacts,
    achievements: review.achievements,
    keyRisks: review.keyRisks,
    priorityDistricts: review.priorityDistricts.slice(0, 4).map((d) => ({
      name: d.name,
      risk: d.overallRisk,
      participationPct: fmtPct(d.participationRate),
      evidencePct: fmtPct(d.evidenceRate),
      attendancePct: fmtPct(d.attendanceRate),
    })),
    priorityBlocks: review.priorityBlocks.slice(0, 4).map((b) => ({
      name: b.name,
      risk: b.overallRisk,
      attendancePct: fmtPct(b.attendanceRate),
      evidencePct: fmtPct(b.evidenceRate),
    })),
    recommendedActions: review.recommendedActions.slice(0, 4),
  };

  const response = await ai.models.generateContent({
    model: MODEL_ID,
    contents: `Write a concise, leadership-ready monthly program review narrative using ONLY the verified structured facts below. Cite fact IDs (e.g., [P1], [P3], [P6]) inline.\n\nFACT PACKET:\n${JSON.stringify(
      factPayload,
      null,
      2
    )}`,
    config: {
      systemInstruction:
        'You are a senior education program lead at Mantra4Change preparing a monthly review briefing. Use ONLY numbers, geographies, and risk labels present in the JSON fact packet. Keep prose direct, non-generic, and structured into 3 concise sections: Implementation Snapshot, Risk & Gap Analysis, and Priority Follow-Up.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                heading: { type: Type.STRING },
                body: { type: Type.STRING },
              },
              required: ['heading', 'body'],
            },
          },
        },
        required: ['sections'],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty narrative response.');
  }

  const parsed = JSON.parse(rawText) as { sections?: { heading: string; body: string }[] };
  if (!parsed.sections || parsed.sections.length === 0) {
    throw new Error('Gemini returned an invalid section structure.');
  }

  return {
    mode: 'ai',
    modelUsed: MODEL_ID,
    generatedAt: new Date().toISOString(),
    scopeLabel: review.scopeLabel,
    title,
    sections: parsed.sections,
    sourceFacts,
    citedAssets: [],
    markdownText: buildMarkdownFromSections(
      title,
      review.scopeLabel,
      'ai',
      MODEL_ID,
      parsed.sections,
      sourceFacts,
      []
    ),
    disclaimer: SYNTHETIC_DISCLAIMER,
  };
}
