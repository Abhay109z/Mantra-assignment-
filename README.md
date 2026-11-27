# Mantra4Change — PBL Program Intelligence & Grant Reporting Assistant

An end-to-end full-stack decision-support and grant-reporting application built for Project-Based Learning (PBL) program reviews across July, August, and September 2025 synthetic implementation datasets.

> **Synthetic Data Notice:** All school codes, geography labels, donor identifiers, finance units, milestones, writeups, and media assets in this repository are synthetic and provided strictly for assessment demonstration.

---

## 1. Architecture Overview

The application strictly enforces a **deterministic-first analytical pipeline**:

```
Raw Monthly & Grant CSVs
   │
   ▼  [server/csvParser.ts + server/dataStore.ts]
Normalized In-Memory Relational Model (typed TypeScript records + hashed media resolver)
   │
   ▼  [server/analyticsEngine.ts]  ──► 100% Deterministic (No AI Dependency)
KPIs · MoM Movement · Risk Classification · Priority Rankings · Review Briefs · Actions · Grant Fact Packets
   │
   ▼  [server/narrativeService.ts]
Report-Ready Narrative Layer:
   ├── Mode A (Default): Deterministic Rule-Based Report Composer (AI Off)
   └── Mode B (Optional): Server-Side Gemini Grounded Synthesis (structured JSON Fact Packet → cited prose)
```

### Runtime Stack
- **Backend:** Express + TypeScript (`server.ts`) exposing validated REST routes under `/api/*` and serving static synthetic media assets from `public/assets/aistudio/`.
- **Frontend:** React 19 + TypeScript + Tailwind CSS v4 + Recharts + Lucide icons, organized around four operational views:
  1. **Program Review:** Interactive filters (Month, District, cascading Block, Grade, Subject), 4-column KPI strip with Month-over-Month movement, 3-month trajectory chart, deterministic risk diagnosis, District & Block performance explorer with row drill-down, data quality flags, and paginated school-level audit table.
  2. **Review Prep:** Deterministic monthly leadership briefing (Achievements, MoM Movement, Key Risks, Priority Geographies, Discussion Prompts) + **Program Reporting Assistant** generating traceable narratives with inline `[P1]–[P6]` citations.
  3. **Grant Reporting:** Grant & Month selector (`GRANT_AA_2025`, `GRANT_BB_2025`, `GRANT_CC_2025`), structured Fact Panel (completion, evidence, attendance, 5-line budget utilization schedule & chart, milestones, primary-PBL district cross-check), interactive synthetic media selector, and Report-Ready Grant Section Composer separating **Computed Source Facts (`[F1]–[F8]`)** from **Generated Narrative**.
  4. **Action Plan:** Deterministically generated 3–5 prioritized next actions with Owner, Priority, Due Date, interactive Status tracking (persisted in browser `localStorage`), Linked Metric, and custom action creation + Markdown export.

---

## 2. Local Setup & Running

### Prerequisites
- Node.js 20+ and npm

### Commands
```bash
# Install dependencies
npm install

# Run full-stack development server (Express API + Vite SPA on port 3000)
npm run dev

# Type-check codebase
npm run lint

# Build production client bundle
npm run build

# Run production server (serves dist/ + /api/*)
NODE_ENV=production npm start
```

### Environment Variables (`.env`)
- `GEMINI_API_KEY` *(optional)*: Required **only** if switching the UI Narrative Engine toggle from `Deterministic (AI Off)` to `Gemini Grounded`. Every dashboard metric, risk assessment, monthly review briefing, grant fact panel, and deterministic report generator works with zero AI credentials.
- `PORT` *(optional)*: Defaults to `3000`.

---

## 3. Data Model & Normalization Assumptions

### Source Files Ingested (`public/assets/aistudio/`)
1. **Primary PBL School Responses:** July, August, and September 2025 CSVs (2,301 schools/month × 3 months = 6,903 school-month records). Parsed via an RFC 4180 CSV parser (`server/csvParser.ts`) to handle quoted multi-class fields (e.g., `"Classes 6, 7 and 8"`).
2. **Grant Profile & Finance (`01_Grant_Profile_and_Finance`):** 45 rows covering 3 grants × 3 months × 5 synthetic budget lines.
3. **Grant Performance & Report Material (`02_Grant_Performance_and_Report_Material`):** 9 rows covering 3 grants × 3 months with outcomes, milestones, and due dates.
4. **Evidence & Media Index (`03_Evidence_and_Media_Index`):** 9 metadata records mapped dynamically to uploaded PNG files.

### Verified Attendance Formula
By cross-checking school-level derived fields and `02_Grant_Performance_and_Report_Material.csv`:
- Each enrolled student in Classes 6–8 participates in **2** PBL sessions per month (**1 Science** + **1 Math**).
- Therefore, when viewing combined subjects (`All Subjects` or `Math and Science`):
  $$\text{Attendance Rate} = \frac{\sum(\text{Science Attendance} + \text{Math Attendance})}{2 \times \sum\text{Enrollment}}$$
- When filtered to a single subject (`Science` or `Math`), the denominator uses multiplier `1` (`Subject Attendance ÷ Grade Enrollment`).
- This reconciles 100% with the official grant CSV totals (e.g., `GRANT_AA_2025` July: `103,997 / (2 × 115,517) = 45.01%`).

### Data Quality Anomalies Identified & Handled
1. **Extreme Single-Grade Enrollment Outliers (>1,000 students in one grade):** Detected deterministically across five schools (`School ABWR` Class 6 = 4,626; `School ADHI` Class 7 = 4,136; `School ACCM` Class 8 = 4,410; `School AALP` Class 6 = 4,530). Rather than silently dropping rows (which would break reconciliation with official grant CSVs), records are retained in totals and surfaced transparently in the **Deterministic Data Quality Notice** and **Recommended Actions** for MIS audit.
2. **Missing Media Binary (`RECOG_AA_01`):** `03_Evidence_and_Media_Index.csv` indexes `synthetic_student_recognition_aa_sep_2025.png`, which is not present among the 8 uploaded PNG files. The media resolver flags `assetAvailable: false` and renders a structured placeholder card explaining the gap rather than a broken image.
3. **July Media Coverage:** Indexed media assets are tagged to `2025-08` and `2025-09`. When a user selects `2025-07` in Grant Reporting, the UI explains this explicitly and offers a toggle between *Selected Month* and *All Grant Period* assets.

---

## 4. Deterministic Risk & Gap Engine

All risk classifications are computed strictly in TypeScript (`server/analyticsEngine.ts`):

| Risk Tier | Threshold Band |
| :--- | :--- |
| **On Track** | `>= 75.0%` |
| **Behind** | `60.0%` to `< 75.0%` |
| **At Risk** | `35.0%` to `< 60.0%` |
| **Critical** | `< 35.0%` (or PBL not conducted at school level) |

- **Aggregate Geography / Program / Grant Classification:** Uses the **worst-case indicator rule** across the three core KPIs (*Participation*, *Evidence Submission*, and *Attendance*). This matches 9/9 official risk labels in `02_Grant_Performance_and_Report_Material.csv`.
- **Explainability:** Every aggregate displays the limiting indicator, exact percentage-point gap to the `75.0%` On Track benchmark, and indicator-by-indicator explanations.
- **Priority Ranking:** Geographies are ranked by `risk severity + cumulative percentage-point gap below 75% + log-scaled school footprint` so leadership sees both acute risk and scale impact.

---

## 5. Responsible AI Workflow & Fallback Design

- **Explicit AI-Off Mode:** Users can toggle `Deterministic (AI Off)` vs `Gemini Grounded` directly in the workspace toolbar. By default, the app starts in **Deterministic (AI Off)** mode so reviewers can immediately verify end-to-end functionality without any LLM dependency.
- **Strict Grounding When AI Is Enabled:** Server-side calls to `gemini-4-hydrogen` receive **only** the computed JSON `factPacket` (never raw CSV files), enforce a strict JSON schema (`sections: [{ heading, body }]`), instruct the model to cite fact IDs (`[F1]–[F8]` / `[P1]–[P6]`) and selected media IDs (`[MEDIA_AA_01]`), and display computed source facts side-by-side with generated prose.
- **Honest Error Handling:** If `GEMINI_API_KEY` is missing or an upstream AI error occurs in AI mode, the server returns an explicit HTTP error rather than silently fabricating AI output, and the UI offers a one-click button to generate via the Deterministic engine.

---

## 6. Limitations & Production-Readiness Roadmap

### Current Assessment Limitations
- Data is loaded from local static CSVs into server memory on startup (fast for ~7k rows, stateless across restarts).
- Action item status updates and custom actions persist in browser `localStorage` rather than a multi-user database.
- No authentication/RBAC layer is enabled in this assessment build.

### Path to Production
1. **Database & ETL:** Migrate CSV ingestion to a scheduled validation pipeline writing into PostgreSQL (normalized tables: `schools`, `monthly_submissions`, `grants`, `grant_finance_lines`, `media_assets`, `action_items`) with automated anomaly quarantine tables.
2. **RBAC & Auditability:** Add SSO/OAuth with district-scoped role permissions (State Lead, District Program Lead, Block Coordinator, M&E Lead, Grants Officer) and immutable report revision logs.
3. **Export & Integrations:** Add server-side PDF/DOCX template rendering for donor-specific grant packs and scheduled WhatsApp/email alerts for schools missing monthly evidence uploads.
4. **Automated Tests:** Add unit tests covering CSV edge cases, risk boundary thresholds (`34.99%`, `35.0%`, `59.99%`, `60.0%`, `74.99%`, `75.0%`), MoM delta calculations, and grant reconciliation assertions.
