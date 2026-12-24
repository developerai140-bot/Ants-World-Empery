export type GameMode = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type CameraView = 'surface' | 'chambers';

export type ResourceType = 'food' | 'wood' | 'amber';

export type PheromoneFocus = 'all' | 'food' | 'wood' | 'amber';

export type AntCaste = 'worker' | 'soldier' | 'spitter';

export type EnemyType = 'beetle' | 'spider' | 'wasp' | 'boss_stag';

export type ChamberId = 'royal' | 'storage' | 'nursery' | 'barracks' | 'fungal';

export type WeatherType = 'clear' | 'rain' | 'fog' | 'heat';

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export type SkillBranch = 'worker' | 'soldier' | 'colony';

export interface Resources {
  food: number;
  wood: number;
  amber: number;
}

export interface ChamberConfig {
  id: ChamberId;
  name: string;
  shortDesc: string;
  maxLevel: number;
  baseCost: Resources;
  costMultiplier: number;
  color: string;
}

export interface SkillNodeConfig {
  id: string;
  branch: SkillBranch;
  tier: 0 | 1 | 2 | 3;
  name: string;
  effect: string;
  costSp: number;
  requires?: string;
}

export interface TurretInfo {
  id: number;
  slotIndex: number;
  level: number;
  x: number;
  z: number;
}

export interface ColonyModifiers {
  workerSpeedMult: number;
  workerCarryBonus: number;
  workerHarvestMult: number;
  amberBonusChance: number;
  soldierHpMult: number;
  soldierDmgMult: number;
  soldierReflectPct: number;
  beaconAuraMult: number;
  spitterDmgMult: number;
  spitterRangeMult: number;
  hatchCostMult: number;
  queenRegenPerSec: number;
  turretDmgMult: number;
  maxPop: number;
  maxStorage: number;
  depositYieldBonus: number;
  passiveFoodPerSec: number;
}

export interface HudSnapshot {
  mode: GameMode;
  view: CameraView;
  resources: Resources;
  storageCap: number;
  queenHp: number;
  queenMaxHp: number;
  antCounts: {
    worker: number;
    soldier: number;
    spitter: number;
    total: number;
  };
  popCap: number;
  day: number;
  timeOfDay: number; // 0..1 (0.0 dawn, 0.25 noon, 0.6 dusk, 0.8 night)
  dayPhase: DayPhase;
  weather: WeatherType;
  pheromoneFocus: PheromoneFocus;
  skillPoints: number;
  unlockedSkills: string[];
  chamberLevels: Record<ChamberId, number>;
  turretsBuilt: number;
  turretMaxSlots: number;
  turretMinLevel: number;
  enemyCount: number;
  waveActive: boolean;
  waveNumber: number;
  nextWaveIn: number;
  bossHpPct: number | null;
  enemiesDefeated: number;
  resourcesGathered: number;
  score: number;
  bestScore: number;
  clearTimeSec: number;
  endlessMode: boolean;
  muted: boolean;
  statusBanner: string | null;
  activeBeacon: { x: number; z: number } | null;
}

export interface HatchCost {
  food: number;
  wood: number;
  amber: number;
}

export const DAY_CYCLE_SECONDS = 90;
export const VICTORY_DAY = 5;
export const TURRET_MAX_SLOTS = 4;

export const CHAMBER_CONFIGS: readonly ChamberConfig[] = [
  {
    id: 'royal',
    name: 'Зал Королевы',
    shortDesc: 'Лимит муравьёв и реген матки',
    maxLevel: 5,
    baseCost: { food: 45, wood: 25, amber: 10 },
    costMultiplier: 1.65,
    color: '#e5a93b',
  },
  {
    id: 'storage',
    name: 'Кладовая',
    shortDesc: 'Вместимость склада и бонус сбора',
    maxLevel: 5,
    baseCost: { food: 35, wood: 30, amber: 5 },
    costMultiplier: 1.55,
    color: '#c98842',
  },
  {
    id: 'nursery',
    name: 'Ясли',
    shortDesc: 'Дешевле вывод и крепче личинки',
    maxLevel: 5,
    baseCost: { food: 40, wood: 20, amber: 8 },
    costMultiplier: 1.6,
    color: '#e8c488',
  },
  {
    id: 'barracks',
    name: 'Казармы',
    shortDesc: 'Урон солдат и кислотников',
    maxLevel: 5,
    baseCost: { food: 40, wood: 35, amber: 12 },
    costMultiplier: 1.65,
    color: '#c95c3c',
  },
  {
    id: 'fungal',
    name: 'Грибница',
    shortDesc: 'Пассивная еда (x2 в дождь)',
    maxLevel: 5,
    baseCost: { food: 30, wood: 35, amber: 8 },
    costMultiplier: 1.58,
    color: '#6ec47e',
  },
];

export const SKILL_NODES: readonly SkillNodeConfig[] = [
  // Branch 1: Workers
  {
    id: 'w_speed',
    branch: 'worker',
    tier: 0,
    name: 'Быстрые лапки',
    effect: '+25% скорость рабочих',
    costSp: 1,
  },
  {
    id: 'w_carry',
    branch: 'worker',
    tier: 1,
    name: 'Крепкие жвалы',
    effect: '+4 груз за один рейс',
    costSp: 1,
    requires: 'w_speed',
  },
  {
    id: 'w_harvest',
    branch: 'worker',
    tier: 2,
    name: 'Трудолюбие',
    effect: '+40% скорость добычи',
    costSp: 1,
    requires: 'w_carry',
  },
  {
    id: 'w_amber',
    branch: 'worker',
    tier: 3,
    name: 'Искатели янтаря',
    effect: '+25% шанс бонуса янтаря',
    costSp: 2,
    requires: 'w_harvest',
  },

  // Branch 2: Soldiers
  {
    id: 's_armor',
    branch: 'soldier',
    tier: 0,
    name: 'Хитиновая броня',
    effect: '+35% здоровье солдат',
    costSp: 1,
  },
  {
    id: 's_jaws',
    branch: 'soldier',
    tier: 1,
    name: 'Стальные мандибулы',
    effect: '+40% урон в ближнем бою',
    costSp: 1,
    requires: 's_armor',
  },
  {
    id: 's_rally',
    branch: 'soldier',
    tier: 2,
    name: 'Боевой клич',
    effect: '+25% урон у маяка феромонов',
    costSp: 1,
    requires: 's_jaws',
  },
  {
    id: 's_thorns',
    branch: 'soldier',
    tier: 3,
    name: 'Шипастый панцирь',
    effect: 'Отражает 25% урона врагам',
    costSp: 2,
    requires: 's_rally',
  },

  // Branch 3: Acid Spitters & Colony
  {
    id: 'c_acid',
    branch: 'colony',
    tier: 0,
    name: 'Едкая кислота',
    effect: '+45% урон кислотников',
    costSp: 1,
  },
  {
    id: 'c_range',
    branch: 'colony',
    tier: 1,
    name: 'Дальнобойный залп',
    effect: '+35% дальность плевка и турелей',
    costSp: 1,
    requires: 'c_acid',
  },
  {
    id: 'c_hatch',
    branch: 'colony',
    tier: 2,
    name: 'Плодовитость',
    effect: '-22% стоимость вывода муравьёв',
    costSp: 1,
    requires: 'c_range',
  },
  {
    id: 'c_bioshield',
    branch: 'colony',
    tier: 3,
    name: 'Био-щит матки',
    effect: '+реген матки и +40% урон турелей',
    costSp: 2,
    requires: 'c_hatch',
  },
];

export const WEATHER_LABELS: Record<WeatherType, string> = {
  clear: 'Ясно',
  rain: 'Дождь',
  fog: 'Туман',
  heat: 'Жара',
};

export const PHASE_LABELS: Record<DayPhase, string> = {
  dawn: 'Рассвет',
  day: 'День',
  dusk: 'Закат',
  night: 'Ночь',
};

export const FOCUS_LABELS: Record<PheromoneFocus, string> = {
  all: 'Все',
  food: 'Еда',
  wood: 'Дерево',
  amber: 'Янтарь',
};

export const CASTE_LABELS: Record<AntCaste, string> = {
  worker: 'Рабочий',
  soldier: 'Солдат',
  spitter: 'Кислотник',
};

export const BASE_HATCH_COSTS: Record<AntCaste, HatchCost> = {
  worker: { food: 18, wood: 4, amber: 0 },
  soldier: { food: 26, wood: 10, amber: 4 },
  spitter: { food: 30, wood: 12, amber: 10 },
};

export const TURRET_BASE_COST: Resources = {
  food: 0,
  wood: 35,
  amber: 18,
};
