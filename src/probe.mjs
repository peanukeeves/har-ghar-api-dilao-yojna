// One test of one API: fetch it, then check that the content is really there.

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Follows a dotted path such as "records" or "0.listOfQuestions".
export function getPath(value, path) {
  if (!path) return value;
  return path.split('.').reduce((v, key) => (v == null ? undefined : v[key]), value);
}

// Returns { ok, reason, items }. `reason` is a plain sentence when ok is false.
export function verify(body, expect = {}) {
  const fail = (reason, items = null) => ({ ok: false, reason, items });
  let items = null;

  if (expect.type === 'json') {
    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch {
      return fail('Expected JSON but got something else, often an error or block page');
    }
    const list = getPath(parsed, expect.path);
    if (expect.minItems != null || expect.fields) {
      if (!Array.isArray(list)) return fail(`The list "${expect.path || 'top level'}" is missing, so the format has changed`);
      items = list.length;
      if (items < (expect.minItems ?? 1)) return fail(`Only ${items} records, expected at least ${expect.minItems ?? 1}`, items);
      const missing = (expect.fields || []).filter(f => !(f in Object(list[0])));
      if (missing.length) return fail(`Records no longer have: ${missing.join(', ')}`, items);
    } else if (expect.path && list === undefined) {
      return fail(`"${expect.path}" is missing, so the format has changed`);
    }
  }

  if (expect.pattern) {
    items = (body.match(new RegExp(expect.pattern, 'gi')) || []).length;
    const min = expect.minItems ?? 1;
    if (items < min) return fail(`Found ${items} entries on the page, expected at least ${min}`, items);
  }

  const absent = (expect.contains || []).filter(text => !body.includes(text));
  if (absent.length) return fail(`Expected content is missing: ${absent.join(', ')}`, items);

  return { ok: true, reason: null, items };
}

export function describeError(err, timeoutMs) {
  if (err.name === 'TimeoutError') return `No complete answer within ${Math.round(timeoutMs / 1000)} seconds`;
  const code = err.cause?.code || err.code;
  if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO/.test(code || '')) return `Security certificate problem (${code})`;
  const known = {
    ENOTFOUND: 'The site address could not be found',
    EAI_AGAIN: 'The site address could not be looked up',
    ECONNREFUSED: 'The site refused the connection',
    ECONNRESET: 'The site dropped the connection',
    UND_ERR_SOCKET: 'The site dropped the connection',
    ETIMEDOUT: 'The connection timed out',
    UND_ERR_CONNECT_TIMEOUT: 'The connection timed out',
  };
  return `${known[code] || 'Request failed'} (${code || err.message})`;
}

async function attempt(monitor, settings) {
  const started = performance.now();
  const result = { ok: false, httpStatus: null, ms: null, items: null, reason: null };
  try {
    const res = await fetch(monitor.url, {
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; parliament-api-tracker/1.0)',
        accept: monitor.expect?.type === 'json' ? 'application/json' : 'text/html,*/*',
        ...monitor.headers,
      },
      signal: AbortSignal.timeout(settings.timeoutMs),
    });
    result.httpStatus = res.status;
    const body = await res.text();
    if (!res.ok) {
      const hint = [401, 403, 429].includes(res.status) ? ', which can mean the site is blocking this tester' : '';
      result.reason = `The site answered with error ${res.status}${hint}`;
    } else {
      Object.assign(result, verify(body, monitor.expect));
    }
  } catch (err) {
    result.reason = describeError(err, settings.timeoutMs);
  }
  result.ms = Math.round(performance.now() - started);
  return result;
}

// Tries again before calling an API down. `status` is up, slow or down.
export async function probe(monitor, defaults) {
  const settings = { ...defaults, ...monitor };
  const delays = settings.retryDelaysMs || [];
  let result;
  let attempts = 0;
  do {
    if (attempts) await sleep(delays[attempts - 1]);
    result = await attempt(monitor, settings);
    attempts++;
  } while (!result.ok && attempts <= delays.length);
  const status = !result.ok ? 'down' : result.ms > settings.slowMs ? 'slow' : 'up';
  const { ok, ...rest } = result;
  return { status, attempts, ...rest };
}

// Any HTTP answer from any control site proves this machine is online.
export async function isOnline(urls = []) {
  if (!urls.length) return true;
  const answers = await Promise.allSettled(urls.map(u => fetch(u, { signal: AbortSignal.timeout(15000) })));
  return answers.some(a => a.status === 'fulfilled');
}
