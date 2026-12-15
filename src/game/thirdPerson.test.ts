import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_ZONE_POSITIONS,
  findNearestZone,
  getActiveZones,
  getSpawnPosition,
  PLAYER_RADIUS,
  SITE_OBSTACLES,
  stepPlayerMovement,
} from './thirdPerson';

test('spawn positions start outside all static obstacles', () => {
  for (const autostart of [false, true]) {
    const spawn = getSpawnPosition(autostart);
    for (const box of SITE_OBSTACLES) {
      const inside =
        spawn.x > box.minX - PLAYER_RADIUS &&
        spawn.x < box.maxX + PLAYER_RADIUS &&
        spawn.z > box.minZ - PLAYER_RADIUS &&
        spawn.z < box.maxZ + PLAYER_RADIUS;
      assert.equal(inside, false, `spawn (${spawn.x}, ${spawn.z}) must not overlap obstacle`);
    }
  }
});

test('expanded 3D map spaces stations and choice zones generously apart', () => {
  const prep = getActiveZones('prep');
  const distLockerContract = Math.hypot(prep[0].x - prep[1].x, prep[0].z - prep[1].z);
  assert.ok(distLockerContract >= 6.0);

  const distAB = Math.hypot(
    ACTION_ZONE_POSITIONS.A.x - ACTION_ZONE_POSITIONS.B.x,
    ACTION_ZONE_POSITIONS.A.z - ACTION_ZONE_POSITIONS.B.z
  );
  const distAC = Math.hypot(
    ACTION_ZONE_POSITIONS.A.x - ACTION_ZONE_POSITIONS.C.x,
    ACTION_ZONE_POSITIONS.A.z - ACTION_ZONE_POSITIONS.C.z
  );
  assert.ok(distAB >= 6.0);
  assert.ok(distAC >= 6.0);
});

test('stepPlayerMovement moves forward along camera direction and slides along obstacles', () => {
  const start = getSpawnPosition(true);
  const step = stepPlayerMovement({
    x: start.x,
    z: start.z,
    yaw: start.yaw,
    forwardInput: 1,
    rightInput: 0,
    cameraYaw: 0,
    dt: 0.1,
  });
  assert.ok(step.z < start.z);
  assert.ok(step.movedDist > 0.4);

  // Push straight into building wall from south (maxZ = 0.7): should clamp outside maxZ + PLAYER_RADIUS
  const intoWall = stepPlayerMovement({
    x: 0.0,
    z: 1.0,
    yaw: Math.PI,
    forwardInput: 1,
    rightInput: 0.5,
    cameraYaw: 0,
    dt: 0.25,
  });
  assert.ok(intoWall.z >= 0.7 + PLAYER_RADIUS - 1e-4);
  assert.ok(intoWall.x > 0.0);
});

test('findNearestZone detects player inside active scenario zone', () => {
  const zones = getActiveZones('scenario', {
    A: 'Add Ramp',
    B: 'Put Up Signs',
    C: 'Skip & Rush',
  });
  assert.equal(zones.length, 3);

  const far = findNearestZone(0.0, 12.2, zones);
  assert.equal(far, null);

  const nearA = findNearestZone(0.1, 7.5, zones);
  assert.ok(nearA !== null);
  assert.equal(nearA.zone.choiceTag, 'A');
  assert.equal(nearA.zone.label, 'Add Ramp');
});
