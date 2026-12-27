import { writeFile } from 'node:fs/promises';
import { loadRedditData, THREAD_URL } from '../reddit.js';

const DEFAULT_OUTPUT = 'fallback-reports.json';
const REDDIT_PAGE = `${THREAD_URL}/`;
const USER_AGENT = process.env.REDDIT_USER_AGENT ||
  'Mozilla/5.0 (compatible; pebble-shipping-dashboard/1.0; +https://pebble-api.o-0.dev)';

function cookieHeader(cookies) {
  return [...cookies.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
}

function storeSetCookies(cookies, headers) {
  const values = typeof headers.getSetCookie === 'function'
    ? headers.getSetCookie()
    : [headers.get('set-cookie')].filter(Boolean);

  for (const value of values) {
    const [pair] = String(value).split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
}

async function solveRedditChallenge(cookies) {
  const response = await fetch(REDDIT_PAGE, {
    headers: {
      Accept: 'text/html',
      'User-Agent': USER_AGENT,
      ...(cookies.size ? { Cookie: cookieHeader(cookies) } : {})
    }
  });
  storeSetCookies(cookies, response.headers);

  const html = await response.text();
  const token = html.match(/name="token" value="([^"]+)"/)?.[1];
  const challenge = html.match(/\)\("([a-f0-9]+)"\)/)?.[1];
  if (!token || !challenge) return;

  const url = new URL(REDDIT_PAGE);
  url.searchParams.set('solution', challenge + challenge);
  url.searchParams.set('js_challenge', '1');
  url.searchParams.set('token', token);

  const solved = await fetch(url, {
    headers: {
      Accept: 'text/html',
      'User-Agent': USER_AGENT,
      ...(cookies.size ? { Cookie: cookieHeader(cookies) } : {})
    }
  });
  storeSetCookies(cookies, solved.headers);
  await solved.arrayBuffer();
}

async function main() {
  const output = process.argv[2] || DEFAULT_OUTPUT;
  const cookies = new Map();

  if (!process.env.REDDIT_COOKIE) {
    await solveRedditChallenge(cookies);
  }

  const fetcher = (url, init = {}) => fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      ...(cookies.size ? { Cookie: cookieHeader(cookies) } : {})
    }
  });

  const data = await loadRedditData({
    fetcher,
    delayMs: Number(process.env.REDDIT_DELAY_MS || 1000),
    userAgent: USER_AGENT,
    cookie: process.env.REDDIT_COOKIE,
    onProgress: message => console.error(message)
  });

  const payload = {
    ...data,
    source: THREAD_URL,
    generatedAt: new Date().toISOString(),
    fallback: true
  };

  await writeFile(output, JSON.stringify(payload, null, 2) + '\n');
  console.error(`Wrote ${output} with ${payload.entries.length} entries.`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
