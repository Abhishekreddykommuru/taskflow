// End-to-end API tests using Node's built-in test runner and fetch (no Jest/Supertest).
// They start the real app on a random port against the database in .env,
// create throwaway users, and delete them at the end.
// Run: npm test
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
require('../config/env');
const pool = require('../config/db');
const app = require('../app');

let server;
let baseUrl;
const stamp = Date.now();
const alice = { name: 'Alice Test', email: `alice.${stamp}@test.dev`, password: 'secret123' };
const bob = { name: 'Bob Test', email: `bob.${stamp}@test.dev`, password: 'secret456' };

// Minimal client that remembers the auth cookie like a browser would.
function client() {
  let cookie = '';
  return {
    get cookie() {
      return cookie;
    },
    async request(method, path, body) {
      const res = await fetch(baseUrl + path, {
        method,
        headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      });
      const setCookie = res.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      const text = await res.text();
      return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
    },
  };
}

const a = client();
const b = client();
let taskId;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await pool.execute('DELETE FROM users WHERE email IN (?, ?)', [alice.email, bob.email]);
  await pool.end();
  server.close();
});

test('health check reports the database as connected', async () => {
  const res = await client().request('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.database, 'connected');
});

test('registration validates input (400 with field errors)', async () => {
  const res = await client().request('POST', '/api/auth/register', { name: 'A', email: 'nope', password: 'short' });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.name);
  assert.ok(res.body.error.details.email);
  assert.ok(res.body.error.details.password);
});

test('malformed JSON body → 400, not 500', async () => {
  const res = await client().request('POST', '/api/auth/login', '{"email": ');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'INVALID_JSON');
});

test('register → 201, sets an HttpOnly cookie, creates welcome tasks', async () => {
  const res = await a.request('POST', '/api/auth/register', alice);
  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, alice.email);
  assert.equal(res.body.user.password_hash, undefined, 'hash must never be returned');
  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.equal(res.body.user.task_count, 3);
});

test('duplicate email → 409 (case-insensitive)', async () => {
  const res = await client().request('POST', '/api/auth/register', { ...alice, email: alice.email.toUpperCase() });
  assert.equal(res.status, 409);
  assert.ok(res.body.error.details.email);
});

test('login with wrong password → 401 with a generic message', async () => {
  const wrong = await client().request('POST', '/api/auth/login', { email: alice.email, password: 'wrongpass1' });
  const unknown = await client().request('POST', '/api/auth/login', { email: `x${alice.email}`, password: 'wrongpass1' });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.body.error.message, unknown.body.error.message);
});

test('protected routes need a valid token', async () => {
  assert.equal((await client().request('GET', '/api/tasks')).status, 401);
  const forged = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: 'tf_token=abc.def.ghi' } });
  assert.equal(forged.status, 401);
});

test('create task → 201; invalid task → 400', async () => {
  const bad = await a.request('POST', '/api/tasks', { title: '  ', priority: 'Urgent', due_date: '2026-02-31' });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.body.error.details).sort(), ['due_date', 'priority', 'title']);

  const res = await a.request('POST', '/api/tasks', {
    title: 'Write report',
    description: 'Quarterly numbers',
    priority: 'High',
    due_date: '2020-01-01',
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.task.status, 'Pending');
  assert.equal(res.body.task.due_date, '2020-01-01', 'DATE must not shift by timezone');
  assert.equal(res.body.task.is_overdue, true);
  taskId = res.body.task.id;
});

test('list supports filters, search and pagination', async () => {
  const res = await a.request('GET', '/api/tasks?priority=High&search=report&limit=1');
  assert.equal(res.status, 200);
  assert.equal(res.body.tasks.length, 1);
  assert.equal(res.body.tasks[0].id, taskId);
  assert.equal(res.body.pagination.total, 1);

  const overdue = await a.request('GET', '/api/tasks?due=overdue');
  assert.ok(overdue.body.tasks.some((t) => t.id === taskId));

  const badFilter = await a.request('GET', '/api/tasks?status=Done');
  assert.equal(badFilter.status, 400);
});

test('SQL injection attempts are treated as plain text', async () => {
  const res = await a.request('GET', `/api/tasks?search=${encodeURIComponent("' OR 1=1 --")}&sort=${encodeURIComponent('title; DROP TABLE tasks')}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.tasks.length, 0);
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM tasks');
  assert.ok(n > 0, 'tasks table still exists');
});

test("another user can't read, edit or delete my task (404)", async () => {
  await b.request('POST', '/api/auth/register', bob);
  assert.equal((await b.request('GET', `/api/tasks/${taskId}`)).status, 404);
  assert.equal((await b.request('PUT', `/api/tasks/${taskId}`, { title: 'hacked' })).status, 404);
  assert.equal((await b.request('PATCH', `/api/tasks/${taskId}/status`, { status: 'Completed' })).status, 404);
  assert.equal((await b.request('DELETE', `/api/tasks/${taskId}`)).status, 404);
  const mine = await a.request('GET', `/api/tasks/${taskId}`);
  assert.equal(mine.body.task.title, 'Write report');
});

test('PATCH status sets and clears completed_at', async () => {
  const done = await a.request('PATCH', `/api/tasks/${taskId}/status`, { status: 'Completed' });
  assert.equal(done.status, 200);
  assert.ok(done.body.task.completed_at);
  assert.equal(done.body.task.is_overdue, false, 'completed tasks are never overdue');

  const reopened = await a.request('PATCH', `/api/tasks/${taskId}/status`, { status: 'In Progress' });
  assert.equal(reopened.body.task.completed_at, null);
});

test('PUT replaces the task', async () => {
  const res = await a.request('PUT', `/api/tasks/${taskId}`, { title: 'Write final report', priority: 'Low', status: 'Completed' });
  assert.equal(res.status, 200);
  assert.equal(res.body.task.title, 'Write final report');
  assert.equal(res.body.task.due_date, null);
});

test('dashboard stats come from the database', async () => {
  const res = await a.request('GET', '/api/dashboard/stats');
  assert.equal(res.status, 200);
  const { summary, by_priority: byPriority, completed_last_7_days: week } = res.body;
  assert.equal(summary.total, 4); // 3 welcome tasks + 1
  assert.equal(summary.completed, 1);
  assert.equal(summary.pending, 3);
  assert.equal(summary.completion_rate, 25);
  assert.equal(byPriority.length, 3);
  assert.equal(week.length, 7);
  assert.equal(week.at(-1).completed, 1);
});

test('delete → 204, then 404', async () => {
  assert.equal((await a.request('DELETE', `/api/tasks/${taskId}`)).status, 204);
  assert.equal((await a.request('GET', `/api/tasks/${taskId}`)).status, 404);
});

test('profile update rejects an email owned by someone else', async () => {
  const res = await a.request('PUT', '/api/users/me', { name: 'Alice', email: bob.email });
  assert.equal(res.status, 409);
});

test('change password requires the current password', async () => {
  const wrong = await a.request('PUT', '/api/users/me/password', { currentPassword: 'nope', newPassword: 'newpass123' });
  assert.equal(wrong.status, 400);
  const ok = await a.request('PUT', '/api/users/me/password', { currentPassword: alice.password, newPassword: 'newpass123' });
  assert.equal(ok.status, 200);
  const login = await client().request('POST', '/api/auth/login', { email: alice.email, password: 'newpass123' });
  assert.equal(login.status, 200);
});

test('logout clears the cookie', async () => {
  const res = await a.request('POST', '/api/auth/logout');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('set-cookie'), /tf_token=;/);
});

test('deleting the account cascades to tasks', async () => {
  const [[{ id }]] = await pool.execute('SELECT id FROM users WHERE email = ?', [bob.email]);
  assert.equal((await b.request('DELETE', '/api/users/me', { password: bob.password })).status, 204);
  const [[{ n }]] = await pool.execute('SELECT COUNT(*) AS n FROM tasks WHERE user_id = ?', [id]);
  assert.equal(n, 0);
});

test('unknown API route → JSON 404', async () => {
  const res = await client().request('GET', '/api/nope');
  assert.equal(res.status, 404);
  assert.ok(res.body.error.message);
});
