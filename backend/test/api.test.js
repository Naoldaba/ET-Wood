// API smoke tests. Run with: npm test
// Uses a throwaway database so it never touches real data.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const testDb = path.join(__dirname, '..', 'data', 'test.db');

// Must be set before server.js (and thus db.js) is imported.
process.env.DB_PATH = testDb;
process.env.JWT_SECRET = 'test-secret';

// Clean any leftovers from a previous run.
for (const suffix of ['', '-wal', '-shm', '-journal']) {
  fs.rmSync(testDb + suffix, { force: true });
}

const { default: app } = await import('../server.js');
const { default: db } = await import('../src/db.js');

after(async () => {
  await db.close(); // release the file handle before deleting (Windows locks it)
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    try { fs.rmSync(testDb + suffix, { force: true }); } catch { /* best effort */ }
  }
});

const unique = `t${Date.now()}@example.com`;
let token;

test('GET /api/health returns ok', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.status, 'ok');
});

test('GET /api/movies returns an array', async () => {
  const res = await request(app).get('/api/movies');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.data));
});

test('GET /api/genres returns an array', async () => {
  const res = await request(app).get('/api/genres');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.data));
});

test('register then access /me', async () => {
  const reg = await request(app).post('/api/auth/register')
    .send({ name: 'Tester', email: unique, password: 'secret123' });
  assert.equal(reg.status, 201);
  assert.ok(reg.body.data.token);
  token = reg.body.data.token;

  const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
  assert.equal(me.status, 200);
  assert.equal(me.body.data.email, unique);
  assert.equal(me.body.data.role, 'user');
});

test('duplicate registration is rejected', async () => {
  const res = await request(app).post('/api/auth/register')
    .send({ name: 'X', email: unique, password: 'secret123' });
  assert.equal(res.status, 409);
});

test('login with wrong password fails', async () => {
  const res = await request(app).post('/api/auth/login')
    .send({ email: unique, password: 'wrong' });
  assert.equal(res.status, 401);
});

test('watchlist requires authentication', async () => {
  const res = await request(app).get('/api/watchlist');
  assert.equal(res.status, 401);
});

test('non-admin cannot create a movie', async () => {
  const res = await request(app).post('/api/movies')
    .set('Authorization', `Bearer ${token}`)
    .send({ title: 'Nope', poster: '/img/x.jpg' });
  assert.equal(res.status, 403);
});
