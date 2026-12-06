import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GIFT_CATALOG,
  SLEIGH_LEVELS,
  applySleighUpgrade,
  buildOccupancySet,
  calculateDeliveryRewards,
  canUpgradeSleigh,
  createGiftInstance,
  createStarterTray,
  getCityForRoute,
  getCurrentWeight,
  getSleighSpec,
  getTotalCells,
  rotateCellsY90,
  rotateGiftInstance,
  validatePlacement,
} from './rules';
import type { PlacedGiftRecord } from './types';

test('starter tray provides the 3 iconic modular gift shapes', () => {
  const tray = createStarterTray();
  assert.equal(tray.length, 3);
  assert.equal(tray[0].id, 'red_cube');
  assert.equal(tray[1].id, 'green_long');
  assert.equal(tray[2].id, 'gold_L');
});

test('rotating a 2x1x1 piece 4 times returns normalized original footprint', () => {
  const greenLong = createGiftInstance(GIFT_CATALOG[1]);
  const r1 = rotateGiftInstance(greenLong);
  assert.deepEqual(r1.cells, [
    [0, 0, 0],
    [0, 0, 1],
  ]);
  const r2 = rotateGiftInstance(r1);
  const r3 = rotateGiftInstance(r2);
  const r4 = rotateGiftInstance(r3);
  assert.deepEqual(r4.cells, greenLong.cells);
  assert.equal(r4.rotationSteps, 0);
});

test('rotating L-piece preserves cell count and keeps non-negative coordinates', () => {
  const goldL = GIFT_CATALOG[2].cells;
  const rotated = rotateCellsY90(goldL);
  assert.equal(rotated.length, 3);
  for (const [x, y, z] of rotated) {
    assert.ok(x >= 0 && y >= 0 && z >= 0);
  }
});

test('placement validation checks bounds, collisions, support, and weight limits', () => {
  const spec = getSleighSpec(0); // 4x3x2, 50 kg
  const red = createGiftInstance(GIFT_CATALOG[0]); // 1x1x1, 5kg
  const green = createGiftInstance(GIFT_CATALOG[1]); // 2x1x1, 10kg
  const occupancy = new Set<string>();

  // Valid on floor
  assert.deepEqual(validatePlacement(green, { gx: 0, gy: 0, gz: 0 }, spec, occupancy, 0), {
    valid: true,
    reason: 'ok',
  });

  // Out of bounds on X
  assert.deepEqual(validatePlacement(green, { gx: 3, gy: 0, gz: 0 }, spec, occupancy, 0), {
    valid: false,
    reason: 'bounds',
  });

  // Floating in air without support
  assert.deepEqual(validatePlacement(red, { gx: 1, gy: 1, gz: 1 }, spec, occupancy, 0), {
    valid: false,
    reason: 'floating',
  });

  // Add support at (1, 0, 1) -> stacking on (1, 1, 1) becomes valid
  occupancy.add('1,0,1');
  assert.deepEqual(validatePlacement(red, { gx: 1, gy: 1, gz: 1 }, spec, occupancy, 5), {
    valid: true,
    reason: 'ok',
  });

  // Collision on occupied cell
  assert.deepEqual(validatePlacement(red, { gx: 1, gy: 0, gz: 1 }, spec, occupancy, 5), {
    valid: false,
    reason: 'collision',
  });

  // Exceeding weight limit
  assert.deepEqual(validatePlacement(green, { gx: 0, gy: 0, gz: 0 }, spec, occupancy, 45), {
    valid: false,
    reason: 'weight',
  });
});

test('delivery rewards scale with space efficiency and city multiplier', () => {
  const spec = getSleighSpec(0); // 24 cells
  const placed: PlacedGiftRecord[] = [
    {
      instanceId: 'g1',
      templateId: 'red_cube',
      name: 'Caja Roja',
      weight: 5,
      value: 30,
      color: 0xd92638,
      ribbon: 0xfacc15,
      anchor: { gx: 0, gy: 0, gz: 0 },
      cells: [[0, 0, 0]],
    },
    {
      instanceId: 'g2',
      templateId: 'green_long',
      name: 'Caja Larga',
      weight: 10,
      value: 60,
      color: 0x15803d,
      ribbon: 0xef4444,
      anchor: { gx: 1, gy: 0, gz: 0 },
      cells: [
        [1, 0, 0],
        [2, 0, 0],
      ],
    },
    {
      instanceId: 'g3',
      templateId: 'gold_L',
      name: 'Pieza en L',
      weight: 14,
      value: 95,
      color: 0xd99b1e,
      ribbon: 0xb91c1c,
      anchor: { gx: 0, gy: 0, gz: 1 },
      cells: [
        [0, 0, 1],
        [1, 0, 1],
        [0, 0, 2],
      ],
    },
  ];

  assert.equal(getCurrentWeight(placed), 29);
  assert.equal(buildOccupancySet(placed).size, 6);

  const nySummary = calculateDeliveryRewards(placed, spec, 0);
  const tokyoSummary = calculateDeliveryRewards(placed, spec, 1);

  assert.equal(nySummary.cityName, 'Nueva York');
  assert.equal(nySummary.nextCityName, 'Tokio');
  assert.equal(nySummary.usedCells, 6);
  assert.equal(nySummary.totalCells, 24);
  assert.equal(nySummary.efficiencyPct, 25);
  assert.ok(nySummary.coinsEarned > 185);
  assert.ok(nySummary.spiritEarned > 0);
  assert.ok(tokyoSummary.coinsEarned > nySummary.coinsEarned);
});

test('sleigh upgrades deduct coins and expand capacity up to max level', () => {
  assert.equal(canUpgradeSleigh(119, 0), false);
  assert.equal(canUpgradeSleigh(120, 0), true);

  const upgraded = applySleighUpgrade(150, 0);
  assert.equal(upgraded.upgraded, true);
  assert.equal(upgraded.coins, 30);
  assert.equal(upgraded.levelIndex, 1);
  assert.equal(getTotalCells(getSleighSpec(1)), 36);

  const maxIdx = SLEIGH_LEVELS.length - 1;
  assert.equal(canUpgradeSleigh(9999, maxIdx), false);
});

test('city progression wraps cleanly into subsequent tours', () => {
  assert.equal(getCityForRoute(0).name, 'Nueva York');
  assert.equal(getCityForRoute(1).name, 'Tokio');
  assert.equal(getCityForRoute(2).name, 'Ciudad de México');
  assert.equal(getCityForRoute(3).name, 'Londres');
  assert.equal(getCityForRoute(8).name, 'Nueva York II');
});
