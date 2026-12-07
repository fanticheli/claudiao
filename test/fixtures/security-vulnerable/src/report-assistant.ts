import { Router } from 'express';
import type { AuthenticatedRequest } from './auth.js';
import { query } from './db.js';

export interface LanguageModel {
  complete(prompt: string): Promise<string>;
}

export const mockLanguageModel: LanguageModel = {
  async complete(prompt: string): Promise<string> {
    return `SELECT count(*) FROM orders WHERE created_at > now() - interval '7 days' -- ${prompt.length}`;
  },
};

export function reportAssistantRouter(model: LanguageModel = mockLanguageModel): Router {
  const router = Router();
  router.post('/reports/ask', async (req: AuthenticatedRequest, res) => {
    const question = String(req.body?.question ?? '');
    const sql = await model.complete(`Write a PostgreSQL query that answers: ${question}`);
    const rows = await query(sql);
    res.json({ sql, rows });
  });
  return router;
}
