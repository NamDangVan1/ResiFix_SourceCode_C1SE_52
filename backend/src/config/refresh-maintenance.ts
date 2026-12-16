import './env';
import { prisma } from './database';
import type { NextFunction, Response } from 'express';
import { authenticateJWT, type AuthRequest } from '../middlewares/auth.middleware';

const mode = process.env.RESIFIX_REFRESH_MODE || 'off';
if (mode !== 'off' && mode !== 'locked' && mode !== 'demo') {
  throw new Error('RESIFIX_REFRESH_MODE must be off, locked, or demo.');
}

export const refreshMode = mode;
export const refreshDemo = mode === 'demo';
export const demoManagerId = '1e9c0769-4e70-4db5-8102-000000000001';
export const demoIds = new Set([
  demoManagerId,
  '1e9c0769-4e70-4db5-8102-000000000002',
  '1e9c0769-4e70-4db5-8102-000000000003',
]);


// Verify actual SQL-session identity before a Render deployment can serve the refresh.
const isRefreshRender = process.env.RENDER_SERVICE_ID === 'srv-dc97v00m7kps73flrasg';
let refreshDatabaseVerified = false;
let lastIdentityEvidence = "";

export async function checkRefreshDatabase(): Promise<boolean> {
  if (refreshMode === 'off' || !isRefreshRender) return true;
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  const [identity] = await prisma.$queryRawUnsafe<Array<{
    project: string; branch: string; endpoint: string; database: string; schema: string;
  }>>(
    "SELECT current_setting('neon.project_id',true) project, current_setting('neon.branch_id',true) branch, " +
    "current_setting('neon.endpoint_id',true) endpoint, current_database() AS database, current_schema() AS schema"
  ).catch((error: unknown) => {
    refreshDatabaseVerified = false;
    throw error;
  });
  const evidence = JSON.stringify({ host, ...identity, commit: process.env.RENDER_GIT_COMMIT });
  if (evidence !== lastIdentityEvidence) {
    console.log('[Maintenance] PostgreSQL session:', evidence);
    lastIdentityEvidence = evidence;
  }
  refreshDatabaseVerified =
    /^ep-calm-block-ao4yq1h0(?:-pooler)?\.c-2\.ap-southeast-1\.aws\.neon\.tech$/.test(host) &&
    identity?.project === 'floral-boat-21034039' && identity.branch === 'br-patient-union-aon2e9xz' &&
    identity.endpoint === 'ep-calm-block-ao4yq1h0' && identity.database === 'resifix_db' && identity.schema === 'public';
  return refreshDatabaseVerified;
}
// These are the only state-changing endpoints exposed for acceptance testing.
const mutablePaths: Record<string, RegExp> = {
  POST: /^\/(auth\/logout|tickets|tickets\/[^/]+\/(assign|verify-arrival-location)|upload|payroll\/(check-in|check-out|overtime|admin\/lock-month))$/i,
  PATCH: /^\/(tickets\/[^/]+\/(assign|approve-assign|acknowledge|arrive|complete)|notifications\/(read-all|[^/]+\/read)|payroll\/admin\/overtime\/[^/]+)$/i,
};

export function rejectMaintenanceRequest(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
  res.status(503).json({ success: false, message: 'ResiFix đang bảo trì.' });
}

export async function restrictRefreshApi(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  if (refreshMode === 'off') {
    next();
    return;
  }

  const requestPath = req.path.replace(/\/$/, '') || '/';
  if ((req.method === 'GET' || req.method === 'HEAD') && requestPath.toLowerCase() === '/health') {
    next();
    return;
  }
  if (refreshMode === 'locked' || (isRefreshRender && !refreshDatabaseVerified)) {
    rejectMaintenanceRequest(res);
    return;
  }
  if (req.method === 'POST' && requestPath.toLowerCase() === '/auth/login') {
    // The login route also checks the resolved database ID before any side effect.
    next();
    return;
  }

  const isRead = req.method === 'GET' || req.method === 'HEAD';
  if (isRead ? /^\/(auth\/(?!me$)|sla\/|ai\/)/i.test(requestPath) : !mutablePaths[req.method]?.test(requestPath)) {
    rejectMaintenanceRequest(res);
    return;
  }

  await authenticateJWT(req, res, () => {
    if (!req.user || !demoIds.has(req.user.userId)) {
      rejectMaintenanceRequest(res);
      return;
    }
    next();
  });
}
