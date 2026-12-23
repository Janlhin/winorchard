/** The keys that scroll long release notes. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { scrollDistance } from '../../ui/releaseNotes/scrollKeys.ts';

test('a page moves by less than what is on screen, so no line is skipped', () => {
  for (const key of ['PageDown', ' ']) {
    const distance = scrollDistance(key, false, 300)!;
    assert.ok(distance > 150 && distance < 300);
  }
  assert.ok(scrollDistance('PageUp', false, 300)! < 0);
  assert.ok(scrollDistance(' ', true, 300)! < 0);
});

test('Home and End reach the ends, and other keys are left alone', () => {
  assert.ok(scrollDistance('End', false, 300)! > 1e6);
  assert.ok(scrollDistance('Home', false, 300)! < -1e6);
  assert.equal(scrollDistance('Tab', false, 300), undefined);
  assert.equal(scrollDistance('Enter', false, 300), undefined);
});
