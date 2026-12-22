/** An app's update keeps its progress and result while another app is on screen. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import { latestRun, updateRunFilter } from '../../ui/api/updateRun.ts';

const editor = { source: 'winget', id: 'Example.Editor' };
const viewer = { source: 'winget', id: 'Example.Viewer' };

/** What a pane opened now would show; nothing from the pane that pressed Update is used. */
function shown(client: QueryClient, pkg: typeof editor) {
  const runs = client.getMutationCache().findAll(updateRunFilter(pkg));
  return latestRun(runs.map((run) => run.state));
}

function startUpdate(client: QueryClient, pkg: typeof editor, result: Promise<unknown>) {
  const { mutationKey } = updateRunFilter(pkg);
  return client
    .getMutationCache()
    .build(client, { mutationKey, mutationFn: () => result })
    .execute(undefined);
}

test('a running update shows as running on its own app only', async () => {
  const client = new QueryClient();
  let finish: (outcome: unknown) => void = () => undefined;
  const done = startUpdate(client, editor, new Promise((resolve) => (finish = resolve)));
  assert.equal(shown(client, editor).isPending, true);
  assert.equal(shown(client, viewer).isPending, false);

  finish({ success: false, message: 'Blocked' });
  await done;
  assert.equal(shown(client, editor).isPending, false);
  assert.equal(shown(client, editor).data?.message, 'Blocked');
  assert.equal(shown(client, viewer).data, undefined);
  client.clear();
});

test('trying again replaces the earlier failure', async () => {
  const client = new QueryClient();
  await startUpdate(client, editor, Promise.reject(new Error('No connection'))).catch(() => undefined);
  assert.equal(shown(client, editor).error?.message, 'No connection');
  await startUpdate(client, editor, Promise.resolve({ success: true }));
  assert.equal(shown(client, editor).error, null);
  assert.equal(shown(client, editor).data?.success, true);
  client.clear();
});
