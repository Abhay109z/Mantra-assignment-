import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  getDashboardData,
  getFilterOptions,
  getFilteredSchools,
  getGrantFactPacket,
  getMonthlyReviewSummary,
} from './server/analyticsEngine.ts';
import { getDataStore } from './server/dataStore.ts';
import {
  generateGrantNarrative,
  generateProgramNarrative,
} from './server/narrativeService.ts';
import type {
  GradeFilter,
  MonthFilter,
  ProgramFilters,
  ReportingMonth,
  SubjectFilter,
} from './src/shared/types.ts';

const VALID_MONTHS = new Set<string>(['2025-07', '2025-08', '2025-09', 'ALL']);
const VALID_REPORTING_MONTHS = new Set<string>(['2025-07', '2025-08', '2025-09']);
const VALID_GRADES = new Set<string>(['ALL', 'Class 6', 'Class 7', 'Class 8']);
const VALID_SUBJECTS = new Set<string>(['ALL', 'Math', 'Science', 'Math and Science']);

function parseProgramFilters(query: Record<string, unknown>): ProgramFilters {
  const rawMonth = typeof query.month === 'string' ? query.month : '2025-09';
  const month: MonthFilter = VALID_MONTHS.has(rawMonth)
    ? (rawMonth as MonthFilter)
    : '2025-09';

  const rawGrade = typeof query.grade === 'string' ? query.grade : 'ALL';
  const grade: GradeFilter = VALID_GRADES.has(rawGrade)
    ? (rawGrade as GradeFilter)
    : 'ALL';

  const rawSubject = typeof query.subject === 'string' ? query.subject : 'ALL';
  const subject: SubjectFilter = VALID_SUBJECTS.has(rawSubject)
    ? (rawSubject as SubjectFilter)
    : 'ALL';

  const store = getDataStore();
  const rawDistrict = typeof query.district === 'string' ? query.district : 'ALL';
  const district =
    rawDistrict === 'ALL' || store.districts.includes(rawDistrict)
      ? rawDistrict
      : 'ALL';

  const rawBlock = typeof query.block === 'string' ? query.block : 'ALL';
  const validBlocksForDistrict =
    district === 'ALL' ? store.allBlocks : store.blocksByDistrict[district] || [];
  const block =
    rawBlock === 'ALL' || validBlocksForDistrict.includes(rawBlock)
      ? rawBlock
      : 'ALL';

  return { month, district, block, grade, subject };
}

async function startServer() {
  // Warm up and validate CSV data store on startup
  const store = getDataStore();
  console.log(
    `[PBL DataStore] Loaded ${store.pblRecords.length} school records, ${store.grants.length} grants, ${store.mediaAssets.length} media index entries.`
  );

  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // Health & API routes
  app.get('/api/filters', (_req, res) => {
    res.json(getFilterOptions());
  });

  app.get('/api/dashboard', (req, res) => {
    const filters = parseProgramFilters(req.query as Record<string, unknown>);
    res.json(getDashboardData(filters));
  });

  app.get('/api/schools', (req, res) => {
    const filters = parseProgramFilters(req.query as Record<string, unknown>);
    const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 120) : '';
    const risk = typeof req.query.risk === 'string' ? req.query.risk : 'ALL';
    const page = Number(req.query.page) || 1;
    const pageSize = Number(req.query.pageSize) || 25;
    res.json(getFilteredSchools(filters, { search, risk, page, pageSize }));
  });

  app.get('/api/review-summary', (req, res) => {
    const filters = parseProgramFilters(req.query as Record<string, unknown>);
    res.json(getMonthlyReviewSummary(filters));
  });

  app.get('/api/grants', (_req, res) => {
    res.json({ grants: store.grants });
  });

  app.get('/api/grants/:grantId', (req, res) => {
    const grantId = req.params.grantId;
    const rawMonth =
      typeof req.query.month === 'string' ? req.query.month : '2025-09';
    if (!VALID_REPORTING_MONTHS.has(rawMonth)) {
      res.status(400).json({ error: 'Invalid reporting month. Expected 2025-07, 2025-08, or 2025-09.' });
      return;
    }

    const packet = getGrantFactPacket(grantId, rawMonth as ReportingMonth);
    if (!packet) {
      res.status(404).json({ error: `Grant "${grantId}" not found for month "${rawMonth}".` });
      return;
    }
    res.json(packet);
  });

  app.post('/api/narratives/grant', async (req, res) => {
    try {
      const body = req.body as {
        grantId?: unknown;
        month?: unknown;
        selectedAssetIds?: unknown;
        useAi?: unknown;
      };
      const grantId = typeof body.grantId === 'string' ? body.grantId : '';
      const month = typeof body.month === 'string' ? body.month : '2025-09';
      const useAi = body.useAi === true;
      const selectedAssetIds = Array.isArray(body.selectedAssetIds)
        ? body.selectedAssetIds.filter((x): x is string => typeof x === 'string')
        : undefined;

      if (!grantId || !VALID_REPORTING_MONTHS.has(month)) {
        res.status(400).json({ error: 'Valid grantId and reporting month are required.' });
        return;
      }

      const result = await generateGrantNarrative({
        grantId,
        month: month as ReportingMonth,
        selectedAssetIds,
        useAi,
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate grant narrative.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/narratives/program', async (req, res) => {
    try {
      const body = req.body as {
        month?: unknown;
        district?: unknown;
        block?: unknown;
        grade?: unknown;
        subject?: unknown;
        useAi?: unknown;
      };
      const filters = parseProgramFilters(body as Record<string, unknown>);
      const useAi = body.useAi === true;

      const result = await generateProgramNarrative({ filters, useAi });
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate program narrative.';
      res.status(502).json({ error: message });
    }
  });

  // Serve synthetic public assets explicitly
  const publicDir = path.resolve(process.cwd(), 'public');
  app.use('/assets', express.static(path.join(publicDir, 'assets')));

  // Mount Vite middleware in dev, or serve built dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`[Server] Mantra4Change PBL Program Intelligence listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
