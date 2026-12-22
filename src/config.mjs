import { readFile } from 'node:fs/promises';

export const CONFIG_FILE = process.env.MONITORS_FILE || 'monitors.json';
export const DATA_DIR = process.env.DATA_DIR || 'data';

export function validateConfig(config) {
  const problems = [];
  const groups = new Set((config.groups || []).map(g => g.id));
  const seen = new Set();
  if (!config.monitors?.length) problems.push('there are no monitors');
  for (const m of config.monitors || []) {
    const label = m.id || m.name || 'a monitor';
    if (!/^[a-z0-9-]+$/.test(m.id || '')) problems.push(`${label}: id must use only a-z, 0-9 and -`);
    if (seen.has(m.id)) problems.push(`${label}: id is used twice`);
    seen.add(m.id);
    if (!m.name) problems.push(`${label}: name is missing`);
    if (!groups.has(m.group)) problems.push(`${label}: group "${m.group}" is not listed under groups`);
    if (!URL.canParse(m.url || '') || !/^https?:/.test(m.url)) problems.push(`${label}: url is not valid`);
    if (!m.expect) problems.push(`${label}: expect is missing, so a broken answer would pass`);
    try {
      new RegExp(m.expect?.pattern || '');
    } catch {
      problems.push(`${label}: expect.pattern is not a valid pattern`);
    }
  }
  if (problems.length) throw new Error(`${CONFIG_FILE} has problems:\n- ${problems.join('\n- ')}`);
  return config;
}

export async function loadConfig() {
  return validateConfig(JSON.parse(await readFile(CONFIG_FILE, 'utf8')));
}

export async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}
