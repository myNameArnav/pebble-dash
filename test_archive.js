import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchArchivedComments, mergeComments } from './archive.js';
import { normalizeEntry } from './parser.js';

const T0 = Date.UTC(2026, 8, 1) / 1000;
const link = id => `/r/pebble/comments/1sjk3c7/shipping_mega_thread/${id}/`;
const comment = (id, author, created, extra = 'Shipped: no', parent = 't3_1sjk3c7') => ({
  id, author, created_utc: created, parent_id: parent, link_id: 't3_1sjk3c7', permalink: link(id),
  body: `Model: Pebble Time 2\nOrdered: 2026-01-20\nBatch: 2\nDestination: US\n${extra}`
});
const base = { post: {}, entries: [], dataThrough: '2026-08-01T00:00:00.000Z' };

function fakeArchive(all) {
  const calls = [];
  return {
    calls,
    fetcher: async url => {
      const before = Number(new URL(url).searchParams.get('before')) || Infinity;
      calls.push(before);
      const data = all.filter(c => c.created_utc < before).sort((a, b) => b.created_utc - a.created_utc).slice(0, 100);
      return new Response(JSON.stringify({ data }));
    }
  };
}

test('pages through the whole archive without losing same-second comments', async () => {
  const all = Array.from({ length: 250 }, (_, i) => comment(`c${i}`, `u${i}`, T0 + Math.floor(i / 3)));
  const { fetcher } = fakeArchive(all);
  assert.equal((await fetchArchivedComments({ fetcher })).length, 250);
});

test('stops paging once it reaches known history', async () => {
  const all = Array.from({ length: 500 }, (_, i) => comment(`c${i}`, `u${i}`, T0 + i));
  const { fetcher, calls } = fakeArchive(all);
  const got = await fetchArchivedComments({ fetcher, sinceSeconds: T0 + 450 });
  assert.equal(got.length, 50);
  assert.equal(calls.length, 1);
});

test('archive errors are raised, not treated as empty', async () => {
  await assert.rejects(fetchArchivedComments({ fetcher: async () => new Response('', { status: 503 }) }));
});

test('a later Delivered report replaces the same author\'s Waiting report', () => {
  const merged = mergeComments(base, [
    comment('a', 'sam', T0), comment('b', 'sam', T0 + 9, 'Shipped: 2026-08-20\nArrived: 2026-08-28')
  ]);
  assert.deepEqual(merged.entries.map(e => e.status), ['Delivered']);
});

test('ignores replies and keeps the existing copy of a known comment', () => {
  const existing = mergeComments(base, [comment('a', 'sam', T0, 'Shipped: 2026-08-20')]);
  const merged = mergeComments(existing, [comment('a', 'sam', T0), comment('r', 'kim', T0 + 5, '', 't1_a')]);
  assert.deepEqual(merged.entries, existing.entries);
  assert.equal(merged.dataThrough, new Date((T0 + 5) * 1000).toISOString());
});

test('no new comments leaves the data date alone', () => {
  assert.equal(mergeComments(base, []).dataThrough, base.dataThrough);
});

test('an ambiguous date is never read as later than when the comment was seen', () => {
  const entry = { created: '2026-05-13T00:00:00Z', body: 'Destination: Canada\nConfirmation Email: 05/12/2026' };
  assert.equal(normalizeEntry(entry, { observedAt: new Date('2026-05-14') }).confirmDate, '2026-05-12');
});
