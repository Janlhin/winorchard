// Tests for ui/updates/selection.ts: click, Ctrl+click and Shift+click in the list of apps.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clickSelection, EMPTY_SELECTION, keepListed } from '../../ui/updates/selection.ts';

const ORDER = ['a', 'b', 'c', 'd', 'e'];
const PLAIN = { ctrl: false, shift: false };
const CTRL = { ctrl: true, shift: false };
const SHIFT = { ctrl: false, shift: true };

test('a plain click selects only that app', () => {
  const first = clickSelection(EMPTY_SELECTION, 'b', ORDER, PLAIN);
  const second = clickSelection(first, 'd', ORDER, PLAIN);
  assert.deepEqual(second, { ids: ['d'], anchor: 'd' });
});

test('ctrl+click adds an app, and a second ctrl+click removes it', () => {
  const one = clickSelection(EMPTY_SELECTION, 'b', ORDER, PLAIN);
  const two = clickSelection(one, 'd', ORDER, CTRL);
  assert.deepEqual(two.ids, ['b', 'd']);
  assert.deepEqual(clickSelection(two, 'd', ORDER, CTRL).ids, ['b']);
});

test('shift+click selects the range from the last clicked app, in either direction', () => {
  const start = clickSelection(EMPTY_SELECTION, 'd', ORDER, PLAIN);
  assert.deepEqual(clickSelection(start, 'b', ORDER, SHIFT).ids, ['b', 'c', 'd']);
  assert.deepEqual(clickSelection(start, 'e', ORDER, SHIFT).ids, ['d', 'e']);
});

test('shift+click with nothing clicked before selects just that app', () => {
  assert.deepEqual(clickSelection(EMPTY_SELECTION, 'c', ORDER, SHIFT), { ids: ['c'], anchor: 'c' });
});

test('apps that left the list leave the selection', () => {
  const kept = keepListed({ ids: ['a', 'c'], anchor: 'c' }, ['a', 'b']);
  assert.deepEqual(kept, { ids: ['a'], anchor: null });
});
