import express from 'express';
import { authenticate, requireReportAccess } from './auth.js';
import { config } from './config.js';
import { ordersRouter } from './orders.js';
import { reportAssistantRouter } from './report-assistant.js';
import { searchRouter } from './search.js';

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(authenticate);
app.use(ordersRouter);
app.use(searchRouter);
app.use(requireReportAccess, reportAssistantRouter());

app.listen(config.port);
