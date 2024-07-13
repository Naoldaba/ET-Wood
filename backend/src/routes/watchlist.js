import { Router } from 'express';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';

const router = Router();
router.use(requireAuth);

// GET /api/watchlist  -> the current user's saved movies
router.get('/', asyncHandler(async (req, res) => {
  const rows = await db.all(`
    SELECT m.*, w.created_at AS saved_at
    FROM watchlist w
    JOIN movies m ON m.id = w.movie_id
    WHERE w.user_id = @uid
    ORDER BY w.created_at DESC
  `, { uid: req.user.id });
  res.json({ data: rows });
}));

// POST /api/watchlist  { movie_id }
router.post('/', asyncHandler(async (req, res) => {
  const movieId = Number(req.body.movie_id);
  if (!movieId) return res.status(400).json({ error: 'movie_id is required.' });

  const movie = await db.get('SELECT id FROM movies WHERE id = @id', { id: movieId });
  if (!movie) return res.status(404).json({ error: 'Movie not found.' });

  await db.run(`
    INSERT INTO watchlist (user_id, movie_id) VALUES (@uid, @mid)
    ON CONFLICT (user_id, movie_id) DO NOTHING
  `, { uid: req.user.id, mid: movieId });
  res.status(201).json({ data: { movie_id: movieId } });
}));

// DELETE /api/watchlist/:movieId
router.delete('/:movieId', asyncHandler(async (req, res) => {
  await db.run('DELETE FROM watchlist WHERE user_id = @uid AND movie_id = @mid',
    { uid: req.user.id, mid: req.params.movieId });
  res.status(204).end();
}));

export default router;
