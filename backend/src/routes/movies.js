import { Router } from 'express';
import db, { sql } from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';

const router = Router();

// Shared SELECT that attaches genres (comma string) and review aggregates.
const MOVIE_SELECT = `
  SELECT m.*,
    (SELECT ${sql.groupConcat('g.name', ',')}
       FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id
      WHERE mg.movie_id = m.id) AS genres,
    (SELECT ${sql.avgRound('rating', 1)} FROM reviews r WHERE r.movie_id = m.id) AS user_rating,
    (SELECT COUNT(*) FROM reviews r WHERE r.movie_id = m.id) AS review_count
  FROM movies m
`;

// Normalize a row for the client (genres array; numeric aggregates).
function shape(row) {
  if (!row) return row;
  return {
    ...row,
    genres: row.genres ? String(row.genres).split(',') : [],
    user_rating: row.user_rating != null ? Number(row.user_rating) : null,
    review_count: Number(row.review_count || 0),
  };
}

async function setGenres(movieId, genres) {
  if (!Array.isArray(genres)) return;
  await db.run('DELETE FROM movie_genres WHERE movie_id = @mid', { mid: movieId });
  for (const name of genres) {
    const trimmed = String(name).trim();
    if (!trimmed) continue;
    let g = await db.get('SELECT id FROM genres WHERE name = @name', { name: trimmed });
    if (!g) g = { id: await db.insert('INSERT INTO genres (name) VALUES (@name)', { name: trimmed }) };
    await db.run(
      'INSERT INTO movie_genres (movie_id, genre_id) VALUES (@mid, @gid) ON CONFLICT (movie_id, genre_id) DO NOTHING',
      { mid: movieId, gid: g.id }
    );
  }
}

// GET /api/movies?type=&featured=1&trending=1&search=&genre=
router.get('/', asyncHandler(async (req, res) => {
  const { type, featured, trending, search, genre } = req.query;
  const where = [];
  const params = {};

  if (type) { where.push('m.type = @type'); params.type = type; }
  if (featured === '1') where.push('m.is_featured = 1');
  if (trending === '1') where.push('m.is_trending = 1');
  if (search) {
    where.push(`(m.title ${sql.like()} @q OR m.title_am ${sql.like()} @q OR m.cast_list ${sql.like()} @q)`);
    params.q = `%${search}%`;
  }
  if (genre) {
    where.push(`m.id IN (SELECT mg.movie_id FROM movie_genres mg
                         JOIN genres g ON g.id = mg.genre_id WHERE g.name = @genre)`);
    params.genre = genre;
  }

  const query = MOVIE_SELECT +
    (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
    ' ORDER BY (m.imdb_rating IS NULL), m.imdb_rating DESC, m.id ASC';

  const rows = await db.all(query, params);
  res.json({ data: rows.map(shape) });
}));

// GET /api/movies/:id
router.get('/:id', asyncHandler(async (req, res) => {
  const movie = await db.get(`${MOVIE_SELECT} WHERE m.id = @id`, { id: req.params.id });
  if (!movie) return res.status(404).json({ error: 'Movie not found.' });
  res.json({ data: shape(movie) });
}));

// POST /api/movies  (admin)
router.post('/', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const b = req.body;
  if (!b.title || !b.poster) {
    return res.status(400).json({ error: 'title and poster are required.' });
  }
  const id = await db.insert(`
    INSERT INTO movies (title, title_am, type, poster, year, imdb_rating, quality,
                        synopsis, cast_list, trailer_url, is_featured, is_trending)
    VALUES (@title, @title_am, @type, @poster, @year, @imdb_rating, @quality,
            @synopsis, @cast_list, @trailer_url, @is_featured, @is_trending)
  `, {
    title: b.title, title_am: b.title_am ?? null, type: b.type ?? 'movie', poster: b.poster,
    year: b.year ?? null, imdb_rating: b.imdb_rating ?? null, quality: b.quality ?? 'HD',
    synopsis: b.synopsis ?? null, cast_list: b.cast_list ?? null, trailer_url: b.trailer_url ?? null,
    is_featured: b.is_featured ? 1 : 0, is_trending: b.is_trending ? 1 : 0,
  });
  await setGenres(id, b.genres);
  const movie = await db.get(`${MOVIE_SELECT} WHERE m.id = @id`, { id });
  res.status(201).json({ data: shape(movie) });
}));

// PUT /api/movies/:id  (admin)
router.put('/:id', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const existing = await db.get('SELECT * FROM movies WHERE id = @id', { id: req.params.id });
  if (!existing) return res.status(404).json({ error: 'Movie not found.' });
  const b = req.body;
  const merged = {
    title: b.title ?? existing.title,
    title_am: b.title_am ?? existing.title_am,
    type: b.type ?? existing.type,
    poster: b.poster ?? existing.poster,
    year: b.year ?? existing.year,
    imdb_rating: b.imdb_rating ?? existing.imdb_rating,
    quality: b.quality ?? existing.quality,
    synopsis: b.synopsis ?? existing.synopsis,
    cast_list: b.cast_list ?? existing.cast_list,
    trailer_url: b.trailer_url ?? existing.trailer_url,
    is_featured: b.is_featured != null ? (b.is_featured ? 1 : 0) : existing.is_featured,
    is_trending: b.is_trending != null ? (b.is_trending ? 1 : 0) : existing.is_trending,
    id: req.params.id,
  };
  await db.run(`
    UPDATE movies SET title=@title, title_am=@title_am, type=@type, poster=@poster,
      year=@year, imdb_rating=@imdb_rating, quality=@quality, synopsis=@synopsis,
      cast_list=@cast_list, trailer_url=@trailer_url, is_featured=@is_featured,
      is_trending=@is_trending WHERE id=@id
  `, merged);
  if (b.genres !== undefined) await setGenres(req.params.id, b.genres);
  const movie = await db.get(`${MOVIE_SELECT} WHERE m.id = @id`, { id: req.params.id });
  res.json({ data: shape(movie) });
}));

// DELETE /api/movies/:id  (admin)
router.delete('/:id', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const info = await db.run('DELETE FROM movies WHERE id = @id', { id: req.params.id });
  if (info.changes === 0) return res.status(404).json({ error: 'Movie not found.' });
  res.status(204).end();
}));

export default router;
