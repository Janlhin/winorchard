/** When a window closed during an update may be freed, and when it must stay because it has something to tell. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { actionNeedsAttention, batchNeedsAttention } from '../../ui/shell/activity.ts';

test('a batch that ended well leaves nothing to read', () => {
  assert.equal(batchNeedsAttention({ phase: 'finished', items: [{ state: 'done' }, { state: 'notStarted' }] }), false);
});

test('a failed app or one that needs a restart does', () => {
  assert.equal(batchNeedsAttention({ phase: 'finished', items: [{ state: 'done' }, { state: 'failed' }] }), true);
  assert.equal(batchNeedsAttention({ phase: 'finished', items: [{ state: 'restart' }] }), true);
});

test('a batch still running has nothing to report yet', () => {
  assert.equal(batchNeedsAttention({ phase: 'running', items: [{ state: 'failed' }] }), false);
});

test('a single update needs attention when it threw, failed or needs a restart', () => {
  assert.equal(actionNeedsAttention(undefined), false);
  assert.equal(actionNeedsAttention({ status: 'success', data: { success: true, restartNeeded: false } }), false);
  assert.equal(actionNeedsAttention({ status: 'error' }), true);
  assert.equal(actionNeedsAttention({ status: 'success', data: { success: false } }), true);
  assert.equal(actionNeedsAttention({ status: 'success', data: { success: true, restartNeeded: true } }), true);
});

test('Topgrade steps need attention when any of them failed', () => {
  assert.equal(actionNeedsAttention({ status: 'success', data: [{ success: true }, { success: true }] }), false);
  assert.equal(actionNeedsAttention({ status: 'success', data: [{ success: true }, { success: false }] }), true);
});
