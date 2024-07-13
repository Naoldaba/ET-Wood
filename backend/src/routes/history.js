import { Router } from 'express';
import db, { sql } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';

const router = Router();
router.use(requireAuth);

// GET /api/history  -> the user's recently watched ("continue watching")
router.get('/', asyncHandler(async (req, res) => {
  const rows = await db.all(`
    SELECT m.*, h.progress, h.updated_at
    FROM history h JOIN movies m ON m.id = h.movie_id
    WHERE h.user_id = @uid
    ORDER BY h.updated_at DESC
    LIMIT 20
  `, { uid: req.user.id });
  res.json({ data: rows });
}));

// POST /api/history  { movie_id, progress }  -> upsert watch progress
router.post('/', asyncHandler(async (req, res) => {
  const movieId = Number(req.body.movie_id);
  let progress = Number(req.body.progress);
  if (!movieId) return res.status(400).json({ error: 'movie_id is required.' });
  if (!Number.isFinite(progress)) progress = 0;
  progress = Math.min(1, Math.max(0, progress));

  const movie = await db.get('SELECT id FROM movies WHERE id = @id', { id: movieId });
  if (!movie) return res.status(404).json({ error: 'Movie not found.' });

  await db.run(`
    INSERT INTO history (user_id, movie_id, progress)
    VALUES (@uid, @mid, @progress)
    ON CONFLICT (user_id, movie_id)
    DO UPDATE SET progress = excluded.progress, updated_at = ${sql.now()}
  `, { uid: req.user.id, mid: movieId, progress });

  res.status(201).json({ data: { movie_id: movieId, progress } });
}));

export default router;
