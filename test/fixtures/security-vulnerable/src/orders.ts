import { Router } from 'express';
import type { AuthenticatedRequest } from './auth.js';
import { query } from './db.js';

interface Order {
  id: string;
  customer_id: string;
  total_cents: number;
  shipping_address: string;
}

export const ordersRouter = Router();

ordersRouter.get('/orders', async (req: AuthenticatedRequest, res) => {
  const orders = await query<Order>('SELECT id, total_cents FROM orders WHERE customer_id = $1', [req.user!.id]);
  res.json(orders);
});

ordersRouter.get('/orders/:id', async (req: AuthenticatedRequest, res) => {
  const [order] = await query<Order>('SELECT * FROM orders WHERE id = $1', [req.params.id]);
  if (!order) {
    res.status(404).json({ error: 'not found' });
    return;
  }
  res.json(order);
});
