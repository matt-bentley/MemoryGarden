import assert from 'node:assert/strict';
import test from 'node:test';
import { AdaptiveResolution } from '../src/core/AdaptiveResolution.ts';

test('isolated stalls and background pauses do not reduce resolution', () => {
  const budget = new AdaptiveResolution();
  for (let second = 0; second < 10; second++) {
    budget.sample(0.1);
    for (let frame = 0; frame < 54; frame++) budget.sample(1 / 60);
  }
  budget.sample(15);
  assert.equal(budget.scale, 1);
});

test('slow frames step down within the limit, stable frames restore full resolution', () => {
  const budget = new AdaptiveResolution();
  for (let frame = 0; frame < 75; frame++) budget.sample(1 / 30);
  assert.equal(budget.scale, 0.975);
  for (let frame = 0; frame < 300; frame++) budget.sample(1 / 30);
  assert.equal(budget.scale, 0.95);
  for (let frame = 0; frame < 250; frame++) budget.sample(1 / 50);
  assert.equal(budget.scale, 0.95);
  for (let frame = 0; frame < 1200; frame++) budget.sample(1 / 60);
  assert.equal(budget.scale, 1);
});