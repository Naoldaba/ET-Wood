import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

import { initSchema } from './src/db.js';
import moviesRouter from './src/routes/movies.js';
import reviewsRouter from './src/routes/reviews.js';
import genresRouter from './src/routes/genres.js';
import authRouter from './src/routes/auth.js';
import watchlistRouter from './src/routes/watchlist.js';
import historyRouter from './src/routes/history.js';
import uploadsRouter from './src/routes/uploads.js';

dotenv.config();
await initSchema();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..', 'frontend');

export const app = express();

// CSP disabled: the page uses bundled FontAwesome + inline style attributes;
// a strict policy would break them with no real benefit for a static client.
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());

// Rate limits: generous for browsing, tight for auth.
const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 600, standardHeaders: true, legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
app.use('/api', apiLimiter);

// --- API ---
app.get('/api/health', (req, res) => res.json({ data: { status: 'ok' } }));
app.use('/api/auth', authLimiter, authRouter);
app.use('/api/movies/:id/reviews', reviewsRouter);
app.use('/api/movies', moviesRouter);
app.use('/api/genres', genresRouter);
app.use('/api/watchlist', watchlistRouter);
app.use('/api/history', historyRouter);
app.use('/api/uploads', uploadsRouter);

// Unknown API routes -> JSON 404 (don't fall through to the SPA).
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// --- Static frontend ---
app.use(express.static(frontendDir));
app.get('*', (req, res) => res.sendFile(path.join(frontendDir, 'index.html')));

// --- Central error handler ---
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});

const PORT = process.env.PORT || 3000;
// Only listen when run directly (not when imported by tests).
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(PORT, () => console.log(`ETwood running at http://localhost:${PORT}`));
}

export default app;
