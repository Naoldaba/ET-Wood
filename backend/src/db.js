// The single module that knows about the database engine.
// Two drivers behind one small async API:
//   - sqlite  : Node's built-in `node:sqlite` (default; no native build)
//   - postgres: `pg` (node-postgres) for production deployments
//
// Everything else in the app talks to this adapter only, so switching engines
// is a matter of the DB_ENGINE / DATABASE_URL env vars — no route changes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');

export const engine =
  (process.env.DB_ENGINE || (process.env.DATABASE_URL ? 'postgres' : 'sqlite')).toLowerCase();

// --- Dialect helpers used by the routes to build cross-engine SQL. ---
const isPg = engine === 'postgres';
export const sql = {
  groupConcat: (expr, sep) =>
    isPg ? `string_agg(${expr}, '${sep}')` : `group_concat(${expr}, '${sep}')`,
  avgRound: (expr, decimals) =>
    isPg ? `ROUND(AVG(${expr})::numeric, ${decimals})` : `ROUND(AVG(${expr}), ${decimals})`,
  now: () => (isPg ? 'now()' : "datetime('now')"),
  like: () => (isPg ? 'ILIKE' : 'LIKE'),
};

// Translate our SQL (named @params or positional ?) to the engine's form.
function toPositional(sqlText, params) {
  if (Array.isArray(params)) {
    let i = 0;
    return { text: sqlText.replace(/\?/g, () => `$${++i}`), values: params };
  }
  if (params && typeof params === 'object') {
    const values = [];
    const map = {};
    const text = sqlText.replace(/@(\w+)/g, (_, name) => {
      if (!(name in map)) {
        values.push(params[name] ?? null);
        map[name] = `$${values.length}`;
      }
      return map[name];
    });
    return { text, values };
  }
  return { text: sqlText, values: [] };
}

let db;

if (isPg) {
  /* ------------------------- Postgres driver ------------------------- */
  const { default: pg } = await import('pg');
  const pool = new pg.Pool(
    process.env.DATABASE_URL
      ? { connectionString: process.env.DATABASE_URL }
      : {
          host: process.env.PGHOST || 'localhost',
          port: Number(process.env.PGPORT || 5432),
          user: process.env.PGUSER || 'postgres',
          password: process.env.PGPASSWORD || 'postgres',
          database: process.env.PGDATABASE || 'etwood',
        }
  );

  // During a transaction, db.* must run on the one checked-out client.
  let activeClient = null;
  const exec = (text, values) => (activeClient || pool).query(text, values);

  db = {
    async all(sqlText, params) {
      const { text, values } = toPositional(sqlText, params);
      return (await exec(text, values)).rows;
    },
    async get(sqlText, params) {
      const { text, values } = toPositional(sqlText, params);
      return (await exec(text, values)).rows[0];
    },
    async run(sqlText, params) {
      const { text, values } = toPositional(sqlText, params);
      return { changes: (await exec(text, values)).rowCount };
    },
    async insert(sqlText, params) {
      let { text, values } = toPositional(sqlText, params);
      if (!/returning/i.test(text)) text += ' RETURNING id';
      return (await exec(text, values)).rows[0].id;
    },
    async exec(sqlText) {
      await (activeClient || pool).query(sqlText);
    },
    async tx(fn) {
      const client = await pool.connect();
      activeClient = client;
      try {
        await client.query('BEGIN');
        const result = await fn();
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        activeClient = null;
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
} else {
  /* -------------------------- SQLite driver -------------------------- */
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = path.resolve(backendRoot, process.env.DB_PATH || './data/etwood.db');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA journal_mode = WAL');
  raw.exec('PRAGMA foreign_keys = ON');

  // node:sqlite rejects an empty object for a statement with no placeholders.
  function prep(sqlText, params) {
    const s = raw.prepare(sqlText);
    s.setAllowBareNamedParameters(true);
    if (Array.isArray(params)) return [s, params];
    if (params && typeof params === 'object') {
      return [s, Object.keys(params).length ? [params] : []];
    }
    return [s, []];
  }

  db = {
    async all(sqlText, params) { const [s, a] = prep(sqlText, params); return s.all(...a); },
    async get(sqlText, params) { const [s, a] = prep(sqlText, params); return s.get(...a); },
    async run(sqlText, params) {
      const [s, a] = prep(sqlText, params);
      const r = s.run(...a);
      return { changes: r.changes };
    },
    async insert(sqlText, params) {
      const [s, a] = prep(sqlText, params);
      return Number(s.run(...a).lastInsertRowid);
    },
    async exec(sqlText) { raw.exec(sqlText); },
    async tx(fn) {
      raw.exec('BEGIN');
      try {
        const result = await fn();
        raw.exec('COMMIT');
        return result;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    },
    async close() { raw.close(); },
  };
}

/** Create tables if they do not exist, using the engine's schema file. */
export async function initSchema() {
  const file = isPg ? 'schema.pg.sql' : 'schema.sql';
  await db.exec(fs.readFileSync(path.join(__dirname, file), 'utf8'));
}

export default db;
