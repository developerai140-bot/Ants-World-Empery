import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addResourcesClamped,
  canAfford,
  canUnlockSkill,
  computeModifiers,
  computeScore,
  createInitialChamberLevels,
  evaluateOutcome,
  getChamberUpgradeCost,
  getDayPhase,
  getHatchCost,
  getTurretCost,
  groundHeightAt,
  pickNextWeather,
  planWaveEnemies,
  spendResources,
} from './rules';

test('chamber upgrade costs scale and stop at max level', () => {
  const c1 = getChamberUpgradeCost('royal', 1);
  const c2 = getChamberUpgradeCost('royal', 2);
  const cMax = getChamberUpgradeCost('royal', 5);
  assert.ok(c1 && c2);
  assert.ok(c2.food > c1.food);
  assert.ok(c2.wood > c1.wood);
  assert.equal(cMax, null);
});

test('resource spending and clamping obey storage cap', () => {
  const start = { food: 100, wood: 50, amber: 20 };
  assert.equal(canAfford(start, { food: 50, wood: 50, amber: 10 }), true);
  assert.equal(canAfford(start, { food: 150, wood: 0, amber: 0 }), false);

  const after = spendResources(start, { food: 40, wood: 20, amber: 5 });
  assert.deepEqual(after, { food: 60, wood: 30, amber: 15 });

  const clamped = addResourcesClamped({ food: 210, wood: 10, amber: 0 }, { food: 50, wood: 5 }, 220);
  assert.equal(clamped.next.food, 220);
  assert.equal(clamped.next.wood, 15);
  assert.equal(clamped.gained, 15);
});

test('skill tree enforces prerequisites and skill point balance', () => {
  assert.equal(canUnlockSkill('w_speed', [], 1), true);
  assert.equal(canUnlockSkill('w_carry', [], 2), false);
  assert.equal(canUnlockSkill('w_carry', ['w_speed'], 1), true);
  assert.equal(canUnlockSkill('w_speed', ['w_speed'], 5), false);
  assert.equal(canUnlockSkill('w_amber', ['w_speed', 'w_carry', 'w_harvest'], 1), false);
  assert.equal(canUnlockSkill('w_amber', ['w_speed', 'w_carry', 'w_harvest'], 2), true);
});

test('modifiers reflect chamber levels, skills, and rain bonus', () => {
  const levels = createInitialChamberLevels();
  const clearMods = computeModifiers(levels, [], 'clear');
  const rainMods = computeModifiers(levels, ['w_speed', 'w_carry', 's_armor', 'c_acid'], 'rain');

  assert.equal(rainMods.passiveFoodPerSec, clearMods.passiveFoodPerSec * 2);
  assert.ok(rainMods.workerCarryBonus >= 4);
  assert.ok(rainMods.soldierHpMult > clearMods.soldierHpMult);
  assert.ok(rainMods.spitterDmgMult > clearMods.spitterDmgMult);
  assert.ok(rainMods.workerSpeedMult > clearMods.workerSpeedMult);

  const upgraded = { ...levels, royal: 3, storage: 2 };
  const upMods = computeModifiers(upgraded, ['c_hatch'], 'clear');
  assert.equal(upMods.maxPop, 22);
  assert.equal(upMods.maxStorage, 360);
  assert.ok(getHatchCost('worker', upMods.hatchCostMult).food < getHatchCost('worker', 1).food);
});

test('turret cost scales exponentially with level', () => {
  const t1 = getTurretCost(1);
  const t2 = getTurretCost(2);
  assert.ok(t2.wood > t1.wood);
  assert.ok(t2.amber > t1.amber);
});

test('day phase, weather cycling, and wave planning', () => {
  assert.equal(getDayPhase(0.05), 'dawn');
  assert.equal(getDayPhase(0.3), 'day');
  assert.equal(getDayPhase(0.65), 'dusk');
  assert.equal(getDayPhase(0.85), 'night');

  const nextW = pickNextWeather('clear', 2, 0.25);
  assert.notEqual(nextW, 'clear');

  const wave1 = planWaveEnemies(1, false);
  assert.equal(wave1.isBossWave, false);
  assert.ok(wave1.enemies.length >= 4);

  const wave3 = planWaveEnemies(3, true);
  assert.ok(wave3.enemies.includes('spider'));
  assert.ok(wave3.enemies.includes('wasp'));

  const wave5 = planWaveEnemies(5, true);
  assert.equal(wave5.isBossWave, true);
  assert.ok(wave5.enemies.includes('boss_stag'));
});

test('outcome evaluation and scoring', () => {
  assert.equal(evaluateOutcome({ queenHp: 0, bossDefeated: false, day: 2, endlessMode: false }), 'gameover');
  assert.equal(evaluateOutcome({ queenHp: 120, bossDefeated: true, day: 5, endlessMode: false }), 'victory');
  assert.equal(evaluateOutcome({ queenHp: 120, bossDefeated: true, day: 5, endlessMode: true }), 'playing');
  assert.equal(evaluateOutcome({ queenHp: 120, bossDefeated: false, day: 3, endlessMode: false }), 'playing');

  const s = computeScore(100, 5, { ...createInitialChamberLevels(), royal: 2 }, 2);
  assert.ok(s > 600);
});

test('ground height forms raised anthill center and gentle outer forest rim', () => {
  const center = groundHeightAt(0, 0);
  const mid = groundHeightAt(10, 0);
  const rim = groundHeightAt(30, 0);
  assert.ok(center > mid + 1.5);
  assert.ok(rim > mid);
});
