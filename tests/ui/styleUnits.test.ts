/**
 * Sizes in inline styles carry their unit. Preact 11 no longer adds `px` to plain numbers (only its React layer does),
 * and a browser ignores a size without a unit, so an icon would silently lose its size.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const UI_FOLDER = fileURLToPath(new URL('../../ui/', import.meta.url));

/** The inside of the object in each style={{ … }} or style={condition ? { … } : undefined}. */
const STYLE_OBJECT = /style=\{[^\n]*?\{\s(.*?)\s\}/gs;

/** A size property whose value is not written as text, the short form `{ minWidth }` included. */
const SIZE_WITHOUT_UNIT = /\b(?:width|height|(?:min|max)(?:Width|Height)|fontSize)\b(?!:\s*['"`])/;

function sizesWithoutUnit(source: string): string[] {
  // The names inside `${…}` are values, not properties, so they are left out.
  const styles = [...source.matchAll(STYLE_OBJECT)].map((match) => match[1].replace(/\$\{[^}]*\}/g, ''));
  return styles.filter((style) => SIZE_WITHOUT_UNIT.test(style));
}

test('the check tells sizes with a unit from sizes without one', () => {
  assert.equal(sizesWithoutUnit('style={{ fontSize: size }}').length, 1);
  assert.equal(sizesWithoutUnit('style={minWidth ? { minWidth } : undefined}').length, 1);
  assert.equal(sizesWithoutUnit('style={{ fontSize: `${size}px` }}').length, 0);
  assert.equal(sizesWithoutUnit('style={minWidth ? { minWidth: `${minWidth}px` } : undefined}').length, 0);
});

test('every size in an inline style has a unit', () => {
  const components = readdirSync(UI_FOLDER, { recursive: true, encoding: 'utf8' }).filter((file) =>
    file.endsWith('.tsx'),
  );
  const missing = components.flatMap((file) => sizesWithoutUnit(readFileSync(join(UI_FOLDER, file), 'utf8')));
  assert.deepEqual(missing, []);
});
