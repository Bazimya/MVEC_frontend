import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missingRequired, compatibleSpecs, cleanSpecs, fieldForOption, optionName, variationFields } from './specs.js';

const fields = [
  { slug: 'brand', name: 'Brand', required: true },
  { slug: 'color', name: 'Color', variation: true },
  { slug: 'clothing-size', name: 'Available Sizes', variation: true },
  { slug: 'screen-size', name: 'Screen Size', required: true },
];

test('required fields without a value are listed', () => {
  assert.deepEqual(missingRequired(fields, { brand: 'HP', 'screen-size': { value: '' } }).map((f) => f.slug), []);
  assert.deepEqual(missingRequired(fields, { brand: '' }).map((f) => f.slug), ['brand', 'screen-size']);
});

test('changing category keeps only the values the new form has', () => {
  assert.deepEqual(compatibleSpecs(fields, { brand: 'HP', ram: '8 GB', color: '' }), { brand: 'HP' });
});

test('empty values and half-filled measurements are not saved', () => {
  assert.deepEqual(cleanSpecs({ a: '', b: [], c: { value: '', unit: 'in' }, d: { value: 6, unit: 'in' }, e: false, f: 'x' }), { d: { value: 6, unit: 'in' }, e: false, f: 'x' });
});

test('variant option names map to variation attributes', () => {
  assert.equal(fieldForOption(fields, 'Colour').slug, 'color');
  assert.equal(fieldForOption(fields, 'Size').slug, 'clothing-size');
  assert.equal(fieldForOption(fields, 'Fabric'), undefined);
  assert.deepEqual(variationFields(fields).map(optionName), ['Color', 'Size']);
});
