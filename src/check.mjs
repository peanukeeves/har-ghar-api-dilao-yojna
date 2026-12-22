// Tests every API in monitors.json and records the results in data/.
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { DATA_DIR, loadConfig, readJson } from './config.mjs';
import { isOnline, probe } from './probe.mjs';
import { statusMarkdown } from './report.mjs';

const RECENT_RUNS = 120; // about a month at four runs a day

// Folds one run into the saved status. Pure, so it can be tested.
export function mergeRun(config, previous, results, testedAt) {
  const before = new Map((previous?.monitors || []).map(m => [m.id, m]));
  const monitors = config.monitors.map(m => {
    const old = before.get(m.id);
    const r = results[m.id];
    const wasDown = old?.status === 'down';
    const isDown = r.status === 'down';
    const point = { t: testedAt, s: r.status, ms: r.ms, ...(r.reason && { why: r.reason }) };
    return {
      id: m.id,
      group: m.group,
      name: m.name,
      url: m.url,
      ...r,
      testedAt,
      since: old && wasDown === isDown ? old.since : testedAt,
      lastOkAt: isDown ? old?.lastOkAt ?? null : testedAt,
      recent: [...(old?.recent || []), point].slice(-RECENT_RUNS),
    };
  });

  const events = [];
  for (const g of config.groups) {
    const down = list => list.filter(m => m.group === g.id && m.status === 'down').map(m => m.id);
    const now = down(monitors);
    const then = down([...before.values()]);
    if (now.length && !then.length) events.push({ group: g.id, type: 'down' });
    else if (!now.length && then.length) events.push({ group: g.id, type: 'recovered' });
    else if (now.join() !== then.join()) events.push({ group: g.id, type: 'changed' });
  }

  return {
    title: config.title,
    timezone: config.timezone,
    overdueAfterHours: config.overdueAfterHours,
    testedAt,
    lastAttemptAt: testedAt,
    lastAttemptOk: true,
    groups: config.groups,
    events,
    monitors,
  };
}

async function main() {
  const config = await loadConfig();
  const statusFile = `${DATA_DIR}/status.json`;
  const previous = await readJson(statusFile, null);
  const testedAt = new Date().toISOString();
  await mkdir(`${DATA_DIR}/history`, { recursive: true });

  if (!(await isOnline(config.control))) {
    // This machine is offline, so a failure would say nothing about the APIs.
    if (previous) {
      const kept = { ...previous, lastAttemptAt: testedAt, lastAttemptOk: false, events: [] };
      await writeFile(statusFile, JSON.stringify(kept, null, 1) + '\n');
    }
    console.error('This machine has no internet access, so nothing was tested.');
    process.exitCode = 1;
    return;
  }

  // One site at a time per group, so a small public site is never hit in bulk.
  const results = {};
  await Promise.all(config.groups.map(async g => {
    for (const m of config.monitors.filter(m => m.group === g.id)) {
      const r = (results[m.id] = await probe(m, config.defaults));
      console.log(`${r.status.toUpperCase().padEnd(5)} ${m.id} ${r.ms} ms, ${r.attempts} attempt(s)${r.reason ? `: ${r.reason}` : ''}`);
    }
  }));

  const status = mergeRun(config, previous, results, testedAt);
  await writeFile(statusFile, JSON.stringify(status, null, 1) + '\n');
  const lines = status.monitors.map(({ id, status: s, httpStatus, ms, items, attempts, reason }) =>
    JSON.stringify({ t: testedAt, id, s, http: httpStatus, ms, items, attempts, ...(reason && { why: reason }) }));
  await appendFile(`${DATA_DIR}/history/${testedAt.slice(0, 7)}.jsonl`, lines.join('\n') + '\n');
  await writeFile('STATUS.md', statusMarkdown(status));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
