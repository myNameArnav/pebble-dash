import { dedupeByAuthorAndDevice, entryFromComment, THREAD_ID } from './reddit.js';

const ARCHIVE_URL = 'https://api.pullpush.io/reddit/search/comment/';
const PAGE_SIZE = 100;
// PullPush regularly takes 20-30s to answer.
const REQUEST_TIMEOUT_MS = 60 * 1000;
// Re-read a little history, because the archive can index comments out of order.
const OVERLAP_SECONDS = 24 * 60 * 60;

async function fetchPage(fetcher, before) {
  const params = new URLSearchParams({
    link_id: THREAD_ID,
    size: String(PAGE_SIZE),
    sort: 'desc'
  });
  if (before) params.set('before', String(before));
  const response = await fetcher(`${ARCHIVE_URL}?${params}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`Archive fetch failed: ${response.status}`);
  const body = await response.json();
  if (!Array.isArray(body?.data)) throw new Error('Unexpected archive payload');
  return body.data;
}

// Pages backwards from the newest comment until it reaches `sinceSeconds`.
export async function fetchArchivedComments({ fetcher = fetch, sinceSeconds = 0, onProgress } = {}) {
  const comments = new Map();
  let before = null;
  for (;;) {
    const page = await fetchPage(fetcher, before);
    const sizeBefore = comments.size;
    for (const comment of page) comments.set(comment.id, comment);
    onProgress?.(`Fetched ${comments.size} archived comments...`);
    if (page.length < PAGE_SIZE || comments.size === sizeBefore) break;
    // `before` is exclusive: step past the oldest second so ties are not lost.
    const oldest = Math.floor(Math.min(...page.map(comment => comment.created_utc)));
    if (oldest < sinceSeconds) break;
    before = oldest + 1;
  }
  return [...comments.values()].filter(comment => comment.created_utc >= sinceSeconds);
}

// Existing entries win over archived copies of the same comment: the archive
// keeps the text as first posted, while ours may include the author's edits.
export function mergeComments(payload, comments, now = new Date()) {
  const known = new Set(payload.entries.map(entry => entry.permalink));
  const added = comments
    .filter(comment => comment.parent_id === THREAD_ID)
    .map(entryFromComment)
    .filter(entry => entry && !known.has(entry.permalink));
  const newest = Math.max(
    Date.parse(payload.dataThrough) || 0,
    ...comments.map(comment => comment.created_utc * 1000)
  );
  return {
    ...payload,
    entries: dedupeByAuthorAndDevice([...payload.entries, ...added]),
    dataThrough: new Date(newest).toISOString(),
    generatedAt: now.toISOString()
  };
}

export async function updateFromArchive(payload, options = {}) {
  const through = Date.parse(payload.dataThrough) || 0;
  const comments = await fetchArchivedComments({
    ...options,
    sinceSeconds: Math.max(0, Math.floor(through / 1000) - OVERLAP_SECONDS)
  });
  return mergeComments(payload, comments);
}
