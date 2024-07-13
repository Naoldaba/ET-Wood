import { Router } from 'express';
import db from '../db.js';
import { asyncHandler } from '../middleware/async.js';

const router = Router();

// GET /api/genres  -> [{ id, name, count }]
router.get('/', asyncHandler(async (req, res) => {
  const rows = await db.all(`
    SELECT g.id, g.name, COUNT(mg.movie_id) AS count
    FROM genres g
    LEFT JOIN movie_genres mg ON mg.genre_id = g.id
    GROUP BY g.id, g.name
    ORDER BY g.name
  `);
  // COUNT is a bigint (string) under Postgres — coerce to a number.
  res.json({ data: rows.map((g) => ({ ...g, count: Number(g.count) })) });
}));

export default router;
