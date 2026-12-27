import { updateFromArchive } from './archive.js';
import { loadRedditData, THREAD_URL } from './reddit.js';
import bundledReports from './fallback-reports.json';

const CACHE_KEY = 'reports:v3';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
};

function logInfo(event, details = {}) {
  console.log(event, details);
}

function logError(event, error, details = {}) {
  console.error(event, {
    ...details,
    error: error instanceof Error ? error.message : String(error)
  });
}

function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders,
      ...(init.headers || {})
    }
  });
}

// The newest data we hold: the last successful refresh, or the snapshot shipped
// with this deploy if that is more recent or nothing has been stored yet.
async function currentReports(env) {
  let stored = null;
  try {
    stored = await env.REPORTS_CACHE.get(CACHE_KEY, { type: 'json', cacheTtl: 60 });
  } catch (error) {
    logError('reports.store.read_failed', error);
  }
  const isNewer = stored?.entries && Date.parse(stored.dataThrough) >= Date.parse(bundledReports.dataThrough);
  return isNewer ? { payload: stored, origin: 'KV' } : { payload: bundledReports, origin: 'BUNDLED' };
}

async function fetchReports(env, current) {
  const onProgress = message => logInfo('reports.fetch.progress', { message });
  // Reddit rejects logged-out requests, so only try it with a session cookie.
  if (env.REDDIT_COOKIE) {
    try {
      const data = await loadRedditData({
        fetcher: fetch,
        delayMs: 1000,
        userAgent: env.REDDIT_USER_AGENT,
        cookie: env.REDDIT_COOKIE,
        onProgress
      });
      // Reddit can cut a thread short; never trade history for a partial read.
      if (data.entries.length < current.entries.length) {
        throw new Error(`Reddit returned only ${data.entries.length} reports`);
      }
      const now = new Date().toISOString();
      return { ...data, source: THREAD_URL, dataThrough: now, generatedAt: now };
    } catch (error) {
      logError('reports.reddit.failed', error);
    }
  }
  return updateFromArchive(current, { fetcher: fetch, onProgress });
}

async function refreshReports(env) {
  const started = Date.now();
  const { payload: current } = await currentReports(env);
  try {
    const payload = await fetchReports(env, current);
    // No expiry: if every source goes down, the last good data stays up.
    await env.REPORTS_CACHE.put(CACHE_KEY, JSON.stringify(payload));
    logInfo('reports.refresh.success', {
      durationMs: Date.now() - started,
      entries: payload.entries.length,
      dataThrough: payload.dataThrough
    });
  } catch (error) {
    logError('reports.refresh.failed', error, { durationMs: Date.now() - started });
    throw error;
  }
}

async function handleReports(env) {
  const { payload, origin } = await currentReports(env);
  return jsonResponse(payload, { headers: { 'X-Reports-Source': origin } });
}

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(refreshReports(env));
  },

  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed' }, { status: 405 });
    }

    if (url.pathname === '/' || url.pathname === '/api/reports') {
      try {
        return await handleReports(env);
      } catch (error) {
        logError('reports.request.failed', error, {
          method: request.method,
          path: url.pathname
        });
        return jsonResponse({
          error: 'Failed to load reports',
          message: error instanceof Error ? error.message : String(error)
        }, { status: 502 });
      }
    }

    return jsonResponse({ error: 'Not found' }, { status: 404 });
  }
};
