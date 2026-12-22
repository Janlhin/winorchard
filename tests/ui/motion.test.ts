/** The list's glide arithmetic, and the promise that animations stop when Windows' "Animation effects" is off. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { rowShifts } from '../../ui/motion/rowShifts.ts';

const CSS = readFileSync(new URL('../../ui/styles/motion.css', import.meta.url), 'utf8');

test('rows below a removed row glide up from where they were', () => {
  const before = new Map([
    ['a', 0],
    ['b', 54],
    ['c', 108],
  ]);
  const after = new Map([
    ['a', 0],
    ['c', 54],
  ]);
  assert.deepEqual([...rowShifts(before, after)], [['c', 54]]);
});

test('new rows and the first list do not glide', () => {
  assert.equal(rowShifts(new Map(), new Map([['a', 0]])).size, 0);
});

test('with animations off every shared length is zero', () => {
  const reduced = CSS.slice(CSS.indexOf('prefers-reduced-motion'));
  for (const [, name] of CSS.matchAll(/(--motion-(?:fast|normal|slow)): [1-9]/g)) {
    assert.match(reduced, new RegExp(`${name}: 0ms`));
  }
});

test('only the busy bar has a length of its own, so nothing else ignores that setting', () => {
  const timed = [...CSS.matchAll(/(?:animation|transition|transition-duration): ([^;]+);/g)].map((match) => match[1]);
  assert.deepEqual(
    timed.filter((value) => !value.includes('var(--motion-')),
    ['motion-busy 1.6s ease-in-out infinite'],
  );
});
