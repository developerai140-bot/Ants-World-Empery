import {
  AntCaste,
  BASE_HATCH_COSTS,
  CHAMBER_CONFIGS,
  ChamberId,
  ColonyModifiers,
  DayPhase,
  EnemyType,
  HatchCost,
  Resources,
  SKILL_NODES,
  TURRET_BASE_COST,
  VICTORY_DAY,
  WeatherType,
} from './types';

export function createInitialChamberLevels(): Record<ChamberId, number> {
  return {
    royal: 1,
    storage: 1,
    nursery: 1,
    barracks: 1,
    fungal: 1,
  };
}

export function getChamberUpgradeCost(
  id: ChamberId,
  currentLevel: number,
): Resources | null {
  const cfg = CHAMBER_CONFIGS.find((c) => c.id === id);
  if (!cfg || currentLevel >= cfg.maxLevel) return null;
  const mult = Math.pow(cfg.costMultiplier, Math.max(0, currentLevel - 1));
  return {
    food: Math.round(cfg.baseCost.food * mult),
    wood: Math.round(cfg.baseCost.wood * mult),
    amber: Math.round(cfg.baseCost.amber * mult),
  };
}

export function canAfford(resources: Resources, cost: Resources): boolean {
  return (
    resources.food >= cost.food &&
    resources.wood >= cost.wood &&
    resources.amber >= cost.amber
  );
}

export function spendResources(resources: Resources, cost: Resources): Resources {
  return {
    food: Math.max(0, resources.food - cost.food),
    wood: Math.max(0, resources.wood - cost.wood),
    amber: Math.max(0, resources.amber - cost.amber),
  };
}

export function addResourcesClamped(
  current: Resources,
  delta: Partial<Resources>,
  storageCap: number,
): { next: Resources; gained: number } {
  const nextFood = Math.min(storageCap, current.food + Math.max(0, delta.food ?? 0));
  const nextWood = Math.min(storageCap, current.wood + Math.max(0, delta.wood ?? 0));
  const nextAmber = Math.min(storageCap, current.amber + Math.max(0, delta.amber ?? 0));
  const gained =
    nextFood - current.food + (nextWood - current.wood) + (nextAmber - current.amber);
  return {
    next: { food: nextFood, wood: nextWood, amber: nextAmber },
    gained,
  };
}

export function computeModifiers(
  chamberLevels: Record<ChamberId, number>,
  unlockedSkills: readonly string[],
  weather: WeatherType,
): ColonyModifiers {
  const has = (id: string) => unlockedSkills.includes(id);

  const royalLv = chamberLevels.royal;
  const storageLv = chamberLevels.storage;
  const nurseryLv = chamberLevels.nursery;
  const barracksLv = chamberLevels.barracks;
  const fungalLv = chamberLevels.fungal;

  let workerSpeedMult = 1 + (weather === 'heat' ? 0.14 : weather === 'rain' ? -0.1 : 0);
  if (has('w_speed')) workerSpeedMult += 0.25;

  const workerCarryBonus = (has('w_carry') ? 4 : 0) + (storageLv - 1);
  const workerHarvestMult = 1 + (has('w_harvest') ? 0.4 : 0) + (weather === 'heat' ? 0.15 : 0);
  const amberBonusChance = has('w_amber') ? 0.25 : 0;

  const soldierHpMult =
    1 + (barracksLv - 1) * 0.12 + (nurseryLv - 1) * 0.08 + (has('s_armor') ? 0.35 : 0);
  const soldierDmgMult = 1 + (barracksLv - 1) * 0.18 + (has('s_jaws') ? 0.4 : 0);
  const soldierReflectPct = has('s_thorns') ? 0.25 : 0;
  const beaconAuraMult = has('s_rally') ? 1.25 : 1.0;

  const spitterDmgMult = 1 + (barracksLv - 1) * 0.16 + (has('c_acid') ? 0.45 : 0);
  const spitterRangeMult = has('c_range') ? 1.35 : 1.0;

  const hatchCostMult = Math.max(
    0.45,
    1 - (nurseryLv - 1) * 0.08 - (has('c_hatch') ? 0.22 : 0),
  );

  const queenRegenPerSec = 0.6 + (royalLv - 1) * 0.55 + (has('c_bioshield') ? 1.6 : 0);
  const turretDmgMult = 1 + (barracksLv - 1) * 0.14 + (has('c_bioshield') ? 0.4 : 0);

  const maxPop = 12 + (royalLv - 1) * 5;
  const maxStorage = 220 + (storageLv - 1) * 140;
  const depositYieldBonus = storageLv - 1;
  const basePassiveFood = 0.8 + (fungalLv - 1) * 1.15 + (royalLv - 1) * 0.25;
  const passiveFoodPerSec =
    weather === 'rain' ? basePassiveFood * 2.0 : basePassiveFood;

  return {
    workerSpeedMult,
    workerCarryBonus,
    workerHarvestMult,
    amberBonusChance,
    soldierHpMult,
    soldierDmgMult,
    soldierReflectPct,
    beaconAuraMult,
    spitterDmgMult,
    spitterRangeMult,
    hatchCostMult,
    queenRegenPerSec,
    turretDmgMult,
    maxPop,
    maxStorage,
    depositYieldBonus,
    passiveFoodPerSec,
  };
}

export function getHatchCost(caste: AntCaste, hatchCostMult: number): HatchCost {
  const base = BASE_HATCH_COSTS[caste];
  return {
    food: Math.max(5, Math.round(base.food * hatchCostMult)),
    wood: Math.round(base.wood * hatchCostMult),
    amber: Math.round(base.amber * hatchCostMult),
  };
}

export function getTurretCost(level: number): Resources {
  const mult = Math.pow(1.6, Math.max(0, level - 1));
  return {
    food: 0,
    wood: Math.round(TURRET_BASE_COST.wood * mult),
    amber: Math.round(TURRET_BASE_COST.amber * mult),
  };
}

export function canUnlockSkill(
  skillId: string,
  unlockedSkills: readonly string[],
  skillPoints: number,
): boolean {
  if (unlockedSkills.includes(skillId)) return false;
  const node = SKILL_NODES.find((s) => s.id === skillId);
  if (!node) return false;
  if (skillPoints < node.costSp) return false;
  if (node.requires && !unlockedSkills.includes(node.requires)) return false;
  return true;
}

export function getDayPhase(timeOfDay: number): DayPhase {
  const t = ((timeOfDay % 1) + 1) % 1;
  if (t < 0.16) return 'dawn';
  if (t < 0.56) return 'day';
  if (t < 0.72) return 'dusk';
  return 'night';
}

export function getSunElevation(timeOfDay: number): number {
  const t = ((timeOfDay % 1) + 1) % 1;
  return Math.sin(t * Math.PI * 2 - 0.15);
}

export function pickNextWeather(
  current: WeatherType,
  day: number,
  seed: number,
): WeatherType {
  const pool: WeatherType[] = ['clear', 'rain', 'fog', 'heat'];
  const idx = Math.abs(Math.floor(seed * 997 + day * 31)) % pool.length;
  const candidate = pool[idx];
  if (candidate === current) {
    return pool[(idx + 1) % pool.length];
  }
  return candidate;
}

export interface WavePlan {
  wave: number;
  enemies: EnemyType[];
  isBossWave: boolean;
}

export function planWaveEnemies(wave: number, isNight: boolean): WavePlan {
  const enemies: EnemyType[] = [];
  const baseCount = 3 + Math.floor(wave * 1.4) + (isNight ? 1 : 0);

  for (let i = 0; i < baseCount; i++) {
    if (wave >= 3 && i % 4 === 3) {
      enemies.push('wasp');
    } else if (wave >= 2 && i % 3 === 1) {
      enemies.push('spider');
    } else {
      enemies.push('beetle');
    }
  }

  const isBossWave = wave >= VICTORY_DAY && wave % VICTORY_DAY === 0;
  if (isBossWave) {
    enemies.push('boss_stag');
  }

  return { wave, enemies, isBossWave };
}

export function evaluateOutcome(params: {
  queenHp: number;
  bossDefeated: boolean;
  day: number;
  endlessMode: boolean;
}): 'playing' | 'victory' | 'gameover' {
  if (params.queenHp <= 0) return 'gameover';
  if (!params.endlessMode && params.bossDefeated && params.day >= VICTORY_DAY) {
    return 'victory';
  }
  return 'playing';
}

export function computeScore(
  resourcesGathered: number,
  enemiesDefeated: number,
  chamberLevels: Record<ChamberId, number>,
  day: number,
): number {
  const totalLevels = Object.values(chamberLevels).reduce((sum, lv) => sum + lv, 0);
  return Math.round(
    resourcesGathered * 2 + enemiesDefeated * 65 + (totalLevels - 5) * 140 + (day - 1) * 180,
  );
}

export function groundHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  // Flat central plateau where the anthill sits, gently undulating forest floor outside
  const hillMask = Math.max(0, 1 - r / 5.5);
  const anthill = hillMask * hillMask * 2.25;
  const rolling =
    Math.sin(x * 0.14) * Math.cos(z * 0.12) * 0.28 +
    Math.sin((x + z) * 0.08) * 0.18;
  const plateauFlatten = Math.min(1, Math.max(0, (r - 6.0) / 8.0));
  const rimRise = Math.max(0, (r - 22) * 0.22);
  return anthill + rolling * plateauFlatten + rimRise;
}
