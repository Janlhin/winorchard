/** Every color of the design also has a value for Windows' contrast themes. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../../ui/styles/app.css', import.meta.url), 'utf8');

function colorsIn(block: string): string[] {
  const names = block.match(/--color-[\w-]+(?=:)/g) ?? [];
  return names.sort();
}

test("a contrast theme replaces every color with one of the theme's own", () => {
  const [, design] = css.match(/@theme \{([\s\S]*?)\n\}/) ?? [];
  const [, contrast] = css.match(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/) ?? [];
  assert.ok(design && contrast);
  assert.deepEqual(colorsIn(contrast), colorsIn(design));
});
