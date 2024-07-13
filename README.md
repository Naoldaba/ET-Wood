# ETwood

A free streaming platform for Ethiopian movies and TV shows.

## Project structure

```
ETwood/
├── docs/        # implementation plan & design notes
├── frontend/    # static client (HTML/CSS/JS), served by the backend
│   ├── index.html      # catalog, search, filters, detail modal, auth
│   ├── admin.html      # admin dashboard (catalog CRUD + poster upload)
│   ├── css/  js/  img/  vendor/  uploads/
└── backend/     # Node.js + Express API
    ├── server.js
    └── src/     # db.js, schema.sql, seed.js, routes/, middleware/
```

The backend talks to the database through one small async adapter
(`backend/src/db.js`) that supports two engines:

- **SQLite** (default) via Node's built-in `node:sqlite` — zero setup, no native
  build. Great for local dev, demos and small deployments.
- **PostgreSQL** via `pg` — set `DB_ENGINE=postgres` (and the `PG*` vars, or a
  `DATABASE_URL`). Recommended for production / multi-instance deployments.

The same code runs on both; the CI pipeline tests against each.

## Running locally

Requires Node.js 22+ (for the built-in `node:sqlite` module).

```bash
cd backend
npm install        # pure-JS deps, no compiler needed
npm run seed       # creates and seeds the SQLite database (+ a demo admin)
npm run dev        # starts the server on http://localhost:3000
npm test           # run the API test suite
```

Then open <http://localhost:3000>. The API lives under `/api`.

Copy `backend/.env.example` to `backend/.env` and set a real `JWT_SECRET`
(and `ADMIN_EMAIL` / `ADMIN_PASSWORD`) before deploying.

**Demo admin** (from the seed): `admin@etwood.net` / `admin123`. Sign in on the
site, then the **Admin** link appears in the nav → `/admin.html`.

## With Docker

```bash
docker compose up --build                      # SQLite (default)
docker compose --profile postgres up --build   # with a Postgres service
```

For Postgres, set `DB_ENGINE=postgres` (the compose file wires the rest).
Data and uploads persist in named volumes.

## Features

- **Catalog** rendered from the API: featured, trending, TV, top-IMDB.
- **Search** (title, Amharic title, cast) and **filters** by type and genre.
- **Detail view**: synopsis, genres, IMDB + aggregated user rating, cast,
  trailer embed, and reviews.
- **Accounts** (JWT): sign up / in, **My List** (watchlist), **Continue
  Watching** history, and **reviews/ratings** (1–10).
- **Admin dashboard**: add/edit/delete titles, manage genres, upload posters.
- **Hardening**: Helmet headers and rate limiting (tight on `/api/auth`).

## API overview

| Method | Path                           | Auth  | Description                                   |
|--------|--------------------------------|-------|-----------------------------------------------|
| GET    | `/api/movies`                  | –     | List/filter (`type`,`featured`,`trending`,`search`,`genre`) |
| GET    | `/api/movies/:id`              | –     | Single movie (with genres + rating aggregates) |
| POST   | `/api/movies`                  | admin | Create a movie                                |
| PUT    | `/api/movies/:id`              | admin | Update a movie                                |
| DELETE | `/api/movies/:id`              | admin | Delete a movie                                |
| GET    | `/api/movies/:id/reviews`      | –     | Reviews for a movie                           |
| POST   | `/api/movies/:id/reviews`      | user  | Add/update own review `{ rating, comment }`   |
| GET    | `/api/genres`                  | –     | Genres with counts                            |
| POST   | `/api/auth/register`           | –     | Create account, returns JWT                   |
| POST   | `/api/auth/login`              | –     | Log in, returns JWT                           |
| GET    | `/api/auth/me`                 | user  | Current user                                  |
| GET    | `/api/watchlist`               | user  | The user's saved titles                       |
| POST   | `/api/watchlist`               | user  | Add `{ movie_id }`                            |
| DELETE | `/api/watchlist/:movieId`      | user  | Remove a title                                |
| GET    | `/api/history`                 | user  | Continue-watching list                        |
| POST   | `/api/history`                 | user  | Upsert `{ movie_id, progress }`               |
| POST   | `/api/uploads`                 | admin | Upload a poster (multipart `poster`)          |
