import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pushRecent, RECENT_SEARCHES_MAX, type RecentSearch } from '../../store/searchHistoryList.ts';

const s = (query: string, categoryId: number | null = null): RecentSearch => ({ query, categoryId, categoryLabel: categoryId ? 'Mode' : null });

test('pushRecent: newest first, duplicates moved to the top, case ignored', () => {
  let list = pushRecent([], s('veste'));
  list = pushRecent(list, s('gâteau'));
  list = pushRecent(list, s('Veste '));
  assert.deepEqual(
    list.map((r) => r.query),
    ['Veste', 'gâteau'],
  );
});

test('pushRecent: same words in another category is another search', () => {
  const list = pushRecent(pushRecent([], s('veste')), s('veste', 3));
  assert.equal(list.length, 2);
});

test('pushRecent: ignores empty searches and keeps the last ones only', () => {
  assert.deepEqual(pushRecent([], s('   ')), []);
  let list: RecentSearch[] = [];
  for (let i = 0; i < RECENT_SEARCHES_MAX + 3; i++) list = pushRecent(list, s(`mot ${i}`));
  assert.equal(list.length, RECENT_SEARCHES_MAX);
  assert.equal(list[0]?.query, `mot ${RECENT_SEARCHES_MAX + 2}`);
});
