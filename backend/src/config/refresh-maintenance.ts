import './env';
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
  if (refreshMode === 'locked') {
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
