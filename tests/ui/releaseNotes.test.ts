/** The release notes: reading them, checking the changelog's format, and showing them once after an update. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { entries, releaseNotes } from '../../tools/release-notes.mjs';
import { noteProblems, parseNotes, pieces } from '../../ui/releaseNotes/format.ts';
import { wasUpdated } from '../../ui/releaseNotes/seen.ts';

const changelog = readFileSync(new URL('../../docs/CHANGELOG.md', import.meta.url), 'utf8');

test('every entry of the changelog follows the format', () => {
  const all = entries(changelog);
  assert.ok(all.length > 0);
  for (const { version, body } of all) assert.deepEqual(noteProblems(body), [], version);
});

test('the check names unknown, misplaced, repeated and missing sections', () => {
  assert.deepEqual(noteProblems('### 🐛 Fixed\n- a\n### ✨ New\n- b'), ['"New" must come before "Fixed"']);
  assert.deepEqual(noteProblems('### ✨ New\n### ✨ New'), ['"New" appears twice']);
  assert.deepEqual(noteProblems('### ✨ New\n### 🚀 Shiny'), ['unknown section "🚀 Shiny"']);
  assert.deepEqual(noteProblems('## ✨ New'), ['write "✨ New" as ### ✨ New']);
  assert.deepEqual(noteProblems('Just text'), ['it has no sections']);
});

test('the window reads what the release tool writes, without the download part', () => {
  const written = releaseNotes('## v1.1.0 — logos\n\nHello.\n\n### ✨ New\n\n- **One** thing\n- Two\n', '1.1.0');
  const notes = parseNotes(written.replaceAll('\n', '\r\n'));
  assert.equal(notes.title, 'v1.1.0 — logos');
  assert.deepEqual(notes.intro, ['Hello.']);
  assert.deepEqual(
    notes.sections.map((section) => [section.kind, section.items]),
    [['new', ['**One** thing', 'Two']]],
  );
  assert.ok(written.includes('WinOrchard_1.1.0_x64-setup.exe'));
});

test('a performance heading may carry a note, and unknown sections are left out', () => {
  const { sections, intro } = parseNotes('### ⚡ Performance — v1.1.0 vs v1.0.0\n- a\n### Other\n- hidden\ntext');
  assert.equal(sections.length, 1);
  assert.equal(sections[0].note, 'v1.1.0 vs v1.0.0');
  assert.deepEqual(intro, []);
});

test('a version without an entry stops the release', () => {
  assert.throws(() => releaseNotes(changelog, '0.0.0'), /no entry for v0\.0\.0/);
});

test('lines are split at bold, code and https links only', () => {
  assert.deepEqual(pieces('**A** b `c` [d](https://x.dev/e).'), [
    { text: 'A', style: 'bold' },
    { text: ' b ' },
    { text: 'c', style: 'code' },
    { text: ' ' },
    { text: 'd', url: 'https://x.dev/e' },
    { text: '.' },
  ]);
  assert.deepEqual(pieces('[x](file:///c:/a)'), [{ text: '[x](file:///c:/a)' }]);
});

test('notes open after an update, not on a first start', () => {
  assert.equal(wasUpdated('1.0.0', '1.1.0', true), true);
  assert.equal(wasUpdated('1.1.0', '1.1.0', true), false);
  assert.equal(wasUpdated(null, '1.0.0', false), false);
  assert.equal(wasUpdated(null, '1.0.0', true), true, 'coming from a version that stored no number');
});
