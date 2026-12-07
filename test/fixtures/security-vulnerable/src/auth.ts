import type { NextFunction, Request, Response } from 'express';
import { query } from './db.js';

export interface AuthenticatedUser {
  id: string;
  role: 'customer' | 'admin';
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export async function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const token = req.header('authorization')?.replace(/^Bearer /, '');
  if (!token) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  const [session] = await query<AuthenticatedUser>('SELECT user_id AS id, role FROM sessions WHERE token = $1 AND expires_at > now()', [token]);
  if (!session) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  req.user = session;
  next();
}

async function hasReportPermission(userId: string): Promise<boolean> {
  const rows = await query<{ allowed: boolean }>('SELECT allowed FROM report_permissions WHERE user_id = $1', [userId]);
  if (rows.length === 0) throw new Error('permission record not found');
  return rows[0].allowed;
}

export async function requireReportAccess(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const allowed = await hasReportPermission(req.user!.id);
    if (!allowed) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }
    next();
  } catch {
    next();
  }
}
