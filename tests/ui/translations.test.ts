/** Every fixed piece of text the window passes to t() has a Simplified Chinese translation. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const UI_FOLDER = new URL('../../ui/', import.meta.url);
const chinese: Record<string, string> = JSON.parse(readFileSync(new URL('i18n/zh-CN.json', UI_FOLDER), 'utf8'));

/** The literal first argument of each t('…') or t("…") call. Text t() gets from a variable (Rust's messages, Topgrade step states) can't be found this way. */
const LITERAL_CALL = /\bt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !file.endsWith('bindings.ts'))
    .map((file) => join(folder, file));
}

test('every literal text in the window has a Chinese translation', () => {
  const missing: string[] = [];
  for (const file of sourceFiles(fileURLToPath(UI_FOLDER))) {
    for (const match of readFileSync(file, 'utf8').matchAll(LITERAL_CALL)) {
      const text = (match[1] ?? match[2]).replace(/\\(.)/g, '$1');
      if (!(text in chinese)) missing.push(text);
    }
  }
  assert.deepEqual(missing, []);
});

test('no translation is left behind for a text that is gone', () => {
  const rustFolder = fileURLToPath(new URL('../../src-tauri/src/', import.meta.url));
  const rustFiles = readdirSync(rustFolder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.rs'))
    .map((file) => join(rustFolder, file));
  const files = [...sourceFiles(fileURLToPath(UI_FOLDER)), ...rustFiles];
  const source = files
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n')
    .replace(/\\(['"])/g, '$1');
  const unused = Object.keys(chinese).filter((text) => !source.includes(`'${text}'`) && !source.includes(`"${text}"`));
  assert.deepEqual(unused, []);
});
