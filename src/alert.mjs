// Tells people about failures and recoveries. Reads data/status.json.
//
// GitHub issues: one open issue per site while it has failing APIs, closed on
// recovery. Webhook, Telegram and heartbeat are used only if configured.
import { pathToFileURL } from 'node:url';
import { DATA_DIR, readJson } from './config.mjs';
import { alertText } from './report.mjs';

const LABEL = 'api-down';
const marker = groupId => `<!-- api-tracker:${groupId} -->`;

async function send(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { 'content-type': 'application/json', ...options.headers },
    signal: AbortSignal.timeout(20000),
  });
  // The URL can hold a secret, so errors name only the host.
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.status === 204 ? null : res.text();
}

export function githubClient({ token, repo, api = 'https://api.github.com' }) {
  return async (method, path, body) => {
    const text = await send(`${api}/repos/${repo}${path}`, {
      method,
      body: body && JSON.stringify(body),
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'parliament-api-tracker' },
    });
    return text ? JSON.parse(text) : null;
  };
}

// Compares open issues with the current state, so a missed run repairs itself.
export async function syncIssues(gh, status, { owner, dashboardUrl }) {
  const open = await gh('GET', `/issues?state=open&labels=${LABEL}&per_page=100`);
  for (const group of status.groups) {
    const issue = open.find(i => i.body?.includes(marker(group.id)));
    const failing = status.monitors.some(m => m.group === group.id && m.status === 'down');
    const event = status.events.find(e => e.group === group.id);
    const { title, body } = alertText(status, group, dashboardUrl);
    const fullBody = `@${owner}\n\n${body}\n\n${marker(group.id)}`;
    if (failing && !issue) {
      const created = await gh('POST', '/issues', { title, body: fullBody, labels: [LABEL] });
      await gh('POST', `/issues/${created.number}/assignees`, { assignees: [owner] }).catch(() => {}); // An organisation can't be assigned.
      console.log(`Opened issue ${created.number}: ${title}`);
    } else if (failing && event?.type === 'changed') {
      await gh('PATCH', `/issues/${issue.number}`, { title, body: fullBody });
      await gh('POST', `/issues/${issue.number}/comments`, { body: `**${title}**\n\n${body}` });
    } else if (!failing && issue) {
      await gh('POST', `/issues/${issue.number}/comments`, { body: `**${title}**\n\n${body}` });
      await gh('PATCH', `/issues/${issue.number}`, { state: 'closed', state_reason: 'completed' });
      console.log(`Closed issue ${issue.number}`);
    }
  }
}

// Sends a clearly marked alert through every channel, to prove they reach you.
export function testStatus(status) {
  const group = { id: 'test', name: 'TEST ALERT, nothing is wrong' };
  const monitor = { ...status.monitors[0], group: 'test', name: 'Example API', status: 'down', reason: 'This is only a test of the alerts' };
  return { ...status, groups: [group], monitors: [monitor], events: [{ group: 'test', type: 'down' }] };
}

export async function sendMessages(status, env) {
  for (const event of status.events) {
    const group = status.groups.find(g => g.id === event.group);
    const { title, body } = alertText(status, group, env.DASHBOARD_URL);
    const text = `${title}\n\n${body}`;
    // Slack reads "text" and Discord reads "content" (2,000 characters at most).
    if (env.ALERT_WEBHOOK_URL) {
      const discord = new URL(env.ALERT_WEBHOOK_URL).host.endsWith('discord.com');
      await send(env.ALERT_WEBHOOK_URL, { method: 'POST', body: JSON.stringify(discord ? { content: text.slice(0, 1900) } : { text }) });
    }
    if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
      await send(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST', body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: text.slice(0, 4000) }),
      });
    }
  }
}

export async function runAlerts(status, env) {
  const jobs = [sendMessages(status, env)];
  if (env.GITHUB_TOKEN && env.GITHUB_REPOSITORY) {
    const gh = githubClient({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPOSITORY, api: env.GITHUB_API_URL });
    jobs.push(syncIssues(gh, status, { owner: env.GITHUB_REPOSITORY.split('/')[0], dashboardUrl: env.DASHBOARD_URL }));
  }
  // Tells an outside service that the tester itself is alive.
  if (env.HEARTBEAT_URL) jobs.push(send(env.HEARTBEAT_URL));
  const failed = (await Promise.allSettled(jobs)).filter(r => r.status === 'rejected');
  if (failed.length) throw new Error(`Some alerts were not sent: ${failed.map(f => f.reason.message).join('; ')}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const status = await readJson(`${DATA_DIR}/status.json`, null);
  if (!status) console.log('No results yet.');
  else if (process.env.TEST_ALERT === 'true') {
    await runAlerts(testStatus(status), process.env);
    console.log('Test alert sent. Close its issue once you have seen it.');
  } else {
    for (const e of status.events) console.log(`${e.group}: ${e.type}`);
    await runAlerts(status, process.env);
  }
}
