import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toggleId, specFiltersFrom } from './compare.js';

test('the comparison list adds, removes and keeps at most four', () => {
  assert.deepEqual(toggleId([], 'a'), ['a']);
  assert.deepEqual(toggleId(['a', 'b'], 'a'), ['b']);
  assert.deepEqual(toggleId(['a', 'b', 'c', 'd'], 'e'), ['b', 'c', 'd', 'e']);
});

test('specification filters come from f.* URL parameters', () => {
  const p = new URLSearchParams('q=x&f.ram=8 GB,16 GB&f.screen-size=13..15&f.empty=');
  assert.deepEqual(specFiltersFrom(p), { ram: '8 GB,16 GB', 'screen-size': '13..15' });
});
