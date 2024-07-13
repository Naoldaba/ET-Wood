import { Router } from 'express';
import db, { sql } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';

// mergeParams so :id (the movie) from the parent router is available.
const router = Router({ mergeParams: true });

// GET /api/movies/:id/reviews
router.get('/', asyncHandler(async (req, res) => {
  const rows = await db.all(`
    SELECT r.id, r.rating, r.comment, r.created_at, u.name AS author
    FROM reviews r JOIN users u ON u.id = r.user_id
    WHERE r.movie_id = @mid
    ORDER BY r.created_at DESC
  `, { mid: req.params.id });
  res.json({ data: rows });
}));

// POST /api/movies/:id/reviews  { rating, comment }  (auth)  -- one per user/movie
router.post('/', requireAuth, asyncHandler(async (req, res) => {
  const rating = Number(req.body.rating);
  const comment = req.body.comment ?? null;
  if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
    return res.status(400).json({ error: 'rating must be an integer from 1 to 10.' });
  }
  const movie = await db.get('SELECT id FROM movies WHERE id = @id', { id: req.params.id });
  if (!movie) return res.status(404).json({ error: 'Movie not found.' });

  await db.run(`
    INSERT INTO reviews (user_id, movie_id, rating, comment)
    VALUES (@uid, @mid, @rating, @comment)
    ON CONFLICT (user_id, movie_id)
    DO UPDATE SET rating = excluded.rating, comment = excluded.comment,
                  created_at = ${sql.now()}
  `, { uid: req.user.id, mid: req.params.id, rating, comment });

  res.status(201).json({ data: { movie_id: Number(req.params.id), rating, comment } });
}));

export default router;
