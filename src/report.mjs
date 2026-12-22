// Plain-text views of the results: STATUS.md and the alert wording.

export const LABEL = { up: '✅ Working', slow: '🟡 Slow', down: '❌ Not working' };

export function formatTime(iso, timezone) {
  if (!iso) return 'never';
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: timezone,
  }).format(new Date(iso)) + (timezone === 'Asia/Kolkata' ? ' IST' : ` (${timezone})`);
}

const cell = text => String(text).replaceAll('|', '\\|').replaceAll('\n', ' ');

export function statusMarkdown(status) {
  const time = iso => formatTime(iso, status.timezone);
  const parts = [`# ${status.title}`, '', `Last tested: **${time(status.testedAt)}**`, ''];
  for (const g of status.groups) {
    parts.push(`## ${g.name}`, '', '| API | Status | Response | Details |', '|---|---|---|---|');
    for (const m of status.monitors.filter(m => m.group === g.id)) {
      const details = m.reason ? `${m.reason}. Last worked: ${time(m.lastOkAt)}` : m.items != null ? `${m.items} records found` : '';
      parts.push(`| [${cell(m.name)}](${m.url}) | ${LABEL[m.status]} | ${(m.ms / 1000).toFixed(1)} s | ${cell(details)} |`);
    }
    parts.push('');
  }
  return parts.join('\n');
}

export function alertText(status, group, dashboardUrl) {
  const mine = status.monitors.filter(m => m.group === group.id);
  const down = mine.filter(m => m.status === 'down');
  const time = iso => formatTime(iso, status.timezone);
  const link = dashboardUrl ? `\n\nDashboard: ${dashboardUrl}` : '';
  if (!down.length) {
    return { title: `${group.name} is working again`, body: `All ${mine.length} ${group.name} APIs passed at ${time(status.testedAt)}.${link}` };
  }
  const list = down.map(m => `- ${m.name}: ${m.reason}. Failing since ${time(m.since)}, last worked ${time(m.lastOkAt)}.`);
  const all = down.length === mine.length && mine.length > 1
    ? '\n\nEvery API on this site failed together, so the site may be offline or blocking the tester. Open it in your browser to tell which.' : '';
  return {
    title: `${group.name}: ${down.length} of ${mine.length} APIs not working`,
    body: `Tested ${time(status.testedAt)}. Each was tried ${Math.max(...down.map(m => m.attempts))} times.\n\n${list.join('\n')}${all}${link}`,
  };
}
