import type {
  CellOffset,
  CityRoute,
  DeliverySummary,
  GiftInstance,
  GiftTemplate,
  GridCoord,
  PlacedGiftRecord,
  PlacementValidation,
  SleighSpec,
} from './types';

export const MIN_GIFTS_TO_LAUNCH = 3;

export const CITIES: CityRoute[] = [
  { name: 'Nueva York', region: 'Norteamérica', mult: 1.0, skyTint: 0x0b132b },
  { name: 'Tokio', region: 'Asia Oriental', mult: 1.15, skyTint: 0x0e1532 },
  { name: 'Ciudad de México', region: 'Norteamérica', mult: 1.3, skyTint: 0x101730 },
  { name: 'Londres', region: 'Europa', mult: 1.45, skyTint: 0x0b162e },
  { name: 'París', region: 'Europa', mult: 1.6, skyTint: 0x111834 },
  { name: 'Río de Janeiro', region: 'Sudamérica', mult: 1.8, skyTint: 0x0d1b36 },
  { name: 'Sídney', region: 'Oceanía', mult: 2.0, skyTint: 0x0a1931 },
  { name: 'Polo Norte', region: 'Ártico', mult: 2.25, skyTint: 0x08162c },
];

export const SLEIGH_LEVELS: SleighSpec[] = [
  { level: 1, label: 'Trineo Clásico', w: 4, l: 3, h: 2, maxWeight: 50, upgradeCost: 120 },
  { level: 2, label: 'Trineo Reforzado', w: 4, l: 3, h: 3, maxWeight: 80, upgradeCost: 260 },
  { level: 3, label: 'Trineo Imperial', w: 4, l: 4, h: 3, maxWeight: 120, upgradeCost: 480 },
  { level: 4, label: 'Trineo Estelar', w: 5, l: 4, h: 3, maxWeight: 165, upgradeCost: 780 },
  { level: 5, label: 'Trineo Aurora', w: 5, l: 4, h: 4, maxWeight: 220, upgradeCost: null },
];

export const GIFT_CATALOG: GiftTemplate[] = [
  {
    id: 'red_cube',
    name: 'Caja Roja',
    dims: '1×1×1',
    cells: [[0, 0, 0]],
    color: 0xd92638,
    ribbon: 0xfacc15,
    cssColor: '#d92638',
    cssRibbon: '#facc15',
    weight: 5,
    value: 30,
  },
  {
    id: 'green_long',
    name: 'Caja Larga',
    dims: '2×1×1',
    cells: [
      [0, 0, 0],
      [1, 0, 0],
    ],
    color: 0x15803d,
    ribbon: 0xef4444,
    cssColor: '#15803d',
    cssRibbon: '#ef4444',
    weight: 10,
    value: 60,
  },
  {
    id: 'gold_L',
    name: 'Pieza en L',
    dims: 'L Dorada',
    cells: [
      [0, 0, 0],
      [1, 0, 0],
      [0, 0, 1],
    ],
    color: 0xd99b1e,
    ribbon: 0xb91c1c,
    cssColor: '#d99b1e',
    cssRibbon: '#b91c1c',
    weight: 14,
    value: 95,
  },
  {
    id: 'blue_tower',
    name: 'Torre Azul',
    dims: '1×2×1',
    cells: [
      [0, 0, 0],
      [0, 1, 0],
    ],
    color: 0x2563eb,
    ribbon: 0xfde047,
    cssColor: '#2563eb',
    cssRibbon: '#fde047',
    weight: 11,
    value: 72,
  },
  {
    id: 'plum_L_tall',
    name: 'L Vertical',
    dims: 'L Alta',
    cells: [
      [0, 0, 0],
      [0, 1, 0],
      [1, 0, 0],
    ],
    color: 0x7e22ce,
    ribbon: 0xfef08a,
    cssColor: '#7e22ce',
    cssRibbon: '#fef08a',
    weight: 15,
    value: 105,
  },
  {
    id: 'teal_bar',
    name: 'Mega Barra',
    dims: '3×1×1',
    cells: [
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
    ],
    color: 0x0f766e,
    ribbon: 0xfca5a5,
    cssColor: '#0f766e',
    cssRibbon: '#fca5a5',
    weight: 16,
    value: 115,
  },
];

let instanceCounter = 1;

export function cellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function normalizeCells(cells: CellOffset[]): CellOffset[] {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  for (const [x, y, z] of cells) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
  }
  return cells.map(([x, y, z]) => [x - minX, y - minY, z - minZ]);
}

export function rotateCellsY90(cells: CellOffset[]): CellOffset[] {
  const rotated: CellOffset[] = cells.map(([x, y, z]) => [-z, y, x]);
  return normalizeCells(rotated);
}

export function rotateGiftInstance(gift: GiftInstance): GiftInstance {
  return {
    ...gift,
    cells: rotateCellsY90(gift.cells),
    rotationSteps: (gift.rotationSteps + 1) % 4,
  };
}

export function createGiftInstance(template: GiftTemplate): GiftInstance {
  return {
    ...template,
    cells: template.cells.map(([x, y, z]) => [x, y, z] as CellOffset),
    instanceId: `gift_${template.id}_${instanceCounter++}`,
    rotationSteps: 0,
  };
}

export function createStarterTray(): GiftInstance[] {
  return [
    createGiftInstance(GIFT_CATALOG[0]), // 1x1x1 Red
    createGiftInstance(GIFT_CATALOG[1]), // 2x1x1 Green
    createGiftInstance(GIFT_CATALOG[2]), // Gold L-piece
  ];
}

export function pickReplacementGift(rng: () => number = Math.random): GiftInstance {
  const idx = Math.floor(rng() * GIFT_CATALOG.length);
  const clamped = Math.max(0, Math.min(GIFT_CATALOG.length - 1, idx));
  return createGiftInstance(GIFT_CATALOG[clamped]);
}

export function getSleighSpec(levelIndex: number): SleighSpec {
  const idx = Math.max(0, Math.min(SLEIGH_LEVELS.length - 1, levelIndex));
  return SLEIGH_LEVELS[idx];
}

export function getTotalCells(spec: SleighSpec): number {
  return spec.w * spec.l * spec.h;
}

export function getCityForRoute(routeIndex: number): { name: string; mult: number; skyTint: number } {
  const safeIndex = Math.max(0, routeIndex);
  const base = CITIES[safeIndex % CITIES.length];
  const loop = Math.floor(safeIndex / CITIES.length);
  const suffix = loop > 0 ? ` ${'I'.repeat(loop + 1)}` : '';
  return {
    name: `${base.name}${suffix}`,
    mult: Number((base.mult + loop * 0.5).toFixed(2)),
    skyTint: base.skyTint,
  };
}

export function getCurrentWeight(placedGifts: Pick<PlacedGiftRecord, 'weight'>[]): number {
  return placedGifts.reduce((sum, gift) => sum + gift.weight, 0);
}

export function buildOccupancySet(placedGifts: Pick<PlacedGiftRecord, 'cells'>[]): Set<string> {
  const set = new Set<string>();
  for (const gift of placedGifts) {
    for (const [x, y, z] of gift.cells) {
      set.add(cellKey(x, y, z));
    }
  }
  return set;
}

export function validatePlacement(
  gift: Pick<GiftInstance, 'cells' | 'weight'>,
  anchor: GridCoord | null,
  spec: SleighSpec,
  occupancy: Set<string>,
  currentWeight: number
): PlacementValidation {
  if (!anchor) {
    return { valid: false, reason: 'out' };
  }

  if (currentWeight + gift.weight > spec.maxWeight) {
    return { valid: false, reason: 'weight' };
  }

  const selfKeys = new Set<string>(
    gift.cells.map(([dx, dy, dz]) => cellKey(anchor.gx + dx, anchor.gy + dy, anchor.gz + dz))
  );

  let hasSupport = false;
  for (const [dx, dy, dz] of gift.cells) {
    const x = anchor.gx + dx;
    const y = anchor.gy + dy;
    const z = anchor.gz + dz;

    if (x < 0 || x >= spec.w || y < 0 || y >= spec.h || z < 0 || z >= spec.l) {
      return { valid: false, reason: 'bounds' };
    }

    const key = cellKey(x, y, z);
    if (occupancy.has(key)) {
      return { valid: false, reason: 'collision' };
    }

    if (y === 0) {
      hasSupport = true;
    } else {
      const belowKey = cellKey(x, y - 1, z);
      if (!selfKeys.has(belowKey) && occupancy.has(belowKey)) {
        hasSupport = true;
      }
    }
  }

  if (!hasSupport) {
    return { valid: false, reason: 'floating' };
  }

  return { valid: true, reason: 'ok' };
}

export function getValidationMessage(reason: PlacementValidation['reason']): string {
  switch (reason) {
    case 'weight':
      return 'Excede el peso máximo del trineo';
    case 'collision':
      return 'Espacio ocupado por otro regalo';
    case 'bounds':
      return 'Fuera de los límites de la cuadrícula';
    case 'floating':
      return 'Debe apoyarse en el trineo u otra caja';
    default:
      return 'Posición no válida';
  }
}

export function calculateDeliveryRewards(
  placedGifts: PlacedGiftRecord[],
  spec: SleighSpec,
  routeIndex: number
): DeliverySummary {
  const totalCells = getTotalCells(spec);
  const usedCells = placedGifts.reduce((sum, g) => sum + g.cells.length, 0);
  const efficiency = totalCells > 0 ? usedCells / totalCells : 0;
  const efficiencyPct = Math.round(efficiency * 100);

  const city = getCityForRoute(routeIndex);
  const nextCity = getCityForRoute(routeIndex + 1);
  const baseValue = placedGifts.reduce((sum, g) => sum + g.value, 0);

  const coinsEarned = Math.round(baseValue * (1 + efficiency * 0.85) * city.mult);
  const spiritEarned = Math.round((placedGifts.length * 14 + efficiencyPct * 0.95) * city.mult);

  return {
    cityName: city.name,
    routeNumber: routeIndex + 1,
    giftsDelivered: placedGifts.length,
    usedCells,
    totalCells,
    efficiencyPct,
    coinsEarned,
    spiritEarned,
    nextCityName: nextCity.name,
  };
}

export function canUpgradeSleigh(coins: number, levelIndex: number): boolean {
  const current = getSleighSpec(levelIndex);
  const next = SLEIGH_LEVELS[levelIndex + 1];
  if (!next || current.upgradeCost === null) return false;
  return coins >= current.upgradeCost;
}

export function applySleighUpgrade(
  coins: number,
  levelIndex: number
): { coins: number; levelIndex: number; upgraded: boolean } {
  if (!canUpgradeSleigh(coins, levelIndex)) {
    return { coins, levelIndex, upgraded: false };
  }
  const current = getSleighSpec(levelIndex);
  return {
    coins: coins - (current.upgradeCost ?? 0),
    levelIndex: levelIndex + 1,
    upgraded: true,
  };
}
