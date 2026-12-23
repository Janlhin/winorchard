/** What the log says about an error in the window's code. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { describeError } from '../../ui/shell/describeError.ts';

test('an error keeps its message and the first place it came from', () => {
  const error = new Error('No list');
  error.stack = 'Error: No list\n    at draw (app.js:10:5)\n    at run (app.js:2:1)';
  assert.equal(describeError(error), 'No list at draw (app.js:10:5)');
});

test('anything else that is thrown is written as text', () => {
  assert.equal(describeError('Update endpoint did not answer'), 'Update endpoint did not answer');
  assert.equal(describeError(undefined), 'undefined');
});
