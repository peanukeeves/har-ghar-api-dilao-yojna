import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { githubClient, runAlerts, syncIssues, testStatus } from '../src/alert.mjs';
import { mergeRun } from '../src/check.mjs';
import { validateConfig } from '../src/config.mjs';
import { probe, verify } from '../src/probe.mjs';

let server, base, hits;
const received = [];
before(async () => {
  server = createServer(async (req, res) => {
    hits++;
    let body = '';
    for await (const chunk of req) body += chunk;
    received.push({ method: req.method, url: req.url, body });
    if (req.url === '/flaky' && hits < 2) return res.writeHead(503).end();
    if (req.url.startsWith('/blocked')) return res.writeHead(403).end();
    if (req.url === '/hang') return;
    res.end(req.url === '/html' ? '<h1>Maintenance</h1>' : '{"records":[{"name":"A"}]}');
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); });

const defaults = { timeoutMs: 300, slowMs: 5000, retryDelaysMs: [5, 5] };
const expect = { type: 'json', path: 'records', minItems: 1, fields: ['name'] };
const run = path => { hits = 0; return probe({ url: base + path, expect }, defaults); };

test('a good answer is up', async () => {
  const r = await run('/ok');
  assert.equal(r.status, 'up');
  assert.equal(r.items, 1);
});
test('one bad moment is retried, not reported', async () => {
  const r = await run('/flaky');
  assert.equal(r.status, 'up');
  assert.equal(r.attempts, 2);
});
test('blocks, hangs and wrong content are down after three tries', async () => {
  for (const [path, reason] of [['/blocked', /403.*blocking/], ['/hang', /No complete answer/], ['/html', /Expected JSON/]]) {
    const r = await run(path);
    assert.equal(r.status, 'down', path);
    assert.equal(r.attempts, 3);
    assert.match(r.reason, reason);
  }
});
test('content checks catch empty and changed data', () => {
  assert.match(verify('{"records":[]}', expect).reason, /Only 0 records/);
  assert.match(verify('{"rows":[]}', expect).reason, /format has changed/);
  assert.match(verify('{"records":[{"title":"A"}]}', expect).reason, /no longer have: name/);
  assert.match(verify('<p></p>', { type: 'html', pattern: '<h3', minItems: 2 }).reason, /Found 0 entries/);
  assert.match(verify('<p></p>', { type: 'html', contains: ['Bill'] }).reason, /missing: Bill/);
});

const config = {
  title: 'T', timezone: 'Asia/Kolkata', overdueAfterHours: 13,
  groups: [{ id: 'g', name: 'Site' }],
  monitors: ['a', 'b'].map(id => ({ id, group: 'g', name: id.toUpperCase(), url: 'https://example.com/', expect: {} })),
};
const res = status => ({ status, attempts: 3, httpStatus: 200, ms: 100, items: 1, reason: status === 'down' ? 'Broken' : null });
const step = (prev, a, b, t) => mergeRun(config, prev, { a: res(a), b: res(b) }, `2026-12-22T0${t}:00:00.000Z`);

test('an outage makes one alert, then changed, then recovered', () => {
  const s1 = step(null, 'up', 'up', 1);
  const s2 = step(s1, 'down', 'up', 2);
  const s3 = step(s2, 'down', 'up', 3);
  const s4 = step(s3, 'down', 'down', 4);
  const s5 = step(s4, 'up', 'slow', 5);
  assert.deepEqual([s1, s2, s3, s4, s5].map(s => s.events.map(e => e.type).join()), ['', 'down', '', 'changed', 'recovered']);
  assert.equal(s4.monitors[0].since, s2.testedAt);
  assert.equal(s4.monitors[0].lastOkAt, s1.testedAt);
  assert.equal(s5.monitors[0].recent.length, 5);
});

test('issues open once, update, and close on recovery', async () => {
  let issues = [];
  const calls = [];
  const gh = async (method, path, body) => {
    calls.push(`${method} ${path}`);
    if (method === 'GET') return issues.filter(i => i.state === 'open');
    if (path === '/issues') { issues.push({ number: 1, state: 'open', ...body }); return issues[0]; }
    if (method === 'PATCH') Object.assign(issues[0], body);
    return {};
  };
  const opts = { owner: 'me', dashboardUrl: 'https://d/' };
  const s1 = step(null, 'down', 'up', 1);
  await syncIssues(gh, s1, opts);
  assert.match(issues[0].title, /Site: 1 of 2 APIs not working/);
  assert.match(issues[0].body, /@me[\s\S]*A: Broken/);
  const s2 = step(s1, 'down', 'up', 2);
  await syncIssues(gh, s2, opts);
  assert.equal(calls.filter(c => c.endsWith('/comments')).length, 0, 'no repeat alert while nothing changed');
  await syncIssues(gh, step(s2, 'up', 'up', 3), opts);
  assert.equal(issues[0].state, 'closed');
  assert.equal(issues.length, 1);
});

test('webhook gets the message, and a failed alert is reported without its address', async () => {
  received.length = 0;
  const status = step(null, 'down', 'up', 1);
  await runAlerts(status, { ALERT_WEBHOOK_URL: `${base}/hook` });
  assert.match(JSON.parse(received[0].body).text, /Site: 1 of 2/);
  await assert.rejects(runAlerts(status, { ALERT_WEBHOOK_URL: `${base}/blocked?key=secret` }),
    err => /403/.test(err.message) && !/secret/.test(err.message));
});

test('a test alert is clearly marked and never blames a real site', async () => {
  received.length = 0;
  await runAlerts(testStatus(step(null, 'up', 'up', 1)), { ALERT_WEBHOOK_URL: `${base}/hook` });
  assert.match(JSON.parse(received[0].body).text, /^TEST ALERT, nothing is wrong/);
});

test('the GitHub client sends to the right repository', async () => {
  received.length = 0;
  await githubClient({ token: 't', repo: 'o/r', api: base })('GET', '/issues');
  assert.equal(received[0].url, '/repos/o/r/issues');
});

test('monitors.json is valid, and mistakes are explained', async () => {
  validateConfig(JSON.parse(await readFile('monitors.json', 'utf8')));
  assert.throws(() => validateConfig({ groups: [], monitors: [{ id: 'A b', url: 'x' }] }), /id must use[\s\S]*group[\s\S]*url/);
});
