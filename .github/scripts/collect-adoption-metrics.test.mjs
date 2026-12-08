import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_COLUMNS,
  buildDailyRows,
  buildReferrerRows,
  mergeRows,
  parseCsv,
  toCsv,
} from './collect-adoption-metrics.mjs';

test('buildDailyRows joins npm, traffic and ci jobs by UTC day', () => {
  const rows = buildDailyRows({
    npmDownloads: [{ day: '2026-12-01', downloads: 12 }],
    clones: [{ timestamp: '2026-12-01T00:00:00Z', count: 9, uniques: 4 }],
    views: [{ timestamp: '2026-12-02T00:00:00Z', count: 3, uniques: 2 }],
    ciJobsByDay: new Map([['2026-12-01', 6]]),
  });
  assert.deepEqual(rows, [
    { date: '2026-12-01', npm_downloads: 12, clones: 9, clone_uniques: 4, ci_jobs: 6 },
    { date: '2026-12-02', views: 3, view_uniques: 2 },
  ]);
});

test('mergeRows keeps old days, overwrites overlapping fields and sorts by key', () => {
  const existing = [
    { date: '2026-11-20', npm_downloads: '5', clones: '1' },
    { date: '2026-12-01', npm_downloads: '10', clones: '2' },
  ];
  const incoming = [
    { date: '2026-12-02', npm_downloads: 7 },
    { date: '2026-12-01', clones: 8 },
  ];
  assert.deepEqual(mergeRows(existing, incoming, (row) => row.date), [
    { date: '2026-11-20', npm_downloads: '5', clones: '1' },
    { date: '2026-12-01', npm_downloads: '10', clones: 8 },
    { date: '2026-12-02', npm_downloads: 7 },
  ]);
});

test('mergeRows is idempotent when the same snapshot is collected twice', () => {
  const snapshot = buildReferrerRows('2026-12-08', [{ referrer: 'github.com', count: 5, uniques: 2 }]);
  const keyOf = (row) => `${row.snapshot_date}|${row.referrer}`;
  const once = mergeRows([], snapshot, keyOf);
  assert.deepEqual(mergeRows(once, snapshot, keyOf), once);
});

test('toCsv and parseCsv round trip, quoting commas and quotes', () => {
  const rows = [{ date: '2026-12-01', npm_downloads: 'a,"b"', clones: '' }];
  const parsed = parseCsv(toCsv(DAILY_COLUMNS, rows));
  assert.equal(parsed[0].npm_downloads, 'a,"b"');
  assert.equal(parsed[0].views, '');
});
