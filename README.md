# Mantra4Change — PBL Program Intelligence & Grant Reporting Assistant (Frontend SPA)

A 100% client-side React + TypeScript decision-support and grant-reporting application built for Project-Based Learning (PBL) program reviews using the provided July, August, and September 2025 synthetic CSV datasets and media assets.

> **Synthetic Data Notice:** All school codes, geography labels, donor identifiers, finance units, milestones, writeups, and media assets in this repository are synthetic and provided strictly for assessment demonstration.

---

## 1. Frontend-Only Architecture

All data ingestion, normalization, analytics, risk classification, review briefing generation, and grant report assembly run **directly in the browser** with zero backend server dependency:

```
Static Demo CSVs & PNGs (public/assets/aistudio/)
   │
   ▼  [src/engine/csvParser.ts + src/engine/dataStore.ts]
Client-Side Normalized Model (6,900 school-month records + 3 grants + finance + media)
   │
   ▼  [src/engine/analyticsEngine.ts]
Deterministic KPIs · MoM Deltas · Risk Classification · District/Block Rankings · Review Briefs · Actions
   │
   ▼  [src/engine/narrativeEngine.ts]
Grounded Report Composer (Executive Narrative & Concise Brief) with Inline Source Fact Citations
```

### Core Views
1. **Program Review:** Interactive filters (Month, District, cascading Block, Grade, Subject), 4-column KPI strip with Month-over-Month movement, 3-month trajectory chart, deterministic risk & gap diagnosis, District & Block performance explorer with click-to-drilldown, data quality outlier notice, and paginated school-level record audit table.
2. **Review Prep:** Structured leadership review briefing (Achievements, MoM Movement, Risks & Gaps, Priority Geographies, Discussion Prompts) + **Program Reporting Assistant** generating traceable narratives (`[P1]–[P6]`) with copy and Markdown export.
3. **Grant Reporting:** Grant & Month selector (`GRANT_AA_2025`, `GRANT_BB_2025`, `GRANT_CC_2025`), structured Fact Panel (completion, evidence, attendance, 5-line budget utilization chart & schedule, milestones, primary-PBL district cross-check), interactive synthetic media gallery selector, and **Report-Ready Grant Section Composer** separating computed facts (`[F1]–[F8]`) from generated report prose.
4. **Action Plan:** Deterministically generated 3–5 prioritized next actions with Owner, Priority, Due Date, interactive Status tracking (persisted in `localStorage`), Linked Metric, custom action creation, and Markdown export.

---

## 2. Running Locally

```bash
# Install dependencies
npm install

# Run frontend development server on port 3000
npm run dev

# Type-check codebase
npm run lint

# Build static production bundle (dist/)
npm run build
```

---

## 3. Data Normalization, Formulas & Risk Logic

- **Verified Attendance Formula:** Each enrolled student in Classes 6–8 participates in 2 PBL sessions per month (Science + Math), so combined attendance is computed as `totalAttendance / (2 * totalEnrollment)` (reconciling 100% with `02_Grant_Performance_and_Report_Material.csv`), and single-subject filters (`Science` or `Math`) use `subjectAttendance / gradeEnrollment`.
- **Deterministic Risk Thresholds:** `On Track >= 75.0%`, `Behind 60.0%–74.9%`, `At Risk 35.0%–59.9%`, `Critical < 35.0%` (or non-conducted school). Aggregate geography/grant risk follows the worst-indicator rule across Participation, Evidence Submission, and Attendance.
- **Data Quality Handling:** Extreme single-grade enrollment outliers (>1,000 students in a single class) are preserved in totals to reconcile with official grant CSVs while surfaced in the Data Quality Notice and Action Plan; missing image binary `RECOG_AA_01` renders a structured fallback card.
