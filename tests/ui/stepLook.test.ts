import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isReady, stepIcon } from '../../ui/system/stepLook.ts';

test('kinds of tools get their own icons', () => {
  assert.equal(stepIcon('Microsoft Store'), 'store');
  assert.equal(stepIcon('Update WSL'), 'terminal');
  assert.equal(stepIcon('Containers'), 'stack');
  assert.equal(stepIcon('GitHub CLI Extensions'), 'puzzle');
  assert.equal(stepIcon('rustup'), 'code');
  assert.equal(stepIcon('.NET'), 'code');
});

test('package managers and unknown tools get the package icon', () => {
  assert.equal(stepIcon('Scoop'), 'package');
  assert.equal(stepIcon('npm'), 'package');
  assert.equal(stepIcon('Something new'), 'package');
});

test('only ready steps start switched on', () => {
  assert.equal(isReady('Ready'), true);
  assert.equal(isReady('Check failed'), false);
  assert.equal(isReady('Needs a terminal'), false);
});
