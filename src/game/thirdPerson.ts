import { UI_COPY } from './i18n';
import type { ChoiceTag, Language, WorldStage } from './types';

export interface Vec2 {
  x: number;
  z: number;
}

export interface Aabb2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type ZoneId = 'locker' | 'contract' | 'generator' | 'choiceA' | 'choiceB' | 'choiceC';

export interface InteractiveZone {
  id: ZoneId;
  x: number;
  z: number;
  radius: number;
  label: string;
  choiceTag?: ChoiceTag;
  color: string;
}

export const YARD_BOUNDS = 22.0;
export const PLAYER_RADIUS = 0.42;
export const PLAYER_SPEED = 6.0;

// Spacious 44m x 44m yard with wide separation between landmarks and choice zones
export const SITE_OBSTACLES: Aabb2D[] = [
  // Site Trailer (west camp)
  { minX: -18.2, maxX: -12.8, minZ: -8.0, maxZ: -3.2 },
  // Locker Cabinet (south-west)
  { minX: -14.7, maxX: -13.3, minZ: 1.6, maxZ: 2.8 },
  // Plan Desk (south plaza)
  { minX: -8.2, maxX: -6.8, minZ: 4.4, maxZ: 5.8 },
  // Main Building Frame footprint (center)
  { minX: -2.4, maxX: 2.4, minZ: -3.7, maxZ: 0.7 },
  // Tower Crane base (north-east of building)
  { minX: 4.8, maxX: 6.4, minZ: -5.3, maxZ: -3.7 },
  // Start Table / Scenario Machine (east plaza)
  { minX: 11.4, maxX: 15.6, minZ: 3.1, maxZ: 5.9 },
];

export const ACTION_ZONE_POSITIONS: Record<ChoiceTag, Vec2> = {
  A: { x: 0.0, z: 8.8 },
  B: { x: -5.2, z: 5.5 },
  C: { x: 5.2, z: 5.5 },
};

export function getSpawnPosition(autostart: boolean): { x: number; z: number; yaw: number } {
  if (autostart) {
    return { x: 0.0, z: 12.2, yaw: Math.PI };
  }
  return { x: -10.8, z: 6.0, yaw: Math.PI / 2 };
}

export function resolveCircleAabb(pos: Vec2, radius: number, box: Aabb2D): Vec2 {
  const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
  const dx = pos.x - closestX;
  const dz = pos.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return pos;
  }

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return {
      x: pos.x + (dx / dist) * push,
      z: pos.z + (dz / dist) * push,
    };
  }

  const leftPen = pos.x - box.minX;
  const rightPen = box.maxX - pos.x;
  const topPen = pos.z - box.minZ;
  const botPen = box.maxZ - pos.z;
  const minPen = Math.min(leftPen, rightPen, topPen, botPen);
  if (minPen === leftPen) return { x: box.minX - radius, z: pos.z };
  if (minPen === rightPen) return { x: box.maxX + radius, z: pos.z };
  if (minPen === topPen) return { x: pos.x, z: box.minZ - radius };
  return { x: pos.x, z: box.maxZ + radius };
}

export function stepPlayerMovement(params: {
  x: number;
  z: number;
  yaw: number;
  forwardInput: number;
  rightInput: number;
  cameraYaw: number;
  dt: number;
  speed?: number;
}): { x: number; z: number; yaw: number; movedDist: number } {
  const { x, z, yaw, forwardInput, rightInput, cameraYaw, dt } = params;
  const speed = params.speed ?? PLAYER_SPEED;

  const mag = Math.hypot(forwardInput, rightInput);
  if (mag < 0.01 || dt <= 0) {
    return { x, z, yaw, movedDist: 0 };
  }

  const nf = forwardInput / mag;
  const nr = rightInput / mag;

  const sinY = Math.sin(cameraYaw);
  const cosY = Math.cos(cameraYaw);
  const moveX = -sinY * nf + cosY * nr;
  const moveZ = -cosY * nf - sinY * nr;

  let nextPos: Vec2 = {
    x: Math.max(-YARD_BOUNDS, Math.min(YARD_BOUNDS, x + moveX * speed * dt)),
    z: Math.max(-YARD_BOUNDS, Math.min(YARD_BOUNDS, z + moveZ * speed * dt)),
  };

  for (const box of SITE_OBSTACLES) {
    nextPos = resolveCircleAabb(nextPos, PLAYER_RADIUS, box);
  }

  nextPos.x = Math.max(-YARD_BOUNDS, Math.min(YARD_BOUNDS, nextPos.x));
  nextPos.z = Math.max(-YARD_BOUNDS, Math.min(YARD_BOUNDS, nextPos.z));

  const targetYaw = Math.atan2(moveX, moveZ);
  let diff = targetYaw - yaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turnAlpha = 1 - Math.exp(-12 * dt);
  const nextYaw = yaw + diff * turnAlpha;

  const movedDist = Math.hypot(nextPos.x - x, nextPos.z - z);
  return { x: nextPos.x, z: nextPos.z, yaw: nextYaw, movedDist };
}

export function getActiveZones(
  worldStage: WorldStage,
  choiceTitles?: { A: string; B: string; C: string },
  lang: Language = 'en'
): InteractiveZone[] {
  const zLabels = UI_COPY[lang].zones;
  if (worldStage === 'prep') {
    return [
      {
        id: 'locker',
        x: -14.0,
        z: 4.0,
        radius: 2.1,
        label: zLabels.locker,
        color: '#2563EB',
      },
      {
        id: 'contract',
        x: -7.5,
        z: 6.8,
        radius: 2.2,
        label: zLabels.contract,
        color: '#F59E0B',
      },
    ];
  }
  if (worldStage === 'generator') {
    return [
      {
        id: 'generator',
        x: 10.6,
        z: 4.5,
        radius: 2.3,
        label: zLabels.generator,
        color: '#2563EB',
      },
    ];
  }
  if (worldStage === 'scenario' && choiceTitles) {
    return [
      {
        id: 'choiceA',
        x: ACTION_ZONE_POSITIONS.A.x,
        z: ACTION_ZONE_POSITIONS.A.z,
        radius: 2.2,
        label: choiceTitles.A,
        choiceTag: 'A',
        color: '#2563EB',
      },
      {
        id: 'choiceB',
        x: ACTION_ZONE_POSITIONS.B.x,
        z: ACTION_ZONE_POSITIONS.B.z,
        radius: 2.2,
        label: choiceTitles.B,
        choiceTag: 'B',
        color: '#16A34A',
      },
      {
        id: 'choiceC',
        x: ACTION_ZONE_POSITIONS.C.x,
        z: ACTION_ZONE_POSITIONS.C.z,
        radius: 2.2,
        label: choiceTitles.C,
        choiceTag: 'C',
        color: '#EA580C',
      },
    ];
  }
  return [];
}

export function findNearestZone(
  px: number,
  pz: number,
  zones: InteractiveZone[]
): { zone: InteractiveZone; dist: number } | null {
  let best: { zone: InteractiveZone; dist: number } | null = null;
  for (const zone of zones) {
    const dist = Math.hypot(px - zone.x, pz - zone.z);
    if (dist <= zone.radius && (!best || dist < best.dist)) {
      best = { zone, dist };
    }
  }
  return best;
}
