/** Questions to Rust are answered on this PC, so they work without a connection. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { MutationObserver, onlineManager, QueryClient } from '@tanstack/query-core';
import { QUERY_DEFAULTS } from '../../ui/api/queryDefaults.ts';

const LONG_ENOUGH_MS = 500;

/** `null` when it doesn't answer: without a connection, a paused question waits for good. */
function answer<T>(asked: Promise<T>): Promise<T | null> {
  return Promise.race([asked, new Promise<null>((done) => setTimeout(done, LONG_ENOUGH_MS, null))]);
}

test('lists and actions work while Windows is offline', async () => {
  const client = new QueryClient({ defaultOptions: QUERY_DEFAULTS });
  onlineManager.setOnline(false);
  try {
    const list = client.fetchQuery({ queryKey: ['updates'], queryFn: async () => 'list' });
    assert.equal(await answer(list), 'list');
    const run = new MutationObserver(client, { mutationFn: async () => 'ran' });
    assert.equal(await answer(run.mutate()), 'ran');
  } finally {
    onlineManager.setOnline(true);
    client.clear();
  }
});
