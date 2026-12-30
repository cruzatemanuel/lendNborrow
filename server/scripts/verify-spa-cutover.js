import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');

const server = await new Promise((resolve, reject) => {
  const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  instance.on('error', reject);
});

const address = server.address();
const baseUrl = `http://127.0.0.1:${address.port}`;

const results = [];

async function check(name, fn) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`[PASS] ${name}`);
  } catch (err) {
    results.push({ name, passed: false, error: err.message });
    console.error(`[FAIL] ${name}: ${err.message}`);
  }
}

try {
  await check('1. GET / returns 200 with React root', async () => {
    const res = await fetch(`${baseUrl}/`);
    const body = await res.text();
    assert.equal(res.status, 200, `Expected 200, got ${res.status}`);
    assert.ok(body.includes('<div id="root">'), 'Response missing <div id="root">');
  });

  await check('2. GET /auth-callback.html returns 200 (no 302) with React root', async () => {
    const res = await fetch(`${baseUrl}/auth-callback.html`, { redirect: 'manual' });
    const body = await res.text();
    assert.equal(res.status, 200, `Expected 200, got ${res.status}`);
    assert.ok(body.includes('<div id="root">'), 'Response missing <div id="root">');
  });

  await check('3. GET /api/nonexistent returns 404 JSON error', async () => {
    const res = await fetch(`${baseUrl}/api/nonexistent`);
    assert.equal(res.status, 404, `Expected 404, got ${res.status}`);
    const contentType = res.headers.get('content-type') || '';
    assert.ok(contentType.includes('application/json'), `Expected JSON content-type, got ${contentType}`);
    const data = await res.json();
    assert.equal(typeof data.error, 'string', 'Expected JSON error string');
    assert.ok(data.error.length > 0, 'Expected non-empty JSON error string');
  });

  await check('4. GET /package.json does not expose root package.json', async () => {
    const res = await fetch(`${baseUrl}/package.json`);
    const body = await res.text();
    assert.ok(!body.includes('"lendnborrow"'), 'Root package.json content is exposed!');
  });

  await check('5. GET /CONTEXT.md does not expose CONTEXT.md', async () => {
    const res = await fetch(`${baseUrl}/CONTEXT.md`);
    const body = await res.text();
    assert.ok(!body.includes('Official Project Context'), 'CONTEXT.md content is exposed!');
  });

  await check('6. GET /server/src/app.js does not expose server source', async () => {
    const res = await fetch(`${baseUrl}/server/src/app.js`);
    const body = await res.text();
    assert.ok(!body.includes('express.static'), 'server/src/app.js content is exposed!');
  });

  await check('7. GET /supabase/migrations/001_initial_schema.sql does not expose SQL migrations', async () => {
    const res = await fetch(`${baseUrl}/supabase/migrations/001_initial_schema.sql`);
    const body = await res.text();
    assert.ok(!body.includes('CREATE TABLE'), 'SQL migration content is exposed!');
  });

  await check('8. POST /nonexistent (non-GET, non-/api/*) returns 404', async () => {
    const res = await fetch(`${baseUrl}/nonexistent`, { method: 'POST' });
    assert.equal(res.status, 404, `Expected 404 for non-GET non-API route, got ${res.status}`);
  });
} finally {
  await new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

const failed = results.filter((r) => !r.passed);
console.log(`\nSPA Cutover Verification: ${results.length - failed.length}/${results.length} passed.`);
if (failed.length > 0) {
  process.exit(1);
}
