import { Router } from 'express';
import type { AuthenticatedRequest } from './auth.js';
import { query } from './db.js';

export const searchRouter = Router();

searchRouter.get('/products/search', async (req: AuthenticatedRequest, res) => {
  const term = String(req.query.q ?? '');
  const products = await query(`SELECT id, name, price_cents FROM products WHERE name ILIKE '%${term}%' LIMIT 50`);
  res.json(products);
});
