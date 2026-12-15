import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CREW_IDENTITIES, ROLE_COLORS } from '../game/engine';
import { UI_COPY } from '../game/i18n';
import {
  findNearestZone,
  getActiveZones,
  getSpawnPosition,
  stepPlayerMovement,
  type InteractiveZone,
} from '../game/thirdPerson';
import type { CrewRoleId, GameState, Language, RoomPlayer } from '../game/types';
import { createBlueprintGroundTexture, getToonGradientMap } from './celMaterials';
import {
  createConstructionSiteModel,
  createContractDeskModel,
  createEnvironmentTrees,
  createLegoFloorStuds,
  createLockerModel,
  createScenarioMachineModel,
  createScenarioPropsModel,
  createTrailerModel,
  createWorkerModel,
  createZoneBeaconModel,
  setWorkerRigGear,
  setWorkerRigGender,
  type WorkerRig,
  type ZoneBeacon,
} from './models';

interface ConstructionSceneProps {
  gameState: GameState;
  lang: Language;
  autostart: boolean;
  roomPlayers: RoomPlayer[];
  localUid: string | null;
  onNearbyZoneChange: (zone: InteractiveZone | null) => void;
  onInteract?: () => void;
  onPlayerMove?: (pos: { x: number; z: number }) => void;
  onPlayerTransform?: (pos: { x: number; z: number; yaw: number }) => void;
}

const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();
const _projVec = new THREE.Vector3();

const ALL_ROLE_IDS: CrewRoleId[] = ['maya', 'devon', 'tariq', 'elena'];

function shortestAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function applyLegoBrickSnap(part: THREE.Object3D, progress: number) {
  if (progress <= 0.01) {
    part.visible = false;
    return;
  }
  part.visible = true;
  const restY = typeof part.userData.restY === 'number' ? part.userData.restY : part.position.y;
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  const inv = 1 - p;
  const dropEase = 1 - inv * inv * inv;
  const snapBounce = p > 0.78 ? Math.sin(((p - 0.78) / 0.22) * Math.PI) * 0.1 : 0;
  part.position.y = restY + (1 - dropEase) * 2.6;
  const xzScale = 0.38 + 0.62 * dropEase + snapBounce * 0.4;
  const yScale = Math.max(0.25, 0.38 + 0.62 * dropEase - snapBounce * 0.8);
  part.scale.set(xzScale, yScale, xzScale);
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function ConstructionScene({
  gameState,
  lang,
  autostart,
  roomPlayers,
  localUid,
  onNearbyZoneChange,
  onInteract,
  onPlayerMove,
  onPlayerTransform,
}: ConstructionSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelContainerRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<HTMLDivElement[]>([]);
  const crewTagElsRef = useRef<HTMLDivElement[]>([]);
  const speechBubbleElsRef = useRef<Record<CrewRoleId, HTMLDivElement | null>>({
    maya: null,
    devon: null,
    tariq: null,
    elena: null,
  });
  const speechCardElsRef = useRef<Record<CrewRoleId, HTMLDivElement | null>>({
    maya: null,
    devon: null,
    tariq: null,
    elena: null,
  });
  const speechDotElsRef = useRef<Record<CrewRoleId, HTMLSpanElement | null>>({
    maya: null,
    devon: null,
    tariq: null,
    elena: null,
  });
  const speechRoleElsRef = useRef<Record<CrewRoleId, HTMLSpanElement | null>>({
    maya: null,
    devon: null,
    tariq: null,
    elena: null,
  });
  const speechTextElsRef = useRef<Record<CrewRoleId, HTMLDivElement | null>>({
    maya: null,
    devon: null,
    tariq: null,
    elena: null,
  });

  const stateRef = useRef<GameState>(gameState);
  stateRef.current = gameState;

  const langRef = useRef<Language>(lang);
  langRef.current = lang;

  const roomPlayersRef = useRef<RoomPlayer[]>(roomPlayers);
  roomPlayersRef.current = roomPlayers;

  const localUidRef = useRef<string | null>(localUid);
  localUidRef.current = localUid;

  const nearbyCbRef = useRef(onNearbyZoneChange);
  nearbyCbRef.current = onNearbyZoneChange;
  const interactCbRef = useRef(onInteract);
  interactCbRef.current = onInteract;
  const moveCbRef = useRef(onPlayerMove);
  moveCbRef.current = onPlayerMove;
  const transformCbRef = useRef(onPlayerTransform);
  transformCbRef.current = onPlayerTransform;

  // Automatically release mouse pointer lock when leaving active gameplay or opening modals
  useEffect(() => {
    const canLock =
      gameState.phase === 'playing' &&
      gameState.worldStage !== 'contract_open' &&
      gameState.worldStage !== 'locker_open';
    if (!canLock && document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore pointer lock exit errors
      }
    }
  }, [gameState.phase, gameState.worldStage]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe3eef8);
    scene.fog = new THREE.Fog(0xe3eef8, 42, 98);

    const spawn = getSpawnPosition(autostart);
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 150);
    let camYaw = autostart ? 0 : -0.75;
    let camPitch = 0.48;

    _currentLookAt.set(spawn.x, 1.4, spawn.z);
    camera.position.set(
      spawn.x + Math.sin(camYaw) * 6.5,
      4.1,
      spawn.z + Math.cos(camYaw) * 6.5
    );
    camera.lookAt(_currentLookAt);

    // Crisp 3-point lighting rig for bold cel-shaded LEGO plastic
    const hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0xc7d9b7, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.35);
    keyLight.position.set(16, 24, 14);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 65;
    const d = 24;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.48);
    rimLight.position.set(-14, 10, -16);
    scene.add(rimLight);

    // LEGO Green Baseplate Ground + 3D Instanced Studs (Cel-shaded)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const groundTex = createBlueprintGroundTexture(maxAniso);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshToonMaterial({
        color: 0xffffff,
        map: groundTex,
        gradientMap: getToonGradientMap(),
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const floorStuds = createLegoFloorStuds();
    scene.add(floorStuds);

    const trees = createEnvironmentTrees(24);
    scene.add(trees);

    // LEGO Site Trailer (west camp)
    const trailer = createTrailerModel();
    trailer.position.set(-15.5, 0, -5.6);
    trailer.rotation.y = Math.PI / 5;
    scene.add(trailer);

    // Interactive Prep Stations: LEGO Locker & LEGO Plan Desk
    const locker = createLockerModel();
    locker.position.set(-14.0, 0, 2.2);
    scene.add(locker);

    const contractDesk = createContractDeskModel();
    contractDesk.position.set(-7.5, 0, 5.1);
    scene.add(contractDesk);

    // Interactive Start Table / LEGO Scenario Machine (east plaza)
    const machine = createScenarioMachineModel(maxAniso);
    machine.group.position.set(13.5, 0, 4.5);
    machine.group.rotation.y = -Math.PI / 2;
    scene.add(machine.group);

    // Main LEGO Construction Site Diorama (center)
    const site = createConstructionSiteModel(maxAniso);
    scene.add(site.group);

    // Scenario-Specific 3D LEGO Dioramas & Choice Props
    const scenarioProps = createScenarioPropsModel(maxAniso);
    scene.add(scenarioProps.group);

    // Player Character (Third-person controllable LEGO Minifigure)
    const playerRig = createWorkerModel(stateRef.current.identity, true);
    const spawnOnPad = Math.abs(spawn.x) < 9.5 && spawn.z > -8.0 && spawn.z < 7.0;
    playerRig.group.position.set(spawn.x, spawnOnPad ? 0.16 : 0.0, spawn.z);
    playerRig.group.rotation.y = spawn.yaw;
    scene.add(playerRig.group);

    // 3 LEGO Teammates (well-spaced across the pad so speech bubbles stay separated)
    const teammateSpots: [number, number, number][] = [
      [5.2, 2.1, -0.5],
      [-4.8, 2.3, 0.55],
      [5.8, -1.8, -0.85],
    ];
    const teammates: WorkerRig[] = CREW_IDENTITIES.slice(1).map((ident, idx) => {
      const w = createWorkerModel(ident, false);
      const [wx, wz, rot] = teammateSpots[idx];
      w.basePos.set(wx, 0.16, wz);
      w.baseRotY = rot;
      w.group.position.copy(w.basePos);
      w.group.rotation.y = rot;
      scene.add(w.group);
      return w;
    });
    const teammateWalkPhase = [0, 0, 0];

    // Pool of 3 LEGO Brick Zone Beacons
    const beacons: ZoneBeacon[] = [0, 1, 2].map(() => {
      const b = createZoneBeaconModel();
      b.group.visible = false;
      scene.add(b.group);
      return b;
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Player & Camera Lock state
    let px = spawn.x;
    let pz = spawn.z;
    let pyaw = spawn.yaw;
    let walkPhase = 0;
    let actionSwingTimer = 0;
    let buildingFocusTimer = 0;
    let lastDeltaFlashSeen = stateRef.current.siteVisuals.lastDeltaFlash;
    let prevLastReaction = stateRef.current.lastReaction;
    let prevPhase = stateRef.current.phase;
    let prevWorldStage = stateRef.current.worldStage;
    let lastNearbyId: string | null = null;

    // Per-brick LEGO drop & snap animation progress (0 = hidden above, 1 = snapped in place)
    const initialCompNorm = THREE.MathUtils.clamp(stateRef.current.meters.completion / 100, 0.2, 1);
    const floorBrickAnim: number[][] = site.floorBricks.map((bricks, fIdx) =>
      bricks.map((_, bIdx) => (fIdx === 0 && bIdx < 7 && initialCompNorm >= 0.2 ? 1 : 0))
    );
    const rampPartAnim: number[] = site.rampParts.map(() =>
      stateRef.current.siteVisuals.rampInstalled ? 1 : 0
    );
    const boardPartAnim: number[] = site.boardParts.map(() =>
      stateRef.current.siteVisuals.briefingBoardInstalled ? 1 : 0
    );
    const railPartAnim: number[] = site.railParts.map(() =>
      stateRef.current.siteVisuals.safetyRailsInstalled ? 1 : 0
    );
    let barrierScale = 0.01;

    // Reusable buffers for smart speech-bubble collision culling (zero per-frame GC)
    interface BubbleCandidate {
      roleId: CrewRoleId;
      rIdx: number;
      sx: number;
      sy: number;
      distToCam: number;
      distToPlayer: number;
      priority: number;
      line: string;
    }
    const bubbleCandidates: BubbleCandidate[] = [];
    const placedBubbleBoxes: { x1: number; y1: number; x2: number; y2: number }[] = [];
    const previouslyVisibleBubbles = new Set<CrewRoleId>();

    // Throttled multiplayer transform sync state
    let lastTransformSentAt = 0;
    let lastTransformX = spawn.x;
    let lastTransformZ = spawn.z;
    let lastTransformYaw = spawn.yaw;

    // Input & Pointer Lock state
    const keysDown = new Set<string>();
    let dragging = false;
    let lastMouseX = 0;
    let lastMouseY = 0;

    const canRequestPointerLock = () => {
      const cur = stateRef.current;
      return (
        cur.phase === 'playing' &&
        cur.worldStage !== 'contract_open' &&
        cur.worldStage !== 'locker_open'
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.target !== renderer.domElement) return;
      if (document.pointerLockElement === renderer.domElement) {
        // When already pointer-locked, left click triggers interaction if near a zone
        if (e.button === 0 && lastNearbyId) {
          interactCbRef.current?.();
        }
        return;
      }

      if (canRequestPointerLock() && typeof renderer.domElement.requestPointerLock === 'function') {
        try {
          const maybePromise = renderer.domElement.requestPointerLock() as unknown;
          if (
            maybePromise &&
            typeof (maybePromise as Promise<void>).catch === 'function'
          ) {
            (maybePromise as Promise<void>).catch(() => {});
          }
        } catch {
          // Fallback to drag-look if pointer lock is blocked
        }
      }

      dragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (document.pointerLockElement === renderer.domElement) {
        camYaw -= e.movementX * 0.0036;
        camPitch = THREE.MathUtils.clamp(camPitch + e.movementY * 0.0028, 0.16, 0.78);
        return;
      }
      if (!dragging) return;
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      camYaw -= dx * 0.006;
      camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.004, 0.16, 0.78);
    };

    const onPointerUp = () => {
      dragging = false;
    };

    let lastBubbleSignature = '';

    const onPointerLockChange = () => {
      if (document.pointerLockElement === renderer.domElement) {
        dragging = false;
      }
    };

    const onPointerLockError = () => {
      dragging = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysDown.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.key.toLowerCase());
    };
    const onWindowBlur = () => {
      dragging = false;
      keysDown.clear();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const onContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let lastTimeMs = performance.now();
    const startTimeMs = lastTimeMs;
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
      lastTimeMs = nowMs;
      const elapsed = (nowMs - startTimeMs) / 1000;
      const current = stateRef.current;

      // Reset spawn if restarting back to prep or title
      if (
        (prevPhase === 'gameover' || prevPhase === 'paused') &&
        current.phase === 'playing' &&
        current.worldStage === 'prep' &&
        prevWorldStage !== 'prep'
      ) {
        const s = getSpawnPosition(false);
        px = s.x;
        pz = s.z;
        pyaw = s.yaw;
        camYaw = -0.75;
        buildingFocusTimer = 0;
      }
      if (current.phase === 'title' && prevPhase !== 'title') {
        const s = getSpawnPosition(false);
        px = s.x;
        pz = s.z;
        pyaw = s.yaw;
        camYaw = -0.75;
        buildingFocusTimer = 0;
      }
      prevPhase = current.phase;
      prevWorldStage = current.worldStage;

      // Lock camera onto the LEGO building for a bit after each option!
      if (current.siteVisuals.lastDeltaFlash !== lastDeltaFlashSeen) {
        lastDeltaFlashSeen = current.siteVisuals.lastDeltaFlash;
        actionSwingTimer = 0.55;
        buildingFocusTimer = 2.6;
      }
      if (prevLastReaction !== null && current.lastReaction === null) {
        // Player clicked Continue or reaction auto-advanced -> release camera smoothly back to player
        buildingFocusTimer = 0;
      }
      prevLastReaction = current.lastReaction;

      if (actionSwingTimer > 0) {
        actionSwingTimer = Math.max(0, actionSwingTimer - dt);
      }
      if (buildingFocusTimer > 0) {
        buildingFocusTimer = Math.max(0, buildingFocusTimer - dt);
      }

      const isLockedToBuilding =
        current.phase === 'playing' &&
        (buildingFocusTimer > 0 || current.lastReaction !== null);

      // Third-person player movement during active play (paused briefly while admiring building reaction or inside modals)
      let movedDist = 0;
      const canMove =
        current.phase === 'playing' &&
        current.worldStage !== 'contract_open' &&
        current.worldStage !== 'locker_open' &&
        !isLockedToBuilding;
      if (canMove) {
        const fIn =
          (keysDown.has('w') || keysDown.has('arrowup') ? 1 : 0) -
          (keysDown.has('s') || keysDown.has('arrowdown') ? 1 : 0);
        const rIn =
          (keysDown.has('d') || keysDown.has('arrowright') ? 1 : 0) -
          (keysDown.has('a') || keysDown.has('arrowleft') ? 1 : 0);

        if (keysDown.has('q')) camYaw += dt * 1.6;
        if (keysDown.has('z')) camYaw -= dt * 1.6;

        const step = stepPlayerMovement({
          x: px,
          z: pz,
          yaw: pyaw,
          forwardInput: fIn,
          rightInput: rIn,
          cameraYaw: camYaw,
          dt,
        });
        px = step.x;
        pz = step.z;
        pyaw = step.yaw;
        movedDist = step.movedDist;
        if (movedDist > 0.001) {
          moveCbRef.current?.({ x: px, z: pz });
        }
      }

      // Throttled Firestore transform sync (>=220ms and >=0.2m or notable turn)
      if (current.phase === 'playing' && transformCbRef.current) {
        const movedSinceSync = Math.hypot(px - lastTransformX, pz - lastTransformZ);
        const turnedSinceSync = Math.abs(shortestAngleDiff(pyaw, lastTransformYaw));
        if (nowMs - lastTransformSentAt >= 220 && (movedSinceSync >= 0.2 || turnedSinceSync >= 0.35)) {
          lastTransformSentAt = nowMs;
          lastTransformX = px;
          lastTransformZ = pz;
          lastTransformYaw = pyaw;
          transformCbRef.current({ x: px, z: pz, yaw: pyaw });
        }
      }

      // Sync player rig position & LEGO minifigure gait cycle
      const onPad = Math.abs(px) < 9.5 && pz > -8.0 && pz < 7.0;
      const baseGroundY = onPad ? 0.16 : 0.0;
      playerRig.group.position.set(px, baseGroundY, pz);
      playerRig.group.rotation.y = pyaw;

      if (movedDist > 0.002) {
        walkPhase += movedDist * 3.8;
        const swing = Math.sin(walkPhase) * 0.55;
        playerRig.leftLeg.rotation.x = swing;
        playerRig.rightLeg.rotation.x = -swing;
        playerRig.leftArm.rotation.x = -swing * 0.75;
        playerRig.rightArm.rotation.x = swing * 0.75;
        playerRig.leftArm.rotation.z = -0.17;
        playerRig.rightArm.rotation.z = 0.17;
        playerRig.group.position.y = baseGroundY + Math.abs(Math.sin(walkPhase)) * 0.08;
      } else {
        playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(playerRig.leftLeg.rotation.x, 0, 12, dt);
        playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(playerRig.rightLeg.rotation.x, 0, 12, dt);
        if (actionSwingTimer > 0) {
          const act = Math.sin((0.55 - actionSwingTimer) * 20) * 0.9;
          playerRig.rightArm.rotation.x = -1.1 + act * 0.45;
          playerRig.leftArm.rotation.x = -0.5;
        } else {
          playerRig.leftArm.rotation.x = THREE.MathUtils.damp(playerRig.leftArm.rotation.x, 0, 10, dt);
          playerRig.rightArm.rotation.x = THREE.MathUtils.damp(playerRig.rightArm.rotation.x, 0, 10, dt);
        }
        playerRig.leftArm.rotation.z = -0.17;
        playerRig.rightArm.rotation.z = 0.17;
      }

      // Sync player & teammate colors/gear so all 4 LEGO minifigures match their roles
      playerRig.helmetMat.color.set(current.identity.helmetColor);
      playerRig.vestMat.color.set(current.identity.vestColor);
      playerRig.skinMat.color.set(current.identity.skinColor);
      setWorkerRigGear(playerRig, current.identity.gear);
      setWorkerRigGender(playerRig, current.identity.gender);
      const others = CREW_IDENTITIES.filter((c) => c.id !== current.identity.id);
      for (let t = 0; t < others.length; t++) {
        const rig = teammates[t];
        if (rig) {
          rig.helmetMat.color.set(others[t].helmetColor);
          rig.vestMat.color.set(others[t].vestColor);
          rig.skinMat.color.set(others[t].skinColor);
          setWorkerRigGear(rig, others[t].gear);
          setWorkerRigGender(rig, others[t].gender);
        }
      }

      // Sequential LEGO brick-by-brick drop & snap animations for building floors
      const compNorm = THREE.MathUtils.clamp(current.meters.completion / 100, 0.2, 1);
      site.floors.forEach((floor, fIdx) => {
        const bricks = site.floorBricks[fIdx];
        const anims = floorBrickAnim[fIdx];
        const total = bricks.length;

        let unlockedCount = 0;
        if (fIdx === 0) {
          const extraRatio = THREE.MathUtils.clamp((compNorm - 0.2) / 0.24, 0, 1);
          unlockedCount = 7 + Math.round(extraRatio * (total - 7));
        } else if (fIdx === 1) {
          const ratio = THREE.MathUtils.clamp((compNorm - 0.42) / 0.28, 0, 1);
          unlockedCount = Math.round(ratio * total);
        } else {
          const ratio = THREE.MathUtils.clamp((compNorm - 0.72) / 0.26, 0, 1);
          unlockedCount = Math.round(ratio * total);
        }

        let anyVisible = false;
        for (let b = 0; b < total; b++) {
          const shouldShow = b < unlockedCount;
          if (shouldShow) {
            const prevReady = b === 0 || anims[b - 1] >= 0.24;
            if (prevReady) {
              anims[b] = Math.min(1, anims[b] + dt * 4.2);
            }
          } else {
            anims[b] = Math.max(0, anims[b] - dt * 5.0);
          }
          applyLegoBrickSnap(bricks[b], anims[b]);
          if (anims[b] > 0.01) anyVisible = true;
        }
        floor.visible = anyVisible;
      });

      // Toggle LEGO site upgrades with sequential brick-by-brick drop & snap animations
      const visuals = current.siteVisuals;

      let anyRampVisible = false;
      for (let i = 0; i < site.rampParts.length; i++) {
        if (visuals.rampInstalled) {
          const prevReady = i === 0 || rampPartAnim[i - 1] >= 0.26;
          if (prevReady) rampPartAnim[i] = Math.min(1, rampPartAnim[i] + dt * 4.0);
        } else {
          rampPartAnim[i] = Math.max(0, rampPartAnim[i] - dt * 5.0);
        }
        applyLegoBrickSnap(site.rampParts[i], rampPartAnim[i]);
        if (rampPartAnim[i] > 0.01) anyRampVisible = true;
      }
      site.rampGroup.visible = anyRampVisible;

      let anyBoardVisible = false;
      for (let i = 0; i < site.boardParts.length; i++) {
        if (visuals.briefingBoardInstalled) {
          const prevReady = i === 0 || boardPartAnim[i - 1] >= 0.26;
          if (prevReady) boardPartAnim[i] = Math.min(1, boardPartAnim[i] + dt * 4.0);
        } else {
          boardPartAnim[i] = Math.max(0, boardPartAnim[i] - dt * 5.0);
        }
        applyLegoBrickSnap(site.boardParts[i], boardPartAnim[i]);
        if (boardPartAnim[i] > 0.01) anyBoardVisible = true;
      }
      site.briefingBoardGroup.visible = anyBoardVisible;

      let anyRailVisible = false;
      for (let i = 0; i < site.railParts.length; i++) {
        if (visuals.safetyRailsInstalled) {
          const prevReady = i === 0 || railPartAnim[i - 1] >= 0.26;
          if (prevReady) railPartAnim[i] = Math.min(1, railPartAnim[i] + dt * 4.0);
        } else {
          railPartAnim[i] = Math.max(0, railPartAnim[i] - dt * 5.0);
        }
        applyLegoBrickSnap(site.railParts[i], railPartAnim[i]);
        if (railPartAnim[i] > 0.01) anyRailVisible = true;
      }
      site.safetyRailsGroup.visible = anyRailVisible;

      const showBarriers = visuals.crewMood === 'walkout' || current.ending?.id === 'turnover';
      site.walkoutBarriersGroup.visible = showBarriers;
      barrierScale = THREE.MathUtils.damp(barrierScale, showBarriers ? 1 : 0.01, 8, dt);
      site.walkoutBarriersGroup.scale.setScalar(barrierScale);

      site.celebrationGroup.visible = current.ending?.id === 'champion';

      if (buildingFocusTimer > 0) {
        site.craneJib.rotation.y = THREE.MathUtils.damp(
          site.craneJib.rotation.y,
          -0.65 + Math.sin(elapsed * 2.2) * 0.22,
          4,
          dt
        );
      } else {
        site.craneJib.rotation.y = THREE.MathUtils.damp(
          site.craneJib.rotation.y,
          Math.sin(elapsed * 0.35) * 0.45 - 0.3,
          3,
          dt
        );
      }
      machine.holoBuilding.rotation.y = elapsed * (current.worldStage === 'generator' ? 2.2 : 0.65);

      // 3D LEGO Scenario Dioramas & Rain / Wobble Animations
      const showScenarioProps =
        current.phase === 'playing' && current.worldStage === 'scenario';
      for (let dIdx = 0; dIdx < scenarioProps.dioramas.length; dIdx++) {
        scenarioProps.dioramas[dIdx].visible = showScenarioProps && current.stepIndex === dIdx;
      }
      if (showScenarioProps && current.stepIndex === 3) {
        scenarioProps.looseFence.visible = !visuals.safetyRailsInstalled;
        scenarioProps.looseFence.rotation.z = 0.09 + Math.sin(elapsed * 5.5) * 0.06;
        for (let r = 0; r < scenarioProps.rainDrops.length; r++) {
          const drop = scenarioProps.rainDrops[r];
          const baseY = drop.userData.baseY as number;
          const speed = drop.userData.speed as number;
          drop.position.y = (((baseY - elapsed * speed) % 5.5) + 5.5) % 5.5 + 0.8;
        }
      }
      for (let sIdx = 0; sIdx < scenarioProps.choiceProps.length; sIdx++) {
        const list = scenarioProps.choiceProps[sIdx];
        for (let cIdx = 0; cIdx < list.length; cIdx++) {
          list[cIdx].visible = false;
        }
      }

      const viewW = container?.clientWidth || window.innerWidth;
      const viewH = container?.clientHeight || window.innerHeight;
      const tCopy = UI_COPY[langRef.current];

      // Map role ID -> active 3D WorkerRig for speech bubble projection
      const roleRigs: Record<CrewRoleId, WorkerRig> = {
        maya: playerRig,
        devon: playerRig,
        tariq: playerRig,
        elena: playerRig,
      };
      roleRigs[current.identity.id] = playerRig;

      // Map remote online players to the 3 non-local teammate rigs; remaining roles stay active as story AI
      const remotes = roomPlayersRef.current.filter((p) => p.uid !== localUidRef.current);
      const matchedRemoteByRole = new Map<string, RoomPlayer>();
      const unmatchedRemotes: RoomPlayer[] = [];
      for (const r of remotes) {
        if (r.crewRoleId !== current.identity.id && !matchedRemoteByRole.has(r.crewRoleId)) {
          matchedRemoteByRole.set(r.crewRoleId, r);
        } else {
          unmatchedRemotes.push(r);
        }
      }

      const stayedCount = Math.max(0, visuals.activeWorkers - 1);
      teammates.forEach((w, idx) => {
        const otherIdent = others[idx];
        if (otherIdent) {
          roleRigs[otherIdent.id] = w;
        }
        const remote =
          (otherIdent ? matchedRemoteByRole.get(otherIdent.id) : undefined) ??
          unmatchedRemotes.shift();

        if (remote) {
          if (remote.appearance) {
            w.helmetMat.color.set(remote.appearance.helmetColor);
            w.vestMat.color.set(remote.appearance.vestColor);
            w.skinMat.color.set(remote.appearance.skinColor);
            setWorkerRigGear(w, remote.appearance.gear);
          }
          setWorkerRigGender(w, remote.appearance?.gender ?? otherIdent?.gender ?? 'male');

          const prevX = w.group.position.x;
          const prevZ = w.group.position.z;
          const nextX = THREE.MathUtils.damp(prevX, remote.x, 9, dt);
          const nextZ = THREE.MathUtils.damp(prevZ, remote.z, 9, dt);
          const stepDist = Math.hypot(nextX - prevX, nextZ - prevZ);

          const remoteOnPad = Math.abs(nextX) < 9.5 && nextZ > -8.0 && nextZ < 7.0;
          const remoteBaseY = remoteOnPad ? 0.16 : 0.0;
          w.group.position.set(nextX, remoteBaseY, nextZ);

          const yawDiff = shortestAngleDiff(remote.yaw, w.group.rotation.y);
          w.group.rotation.y += yawDiff * (1 - Math.exp(-10 * dt));
          w.group.visible = true;

          const celebrate = visuals.crewMood === 'celebrate' || current.ending?.id === 'champion';
          if (stepDist > 0.008) {
            teammateWalkPhase[idx] += stepDist * 3.8;
            const swing = Math.sin(teammateWalkPhase[idx]) * 0.55;
            w.leftLeg.rotation.x = swing;
            w.rightLeg.rotation.x = -swing;
            w.leftArm.rotation.x = -swing * 0.75;
            w.rightArm.rotation.x = swing * 0.75;
            w.leftArm.rotation.z = -0.17;
            w.rightArm.rotation.z = 0.17;
            w.group.position.y = remoteBaseY + Math.abs(Math.sin(teammateWalkPhase[idx])) * 0.08;
          } else if (celebrate) {
            w.leftLeg.rotation.x = THREE.MathUtils.damp(w.leftLeg.rotation.x, 0, 10, dt);
            w.rightLeg.rotation.x = THREE.MathUtils.damp(w.rightLeg.rotation.x, 0, 10, dt);
            w.leftArm.rotation.x = 0;
            w.rightArm.rotation.x = 0;
            w.group.position.y = remoteBaseY + Math.abs(Math.sin(elapsed * 5 + idx * 0.8)) * 0.2;
            w.leftArm.rotation.z = -2.4 - Math.sin(elapsed * 6 + idx) * 0.25;
            w.rightArm.rotation.z = 2.4 + Math.sin(elapsed * 6 + idx) * 0.25;
          } else {
            w.leftLeg.rotation.x = THREE.MathUtils.damp(w.leftLeg.rotation.x, 0, 10, dt);
            w.rightLeg.rotation.x = THREE.MathUtils.damp(w.rightLeg.rotation.x, 0, 10, dt);
            w.leftArm.rotation.x = THREE.MathUtils.damp(w.leftArm.rotation.x, 0, 10, dt);
            w.rightArm.rotation.x = THREE.MathUtils.damp(w.rightArm.rotation.x, 0, 10, dt);
            w.leftArm.rotation.z = -0.17 - Math.sin(elapsed * 1.8 + idx) * 0.03;
            w.rightArm.rotation.z = 0.17 + Math.sin(elapsed * 1.8 + idx) * 0.03;
          }

          // Project overhead role tag for online teammate (Role name + role color, no personal name)
          const tagEl = crewTagElsRef.current[idx];
          const showScenarioBubble =
            current.worldStage === 'scenario' && current.lastReaction === null;
          if (tagEl && current.phase === 'playing' && !showScenarioBubble) {
            _projVec.set(nextX, remoteBaseY + 2.0, nextZ).project(camera);
            if (_projVec.z >= -1 && _projVec.z <= 1) {
              const sx = ((_projVec.x + 1) / 2) * viewW;
              const sy = ((-_projVec.y + 1) / 2) * viewH;
              const roleLabel = tCopy.crewNames[remote.crewRoleId];
              const voteSuffix = remote.selectedVote ? ` · [${remote.selectedVote}]` : '';
              tagEl.style.display = 'block';
              tagEl.style.backgroundColor = ROLE_COLORS[remote.crewRoleId].bg;
              tagEl.style.color = '#ffffff';
              tagEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
              tagEl.textContent = `${roleLabel}${voteSuffix}`;
            } else {
              tagEl.style.display = 'none';
            }
          } else if (tagEl) {
            tagEl.style.display = 'none';
          }
          return;
        }

        // Unassigned crew role remains active on the construction site as story AI
        const tagEl = crewTagElsRef.current[idx];
        if (tagEl) tagEl.style.display = 'none';

        const stayed = idx < stayedCount;
        const walkoutOffset = stayed ? 0 : 12.0;
        const huddleTargetX = visuals.mentorActive && idx === 0 ? 0.0 : w.basePos.x;
        w.group.position.x = THREE.MathUtils.damp(w.group.position.x, huddleTargetX + walkoutOffset, 5, dt);
        w.group.position.z = THREE.MathUtils.damp(
          w.group.position.z,
          w.basePos.z + (stayed ? 0 : 6.5),
          5,
          dt
        );
        w.group.rotation.y = THREE.MathUtils.damp(w.group.rotation.y, stayed ? w.baseRotY : 0.9, 5, dt);
        w.group.visible = stayed || w.group.position.x < 12.0;

        w.leftLeg.rotation.x = THREE.MathUtils.damp(w.leftLeg.rotation.x, 0, 10, dt);
        w.rightLeg.rotation.x = THREE.MathUtils.damp(w.rightLeg.rotation.x, 0, 10, dt);
        w.leftArm.rotation.x = THREE.MathUtils.damp(w.leftArm.rotation.x, 0, 10, dt);
        w.rightArm.rotation.x = THREE.MathUtils.damp(w.rightArm.rotation.x, 0, 10, dt);

        const celebrate =
          (visuals.crewMood === 'celebrate' || current.ending?.id === 'champion') && stayed;
        if (celebrate) {
          w.group.position.y = 0.16 + Math.abs(Math.sin(elapsed * 5 + idx * 0.8)) * 0.2;
          w.leftArm.rotation.z = -2.4 - Math.sin(elapsed * 6 + idx) * 0.25;
          w.rightArm.rotation.z = 2.4 + Math.sin(elapsed * 6 + idx) * 0.25;
        } else {
          w.group.position.y = 0.16;
          w.leftArm.rotation.z = -0.17 - Math.sin(elapsed * 1.8 + idx) * 0.03;
          w.rightArm.rotation.z = 0.17 + Math.sin(elapsed * 1.8 + idx) * 0.03;
        }
      });

      // Active 3D Interaction Zones & Floating World-Space Labels
      const step = current.steps[current.stepIndex];
      const activeZones: InteractiveZone[] =
        current.phase === 'playing' && current.lastReaction === null
          ? getActiveZones(
              current.worldStage,
              step
                ? {
                    A: step.choices[0].shortTitle,
                    B: step.choices[1].shortTitle,
                    C: step.choices[2].shortTitle,
                  }
                : undefined,
              langRef.current
            )
          : [];

      const nearest = findNearestZone(px, pz, activeZones);
      const nextNearbyId = nearest ? nearest.zone.id : null;
      if (nextNearbyId !== lastNearbyId) {
        lastNearbyId = nextNearbyId;
        nearbyCbRef.current(nearest ? nearest.zone : null);
      }

      // Camera choreography:
      // 1) Gameover overview
      // 2) Building lock-on after choosing an option (shows LEGO building & upgrade reacting!)
      // 3) Third-person follow camera
      if (current.phase === 'gameover') {
        const baseRadius = 21.0;
        const yaw = 0.58;
        const pitch = 0.44;
        _desiredCamPos.set(
          Math.sin(yaw) * Math.cos(pitch) * baseRadius,
          Math.sin(pitch) * baseRadius + 1.2,
          Math.cos(yaw) * Math.cos(pitch) * baseRadius
        );
        _desiredLookAt.set(0.0, 1.35, -0.5);
      } else if (isLockedToBuilding) {
        const orbitSway = Math.sin(elapsed * 0.8) * 0.45;
        _desiredCamPos.set(7.4 + orbitSway, 5.1, 8.8);
        _desiredLookAt.set(0.0, 1.85, -1.2);
      } else {
        const dist = current.phase === 'title' ? 6.6 : 6.2;
        _desiredCamPos.set(
          px + Math.sin(camYaw) * Math.cos(camPitch) * dist,
          baseGroundY + 1.35 + Math.sin(camPitch) * dist,
          pz + Math.cos(camYaw) * Math.cos(camPitch) * dist
        );
        _desiredLookAt.set(px, baseGroundY + 1.45, pz);
      }

      const dampSpeed = isLockedToBuilding ? 5.2 : 7.5;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, dampSpeed, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, dampSpeed, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, dampSpeed, dt);

      _currentLookAt.x = THREE.MathUtils.damp(_currentLookAt.x, _desiredLookAt.x, dampSpeed, dt);
      _currentLookAt.y = THREE.MathUtils.damp(_currentLookAt.y, _desiredLookAt.y, dampSpeed, dt);
      _currentLookAt.z = THREE.MathUtils.damp(_currentLookAt.z, _desiredLookAt.z, dampSpeed, dt);
      camera.lookAt(_currentLookAt);
      camera.updateMatrixWorld();

      // Project Chat-Style Message Bubbles above crew players with smart closest-bubble collision culling
      const showBubbles =
        current.phase === 'playing' &&
        current.worldStage === 'scenario' &&
        current.lastReaction === null &&
        Boolean(step);

      const bubbleSignature = showBubbles ? `${current.stepIndex}-${langRef.current}` : '';
      const bubbleEntered = bubbleSignature !== '' && bubbleSignature !== lastBubbleSignature;
      if (bubbleSignature !== lastBubbleSignature) {
        lastBubbleSignature = bubbleSignature;
        if (bubbleSignature === '') {
          previouslyVisibleBubbles.clear();
        }
      }

      bubbleCandidates.length = 0;
      placedBubbleBoxes.length = 0;

      if (showBubbles && step) {
        let minTeammateDist = Infinity;
        for (let rIdx = 0; rIdx < ALL_ROLE_IDS.length; rIdx++) {
          const roleId = ALL_ROLE_IDS[rIdx];
          const rig = roleRigs[roleId];
          const voice = step.voices.find((v) => v.crewId === roleId);
          if (!rig || !rig.group.visible || !voice) continue;

          _projVec
            .set(rig.group.position.x, rig.group.position.y + 2.1, rig.group.position.z)
            .project(camera);

          if (_projVec.z < -1 || _projVec.z > 1) continue;

          const sx = THREE.MathUtils.clamp(((_projVec.x + 1) / 2) * viewW, 124, viewW - 124);
          const sy = THREE.MathUtils.clamp(((-_projVec.y + 1) / 2) * viewH, 128, viewH - 28);
          const distToCam = rig.group.position.distanceTo(camera.position);
          const distToPlayer = Math.hypot(
            rig.group.position.x - px,
            rig.group.position.z - pz
          );

          if (roleId !== current.identity.id && distToPlayer < minTeammateDist) {
            minTeammateDist = distToPlayer;
          }

          bubbleCandidates.push({
            roleId,
            rIdx,
            sx,
            sy,
            distToCam,
            distToPlayer,
            priority: distToCam,
            line: voice.line,
          });
        }

        // If player walked up beside a teammate (< 3.6m), prioritize nearby teammates ahead of player bubble;
        // otherwise prioritize whichever character is closest to the camera.
        const preferNearbyTeammate = minTeammateDist < 3.6;
        for (let i = 0; i < bubbleCandidates.length; i++) {
          const c = bubbleCandidates[i];
          c.priority = preferNearbyTeammate
            ? c.roleId === current.identity.id
              ? c.distToCam + 10
              : c.distToPlayer * 1.35 + c.distToCam * 0.25
            : c.distToCam;
        }
        bubbleCandidates.sort((a, b) => a.priority - b.priority);

        const visibleSet = new Set<CrewRoleId>();
        for (let i = 0; i < bubbleCandidates.length; i++) {
          const c = bubbleCandidates[i];
          const x1 = c.sx - 128;
          const x2 = c.sx + 128;
          const y1 = c.sy - 118;
          const y2 = c.sy + 4;

          // Reject bubbles overlapping top-left bars or top-center clipboard
          const hitsMeters = x1 < 246 && y1 < 186;
          const hitsClipboard =
            viewW >= 768 && y1 < 138 && x2 > viewW * 0.5 - 290 && x1 < viewW * 0.5 + 290;
          if (hitsMeters || hitsClipboard) continue;

          let overlapsExisting = false;
          for (let j = 0; j < placedBubbleBoxes.length; j++) {
            const box = placedBubbleBoxes[j];
            if (x1 < box.x2 && x2 > box.x1 && y1 < box.y2 && y2 > box.y1) {
              overlapsExisting = true;
              break;
            }
          }
          if (overlapsExisting) continue;

          placedBubbleBoxes.push({ x1, y1, x2, y2 });
          visibleSet.add(c.roleId);

          const bubbleEl = speechBubbleElsRef.current[c.roleId];
          if (!bubbleEl) continue;

          const cardEl = speechCardElsRef.current[c.roleId];
          const dotEl = speechDotElsRef.current[c.roleId];
          const roleHeaderEl = speechRoleElsRef.current[c.roleId];
          const textEl = speechTextElsRef.current[c.roleId];

          if (dotEl) {
            dotEl.style.backgroundColor = ROLE_COLORS[c.roleId].bg;
          }
          if (roleHeaderEl) {
            roleHeaderEl.textContent = tCopy.crewNames[c.roleId];
            roleHeaderEl.style.color = ROLE_COLORS[c.roleId].text;
          }
          if (textEl) {
            textEl.textContent = c.line;
            textEl.dir = langRef.current === 'ar' ? 'rtl' : 'ltr';
          }
          const newlyVisible = !previouslyVisibleBubbles.has(c.roleId);
          if (cardEl && (bubbleEntered || newlyVisible)) {
            cardEl.classList.remove('animate-bubble-pop');
            void cardEl.offsetWidth;
            cardEl.style.animationDelay = bubbleEntered ? `${c.rIdx * 55}ms` : '0ms';
            cardEl.classList.add('animate-bubble-pop');
          }

          bubbleEl.style.display = 'block';
          bubbleEl.style.transform = `translate3d(${Math.round(c.sx)}px, ${Math.round(c.sy)}px, 0) translate(-50%, -100%)`;
        }

        for (let rIdx = 0; rIdx < ALL_ROLE_IDS.length; rIdx++) {
          const roleId = ALL_ROLE_IDS[rIdx];
          if (visibleSet.has(roleId)) {
            previouslyVisibleBubbles.add(roleId);
          } else {
            previouslyVisibleBubbles.delete(roleId);
            const bubbleEl = speechBubbleElsRef.current[roleId];
            if (bubbleEl) bubbleEl.style.display = 'none';
          }
        }
      } else {
        for (let rIdx = 0; rIdx < ALL_ROLE_IDS.length; rIdx++) {
          const roleId = ALL_ROLE_IDS[rIdx];
          previouslyVisibleBubbles.delete(roleId);
          const bubbleEl = speechBubbleElsRef.current[roleId];
          if (bubbleEl) bubbleEl.style.display = 'none';
        }
      }

      beacons.forEach((b, idx) => {
        const z = activeZones[idx];
        const labelEl = labelElsRef.current[idx];
        if (!z) {
          b.group.visible = false;
          if (labelEl) labelEl.style.display = 'none';
          return;
        }
        b.group.visible = true;
        b.group.position.set(z.x, 0, z.z);
        const isHighlighted = nearest?.zone.id === z.id;
        b.ringMat.color.set(isHighlighted ? '#facc15' : z.color);
        b.ringMat.opacity = isHighlighted ? 0.95 : 0.65;
        const pulse = (isHighlighted ? 1.12 : 1.0) + Math.sin(elapsed * 4 + idx) * 0.05;
        b.ring.scale.setScalar(pulse);

        const activeChoiceProp =
          current.worldStage === 'scenario' && z.choiceTag
            ? scenarioProps.choiceProps[current.stepIndex]?.[idx]
            : undefined;
        if (activeChoiceProp) {
          b.marker.visible = false;
          activeChoiceProp.visible = true;
          activeChoiceProp.position.set(z.x, 1.02 + Math.sin(elapsed * 3.0 + idx) * 0.12, z.z);
          activeChoiceProp.rotation.y = elapsed * 1.4;
          activeChoiceProp.scale.setScalar(isHighlighted ? 1.2 : 1.0);
        } else {
          b.marker.visible = true;
          b.markerMat.color.set(isHighlighted ? '#facc15' : z.color);
          b.marker.position.y = 0.92 + Math.sin(elapsed * 3.2 + idx) * 0.1;
          b.marker.rotation.y = elapsed * 1.6;
        }

        // Project 3D marker position to 2D floating tag
        if (labelEl) {
          _projVec.set(z.x, activeChoiceProp ? 0.52 : 0.72, z.z).project(camera);
          if (_projVec.z >= -1 && _projVec.z <= 1) {
            const sx = ((_projVec.x + 1) / 2) * viewW;
            const sy = ((-_projVec.y + 1) / 2) * viewH;
            labelEl.style.display = 'block';
            labelEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
            labelEl.textContent = z.choiceTag ? `${z.choiceTag} · ${z.label}` : z.label;
            labelEl.dataset.active = isHighlighted ? 'true' : 'false';
          } else {
            labelEl.style.display = 'none';
          }
        }
      });

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      if (document.pointerLockElement === renderer.domElement) {
        try {
          document.exitPointerLock?.();
        } catch {
          // ignore
        }
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [autostart]);

  return (
    <>
      <div
        ref={mountRef}
        data-testid="three-canvas-container"
        className="fixed inset-0 w-full h-full cursor-default"
      />
      <div
        ref={labelContainerRef}
        dir="ltr"
        className="fixed inset-0 pointer-events-none overflow-hidden z-[5]"
        aria-hidden="true"
      >
        {[0, 1, 2].map((i) => (
          <div
            key={`zone-${i}`}
            ref={(el) => {
              if (el) labelElsRef.current[i] = el;
            }}
            style={{ display: 'none' }}
            className="absolute top-0 left-0 px-3.5 py-1.5 rounded-md text-sm font-extrabold whitespace-nowrap border-2 border-slate-900 bg-[#faf6ee] text-slate-900 shadow-[3px_3px_0px_#1e293b] data-[active=true]:bg-amber-300 transition-colors duration-150"
          />
        ))}
        {[0, 1, 2].map((i) => (
          <div
            key={`crew-${i}`}
            ref={(el) => {
              if (el) crewTagElsRef.current[i] = el;
            }}
            style={{ display: 'none' }}
            className="absolute top-0 left-0 px-2.5 py-1 rounded-md text-xs font-extrabold whitespace-nowrap border-2 border-slate-900 shadow-[2px_2px_0px_#1e293b]"
          />
        ))}
        {ALL_ROLE_IDS.map((roleId) => (
          <div
            key={`speech-${roleId}`}
            ref={(el) => {
              speechBubbleElsRef.current[roleId] = el;
            }}
            style={{ display: 'none' }}
            className="absolute top-0 left-0 max-w-[240px] pointer-events-none"
          >
            <div
              ref={(el) => {
                speechCardElsRef.current[roleId] = el;
              }}
              className="relative"
            >
              <div className="bg-white border-[2.5px] border-slate-900 rounded-2xl px-3.5 py-2.5 shadow-[4px_4px_0px_#1e293b]">
                <div className="flex items-center gap-1.5 mb-1">
                  <span
                    ref={(el) => {
                      speechDotElsRef.current[roleId] = el;
                    }}
                    className="w-2.5 h-2.5 rounded-full border border-slate-900 shrink-0"
                  />
                  <span
                    ref={(el) => {
                      speechRoleElsRef.current[roleId] = el;
                    }}
                    className="text-xs font-extrabold tracking-tight"
                  />
                </div>
                <div
                  ref={(el) => {
                    speechTextElsRef.current[roleId] = el;
                  }}
                  className="text-sm sm:text-[15px] font-bold leading-snug text-slate-900"
                />
              </div>
              {/* Layered speech bubble pointer tail */}
              <div className="relative mx-auto w-0 h-0 mb-[10px]">
                <div className="absolute -translate-x-1/2 top-0 w-0 h-0 border-l-[9px] border-l-transparent border-r-[9px] border-r-transparent border-t-[11px] border-t-slate-900" />
                <div className="absolute -translate-x-1/2 -top-[3px] w-0 h-0 border-l-[7px] border-l-transparent border-r-[7px] border-r-transparent border-t-[9px] border-t-white" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
