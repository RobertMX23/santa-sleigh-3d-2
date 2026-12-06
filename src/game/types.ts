export type CellOffset = [number, number, number];

export interface GridCoord {
  gx: number;
  gy: number;
  gz: number;
}

export interface CityRoute {
  name: string;
  region: string;
  mult: number;
  skyTint: number;
}

export interface SleighSpec {
  level: number;
  label: string;
  w: number;
  l: number;
  h: number;
  maxWeight: number;
  upgradeCost: number | null;
}

export interface GiftTemplate {
  id: string;
  name: string;
  dims: string;
  cells: CellOffset[];
  color: number;
  ribbon: number;
  cssColor: string;
  cssRibbon: string;
  weight: number;
  value: number;
}

export interface GiftInstance extends GiftTemplate {
  instanceId: string;
  rotationSteps: number; // 0, 1, 2, 3
}

export interface PlacedGiftRecord {
  instanceId: string;
  templateId: string;
  name: string;
  weight: number;
  value: number;
  color: number;
  ribbon: number;
  anchor: GridCoord;
  cells: CellOffset[]; // absolute grid coords
}

export type ValidationReason = 'ok' | 'out' | 'weight' | 'bounds' | 'collision' | 'floating';

export interface PlacementValidation {
  valid: boolean;
  reason: ValidationReason;
}

export type GameScreenState = 'title' | 'playing' | 'paused' | 'delivery';

export type FlightPhase = 'idle' | 'takeoff' | 'modal' | 'landing';

export interface DeliverySummary {
  cityName: string;
  routeNumber: number;
  giftsDelivered: number;
  usedCells: number;
  totalCells: number;
  efficiencyPct: number;
  coinsEarned: number;
  spiritEarned: number;
  nextCityName: string;
}
