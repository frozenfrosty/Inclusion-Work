import * as THREE from 'three';
import {
  addCelOutline,
  addInkEdges,
  createBriefingBoardTexture,
  createContactShadowDisc,
  createToonMaterial,
  getToonGradientMap,
} from './celMaterials';
import type { CharacterGender, CrewIdentity, WorkerGear } from '../game/types';

export interface WorkerRig {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Group;
  helmetMat: THREE.MeshToonMaterial;
  vestMat: THREE.MeshToonMaterial;
  skinMat: THREE.MeshToonMaterial;
  glassesGroup: THREE.Group;
  earmuffsGroup: THREE.Group;
  toolbeltGroup: THREE.Group;
  maleHairGroup: THREE.Group;
  femaleHairGroup: THREE.Group;
  basePos: THREE.Vector3;
  baseRotY: number;
}

export function setWorkerRigGear(rig: WorkerRig, gear: WorkerGear | undefined) {
  rig.glassesGroup.visible = gear === 'glasses';
  rig.earmuffsGroup.visible = gear === 'earmuffs';
  rig.toolbeltGroup.visible = gear === 'toolbelt';
}

export function setWorkerRigGender(
  rig: Pick<WorkerRig, 'maleHairGroup' | 'femaleHairGroup'>,
  gender: CharacterGender
) {
  rig.maleHairGroup.visible = gender === 'male';
  rig.femaleHairGroup.visible = gender === 'female';
}

const sharedStudGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.065, 12);

function addLegoBrick(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  studsX = 0,
  studsZ = 0,
  castShadow = true
): THREE.Mesh {
  const brick = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  brick.position.set(x, y, z);
  brick.castShadow = castShadow;
  brick.receiveShadow = true;
  addInkEdges(brick, 30);
  parent.add(brick);

  if (studsX > 0 && studsZ > 0) {
    const stepX = w / studsX;
    const stepZ = d / studsZ;
    for (let ix = 0; ix < studsX; ix++) {
      for (let iz = 0; iz < studsZ; iz++) {
        const stud = new THREE.Mesh(sharedStudGeo, mat);
        stud.position.set(
          -w / 2 + stepX * (ix + 0.5),
          h / 2 + 0.032,
          -d / 2 + stepZ * (iz + 0.5)
        );
        stud.castShadow = castShadow;
        stud.receiveShadow = true;
        brick.add(stud);
      }
    }
  }

  return brick;
}

export function createLegoFloorStuds(): THREE.InstancedMesh {
  const half = 22;
  const count = (half * 2 + 1) * (half * 2 + 1);
  const studGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12);
  const studMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: getToonGradientMap(),
  });

  const mesh = new THREE.InstancedMesh(studGeo, studMat, count);
  mesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const greenColor = new THREE.Color('#4faa2f');
  const padColor = new THREE.Color('#cbd5e1');
  const color = new THREE.Color();

  let idx = 0;
  for (let gx = -half; gx <= half; gx++) {
    for (let gz = -half; gz <= half; gz++) {
      const onPad = Math.abs(gx) < 9.5 && gz > -8.0 && gz < 7.0;
      const y = onPad ? 0.16 + 0.04 : 0.04;
      dummy.position.set(gx, y, gz);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);

      color.copy(onPad ? padColor : greenColor);
      mesh.setColorAt(idx, color);
      idx++;
    }
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export function createWorkerModel(identity: CrewIdentity, hasClipboard = false): WorkerRig {
  const group = new THREE.Group();

  const shadow = createContactShadowDisc(0.48);
  group.add(shadow);

  // Classic LEGO Minifigure colors (Blue legs, customizable torso/vest, customizable LEGO head/hands, helmet)
  const pantsMat = createToonMaterial(0x2563eb);
  const vestMat = createToonMaterial(identity.vestColor);
  const skinMat = createToonMaterial(identity.skinColor);
  const helmetMat = createToonMaterial(identity.helmetColor);
  const blackMat = createToonMaterial(0x0f172a, { roughness: 0.3 });

  // 1. LEGO Hips & Center Pelvis Peg
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.26), pantsMat);
  hips.position.set(0, 0.565, 0);
  hips.castShadow = true;
  addInkEdges(hips, 30);
  group.add(hips);

  const pelvisPeg = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.19, 0.24), pantsMat);
  pelvisPeg.position.set(0, 0.44, 0);
  pelvisPeg.castShadow = true;
  group.add(pelvisPeg);

  // 2. Articulated LEGO Legs (pivoted at hip y=0.51)
  const legs: THREE.Group[] = [];
  const hipCylinderGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.2, 12);
  const legBlockGeo = new THREE.BoxGeometry(0.205, 0.39, 0.24);
  const footGeo = new THREE.BoxGeometry(0.205, 0.11, 0.31);

  [-0.135, 0.135].forEach((lx) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.51, 0);

    const hipCyl = new THREE.Mesh(hipCylinderGeo, pantsMat);
    hipCyl.rotation.z = Math.PI / 2;
    hipCyl.castShadow = true;
    legPivot.add(hipCyl);

    const legBlock = new THREE.Mesh(legBlockGeo, pantsMat);
    legBlock.position.set(0, -0.21, 0);
    legBlock.castShadow = true;
    addInkEdges(legBlock, 30);
    legPivot.add(legBlock);

    const foot = new THREE.Mesh(footGeo, pantsMat);
    foot.position.set(0, -0.455, 0.035);
    foot.castShadow = true;
    addInkEdges(foot, 30);
    legPivot.add(foot);

    group.add(legPivot);
    legs.push(legPivot);
  });

  // 3. Classic Trapezoidal LEGO Torso (wider at waist, narrower at shoulders)
  const torsoShape = new THREE.Shape();
  torsoShape.moveTo(-0.255, -0.28);
  torsoShape.lineTo(0.255, -0.28);
  torsoShape.lineTo(0.195, 0.28);
  torsoShape.lineTo(-0.195, 0.28);
  torsoShape.closePath();

  const torsoGeo = new THREE.ExtrudeGeometry(torsoShape, {
    steps: 1,
    depth: 0.25,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  torsoGeo.center();

  const torso = new THREE.Mesh(torsoGeo, vestMat);
  torso.position.set(0, 0.91, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  addInkEdges(torso, 35);
  group.add(torso);

  // Subtle LEGO construction safety stripe across front/back torso
  const safetyStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.075, 0.295),
    createToonMaterial(0xfef08a)
  );
  safetyStripe.position.set(0, 0.77, 0);
  group.add(safetyStripe);

  // Optional Tool Belt Accessory
  const toolbeltGroup = new THREE.Group();
  const beltMat = createToonMaterial(0x78350f);
  const metalToolMat = createToonMaterial(0x94a3b8, { metalness: 0.35, roughness: 0.3 });
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.085, 0.32), beltMat);
  belt.position.set(0, 0.64, 0);
  addInkEdges(belt, 30);
  const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.14), beltMat);
  pouchL.position.set(-0.29, 0.6, 0.03);
  const pouchR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.17, 0.12), metalToolMat);
  pouchR.position.set(0.29, 0.59, 0.02);
  toolbeltGroup.add(belt, pouchL, pouchR);
  toolbeltGroup.visible = identity.gear === 'toolbelt';
  group.add(toolbeltGroup);

  // 4. LEGO Arms + Iconic C-Claw Hands (pivoted at shoulder, angled outward clear of torso/hips)
  const buildLegoArm = (side: -1 | 1): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.275, 1.1, 0);
    // In Three.js right-handed coords, +Z rotates -Y toward +X (right); so side * +0.17 flares both arms OUTWARD
    armPivot.rotation.z = side * 0.17;

    const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), vestMat);
    shoulderBall.castShadow = true;
    addCelOutline(shoulderBall, 1.07);
    armPivot.add(shoulderBall);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.075, 0.34, 12),
      vestMat
    );
    upperArm.position.set(0, -0.18, 0.015);
    upperArm.rotation.x = -0.08;
    upperArm.castShadow = true;
    addCelOutline(upperArm, 1.06);
    armPivot.add(upperArm);

    const wrist = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.07, 10),
      skinMat
    );
    wrist.position.set(0, -0.37, 0.035);
    wrist.castShadow = true;
    armPivot.add(wrist);

    // Classic LEGO C-claw hand
    const claw = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.028, 8, 14, Math.PI * 1.48),
      skinMat
    );
    claw.position.set(0, -0.46, 0.05);
    claw.rotation.y = Math.PI / 2;
    claw.rotation.z = -Math.PI * 0.24;
    claw.castShadow = true;
    addCelOutline(claw, 1.06);
    armPivot.add(claw);

    return armPivot;
  };

  const leftArm = buildLegoArm(-1);
  const rightArm = buildLegoArm(1);
  group.add(leftArm, rightArm);

  if (hasClipboard) {
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.32, 0.035),
      createToonMaterial(0x92400e)
    );
    board.position.set(0.02, -0.44, 0.14);
    board.rotation.x = -Math.PI / 3;
    addInkEdges(board, 30);
    const paper = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.24, 0.04),
      createToonMaterial(0xf8fafc)
    );
    board.add(paper);
    rightArm.add(board);
  }

  // 5. LEGO Cylindrical Head, Neck, Top Stud & Classic Smile Face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.42, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.09, 14), skinMat);
  neck.position.set(0, -0.19, 0);
  headGroup.add(neck);

  // Classic chamfered LEGO head cylinder via LatheGeometry
  const headPoints = [
    new THREE.Vector2(0, -0.175),
    new THREE.Vector2(0.155, -0.175),
    new THREE.Vector2(0.21, -0.135),
    new THREE.Vector2(0.21, 0.135),
    new THREE.Vector2(0.155, 0.175),
    new THREE.Vector2(0, 0.175),
  ];
  const headGeo = new THREE.LatheGeometry(headPoints, 20);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  addCelOutline(headMesh, 1.045);
  headGroup.add(headMesh);

  const hairMat = createToonMaterial(0x3f2a20);
  const maleHairGroup = new THREE.Group();
  const maleHairCap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 10), hairMat);
  maleHairCap.scale.set(1, 0.5, 0.6);
  maleHairCap.position.set(0, 0.005, -0.07);
  maleHairGroup.add(maleHairCap);
  [-1, 1].forEach((side) => {
    const sideburn = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.07), hairMat);
    sideburn.position.set(side * 0.18, -0.035, -0.005);
    maleHairGroup.add(sideburn);
  });
  headGroup.add(maleHairGroup);

  const femaleHairGroup = new THREE.Group();
  const femaleHairCap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 10), hairMat);
  femaleHairCap.scale.set(1, 0.55, 0.62);
  femaleHairCap.position.set(0, 0.005, -0.07);
  femaleHairGroup.add(femaleHairCap);
  [-1, 1].forEach((side) => {
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.16, 0.075), hairMat);
    lock.position.set(side * 0.18, -0.06, -0.005);
    femaleHairGroup.add(lock);
  });
  const ponytail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.03, 0.25, 10),
    hairMat
  );
  ponytail.position.set(0, -0.17, -0.2);
  femaleHairGroup.add(ponytail);
  headGroup.add(femaleHairGroup);

  // Iconic LEGO Stud on top of head
  const headStud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.075, 16),
    skinMat
  );
  headStud.position.set(0, 0.21, 0);
  headStud.castShadow = true;
  addCelOutline(headStud, 1.05);
  headGroup.add(headStud);

  // Classic LEGO Minifigure Eyes & Smile (matching reference attachment)
  [-0.068, 0.068].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), blackMat);
    eye.scale.set(1, 1, 0.5);
    eye.position.set(ex, 0.032, 0.205);
    headGroup.add(eye);
  });

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.066, 0.013, 6, 12, Math.PI * 0.72),
    blackMat
  );
  smile.position.set(0, -0.012, 0.2);
  smile.rotation.z = Math.PI + Math.PI * 0.14;
  headGroup.add(smile);

  // Optional Safety Glasses Accessory
  const glassesGroup = new THREE.Group();
  const lensMat = createToonMaterial(0x38bdf8, { roughness: 0.12 });
  const frameBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.024, 0.03), blackMat);
  frameBar.position.set(0, 0.062, 0.216);
  [-0.072, 0.072].forEach((gx) => {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.062, 0.022), lensMat);
    lens.position.set(gx, 0.034, 0.214);
    glassesGroup.add(lens);
  });
  glassesGroup.add(frameBar);
  glassesGroup.visible = identity.gear === 'glasses';
  headGroup.add(glassesGroup);

  // Optional Acoustic Ear Defenders Accessory
  const earmuffsGroup = new THREE.Group();
  const cupMat = createToonMaterial(0xef4444);
  [-0.228, 0.228].forEach((mx) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.055, 12), cupMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(mx, 0.01, 0);
    addInkEdges(cup, 30);
    earmuffsGroup.add(cup);
  });
  earmuffsGroup.visible = identity.gear === 'earmuffs';
  headGroup.add(earmuffsGroup);

  // LEGO Construction Helmet (sits neatly above face with front brim & top stud)
  const helmetDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.232, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
    helmetMat
  );
  helmetDome.position.y = 0.09;
  helmetDome.castShadow = true;
  addCelOutline(helmetDome, 1.045);
  headGroup.add(helmetDome);

  const helmetBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.265, 0.268, 0.034, 18),
    helmetMat
  );
  helmetBrim.position.set(0, 0.09, 0.035);
  helmetBrim.castShadow = true;
  addCelOutline(helmetBrim, 1.04);
  headGroup.add(helmetBrim);

  const helmetStud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.045, 14),
    helmetMat
  );
  helmetStud.position.set(0, 0.32, 0);
  addCelOutline(helmetStud, 1.05);
  headGroup.add(helmetStud);
  setWorkerRigGender({ maleHairGroup, femaleHairGroup }, identity.gender);

  group.add(headGroup);

  return {
    group,
    leftLeg: legs[0],
    rightLeg: legs[1],
    leftArm,
    rightArm,
    head: headGroup,
    helmetMat,
    vestMat,
    skinMat,
    glassesGroup,
    earmuffsGroup,
    toolbeltGroup,
    maleHairGroup,
    femaleHairGroup,
    basePos: new THREE.Vector3(),
    baseRotY: 0,
  };
}

export function createTrailerModel(): THREE.Group {
  const trailer = new THREE.Group();
  const bodyMat = createToonMaterial(0xf8fafc);
  const roofMat = createToonMaterial(0x64748b);
  const accentMat = createToonMaterial(0x2563eb);
  const doorMat = createToonMaterial(0x94a3b8);
  const wheelMat = createToonMaterial(0x1e293b);

  // LEGO Chassis Plate
  addLegoBrick(trailer, 4.4, 0.24, 2.2, 0, 0.42, 0, wheelMat, 0, 0);

  // LEGO Tires
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14);
  [-1.2, 1.2].forEach((x) => {
    [-1.08, 1.08].forEach((z) => {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, 0.32, z);
      wheel.castShadow = true;
      trailer.add(wheel);
    });
  });

  // Stacked LEGO Wall Courses
  addLegoBrick(trailer, 4.2, 0.65, 2.1, 0, 0.86, 0, bodyMat, 0, 0);
  addLegoBrick(trailer, 4.24, 0.28, 2.14, 0, 1.32, 0, accentMat, 0, 0);
  addLegoBrick(trailer, 4.2, 0.95, 2.1, 0, 1.94, 0, bodyMat, 0, 0);

  // Studded LEGO Roof Plate
  addLegoBrick(trailer, 4.4, 0.22, 2.3, 0, 2.52, 0, roofMat, 6, 3);

  // Door + Brick Step
  addLegoBrick(trailer, 0.78, 1.5, 0.1, -0.9, 1.32, 1.06, doorMat, 0, 0, false);
  addLegoBrick(trailer, 1.0, 0.22, 0.5, -0.9, 0.11, 1.3, roofMat, 2, 1);

  // Blue LEGO Window Brick
  addLegoBrick(
    trailer,
    1.15,
    0.72,
    0.1,
    0.75,
    1.75,
    1.06,
    createToonMaterial(0x60a5fa, { roughness: 0.12 }),
    0,
    0,
    false
  );

  return trailer;
}

export function createScenarioMachineModel(maxAnisotropy: number): {
  group: THREE.Group;
  holoBuilding: THREE.Group;
} {
  const machine = new THREE.Group();
  const baseMat = createToonMaterial(0x475569);
  const deckMat = createToonMaterial(0xfacc15);
  const blueprintMat = createToonMaterial(0x2563eb);
  const accentMat = createToonMaterial(0xf59e0b);

  // Brick Pedestal Table
  addLegoBrick(machine, 1.1, 0.85, 1.1, 0, 0.425, 0, baseMat, 0, 0);
  addLegoBrick(machine, 3.4, 0.24, 2.4, 0, 0.96, 0, deckMat, 6, 4);
  addLegoBrick(machine, 2.8, 0.08, 1.8, 0, 1.12, 0, blueprintMat, 4, 3, false);

  // Monitor Screen Back
  addLegoBrick(machine, 0.35, 0.8, 0.22, 0, 1.45, -1.05, baseMat, 0, 0);
  addLegoBrick(machine, 2.25, 1.25, 0.16, 0, 1.95, -0.95, createToonMaterial(0x1e293b), 3, 1);

  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(1.96, 1.02),
    new THREE.MeshBasicMaterial({ map: createBriefingBoardTexture(maxAnisotropy) })
  );
  display.position.set(0, 1.95, -0.86);
  machine.add(display);

  // Mini LEGO Building on Table
  const holoBuilding = new THREE.Group();
  holoBuilding.position.set(0, 1.18, 0.1);
  const miniColors = [0xdc2626, 0x2563eb, 0xfacc15];
  for (let i = 0; i < 3; i++) {
    addLegoBrick(
      holoBuilding,
      0.85,
      0.24,
      0.85,
      0,
      i * 0.28 + 0.12,
      0,
      createToonMaterial(miniColors[i]),
      2,
      2,
      false
    );
  }
  addLegoBrick(holoBuilding, 0.14, 1.05, 0.14, 0.66, 0.55, -0.35, accentMat, 1, 1, false);
  addLegoBrick(holoBuilding, 1.0, 0.12, 0.14, 0.28, 1.05, -0.35, accentMat, 3, 1, false);

  machine.add(holoBuilding);

  return { group: machine, holoBuilding };
}

export interface SiteHandles {
  group: THREE.Group;
  floors: THREE.Group[];
  floorBricks: THREE.Object3D[][];
  craneJib: THREE.Group;
  rampGroup: THREE.Group;
  rampParts: THREE.Object3D[];
  briefingBoardGroup: THREE.Group;
  boardParts: THREE.Object3D[];
  safetyRailsGroup: THREE.Group;
  railParts: THREE.Object3D[];
  walkoutBarriersGroup: THREE.Group;
  celebrationGroup: THREE.Group;
}

export function createConstructionSiteModel(maxAnisotropy: number): SiteHandles {
  const group = new THREE.Group();

  const padGrayMat = createToonMaterial(0xcbd5e1);
  const foundationMat = createToonMaterial(0x94a3b8);
  const redBrickMat = createToonMaterial(0xdc2626);
  const blueBrickMat = createToonMaterial(0x2563eb);
  const yellowBrickMat = createToonMaterial(0xfacc15);
  const tanBrickMat = createToonMaterial(0xfef3c7);
  const whiteBrickMat = createToonMaterial(0xf8fafc);
  const steelMat = createToonMaterial(0x64748b);
  const craneYellowMat = createToonMaterial(0xf59e0b);
  const coneOrangeMat = createToonMaterial(0xea580c);
  const railMat = createToonMaterial(0xeab308);
  const woodMat = createToonMaterial(0xb45309);

  // LEGO Light Stone Gray Site Baseplate
  const pad = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.16, 15.0), padGrayMat);
  pad.position.set(0, 0.08, -0.5);
  pad.receiveShadow = true;
  addInkEdges(pad, 30);
  group.add(pad);

  // LEGO Foundation Brick Plate
  addLegoBrick(group, 4.9, 0.24, 4.5, 0, 0.28, -1.5, foundationMat, 6, 6);

  // 3 Modular LEGO Brick Building Floors (individual bricks drop & snap brick-by-brick!)
  const floors: THREE.Group[] = [];
  const floorBricks: THREE.Object3D[][] = [];
  const pillarOffsets: [number, number][] = [
    [-2.0, -1.8],
    [2.0, -1.8],
    [-2.0, 1.8],
    [2.0, 1.8],
  ];
  const floorWallColors = [redBrickMat, blueBrickMat, yellowBrickMat];

  for (let f = 0; f < 3; f++) {
    const floorGroup = new THREE.Group();
    floorGroup.position.set(0, 0.4 + f * 1.45, -1.5);
    const bricks: THREE.Object3D[] = [];

    const colMat = floorWallColors[f % floorWallColors.length];
    // Course 1: Lower 4 corners + lower back wall
    pillarOffsets.forEach(([px, pz]) => {
      bricks.push(addLegoBrick(floorGroup, 0.44, 0.65, 0.44, px, 0.325, pz, colMat, 0, 0));
    });
    bricks.push(addLegoBrick(floorGroup, 3.6, 0.55, 0.36, 0, 0.275, -1.82, colMat, 0, 0));
    bricks.push(addLegoBrick(floorGroup, 0.36, 0.6, 2.2, -2.0, 0.3, 0, colMat, 0, 0));
    bricks.push(addLegoBrick(floorGroup, 0.36, 0.6, 2.2, 2.0, 0.3, 0, colMat, 0, 0));

    // Course 2: Upper 4 corners + mid/top walls
    pillarOffsets.forEach(([px, pz]) => {
      bricks.push(addLegoBrick(floorGroup, 0.44, 0.65, 0.44, px, 0.975, pz, tanBrickMat, 0, 0));
    });
    bricks.push(addLegoBrick(floorGroup, 3.6, 0.55, 0.36, 0, 0.85, -1.82, whiteBrickMat, 0, 0));
    bricks.push(addLegoBrick(floorGroup, 1.15, 0.45, 0.36, -1.2, 1.18, -1.82, colMat, 0, 0));
    bricks.push(addLegoBrick(floorGroup, 1.15, 0.45, 0.36, 1.2, 1.18, -1.82, colMat, 0, 0));

    // Course 3: Studded LEGO Roof/Floor Plate
    bricks.push(addLegoBrick(floorGroup, 4.6, 0.24, 4.2, 0, 1.42, 0, whiteBrickMat, 6, 5));

    bricks.forEach((b) => {
      b.userData.restY = b.position.y;
    });

    floorBricks.push(bricks);
    floors.push(floorGroup);
    group.add(floorGroup);
  }

  // LEGO Tower Crane (north-east)
  addLegoBrick(group, 1.35, 0.38, 1.35, 5.6, 0.35, -4.5, foundationMat, 2, 2);
  for (let m = 0; m < 6; m++) {
    addLegoBrick(
      group,
      0.56,
      0.95,
      0.56,
      5.6,
      1.0 + m * 0.96,
      -4.5,
      m % 2 === 0 ? craneYellowMat : yellowBrickMat,
      0,
      0
    );
  }

  const craneJib = new THREE.Group();
  craneJib.position.set(5.6, 6.75, -4.5);

  addLegoBrick(craneJib, 0.95, 0.82, 0.95, 0, 0.25, 0, craneYellowMat, 2, 2);
  addLegoBrick(
    craneJib,
    0.55,
    0.45,
    0.1,
    0,
    0.32,
    0.48,
    createToonMaterial(0x60a5fa, { roughness: 0.12 }),
    0,
    0,
    false
  );
  addLegoBrick(craneJib, 5.6, 0.34, 0.42, -1.7, 0.35, 0, craneYellowMat, 8, 1);
  addLegoBrick(craneJib, 1.25, 0.65, 0.7, 1.25, 0.28, 0, steelMat, 2, 1);

  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 6), steelMat);
  cable.position.set(-3.3, -0.65, 0);
  craneJib.add(cable);

  addLegoBrick(craneJib, 0.38, 0.34, 0.3, -3.3, -1.55, 0, coneOrangeMat, 1, 1);
  group.add(craneJib);

  // Stacked LEGO Brown Brick Beams (east storage)
  for (let i = 0; i < 3; i++) {
    addLegoBrick(
      group,
      1.8,
      0.22,
      0.38,
      7.4,
      0.27 + (i % 2) * 0.22,
      -2.8 + (i > 1 ? 0.44 : 0),
      woodMat,
      4,
      1
    );
  }

  // LEGO Safety Cones on square stud plates
  const coneGeo = new THREE.ConeGeometry(0.2, 0.48, 12);
  const conePositions = [
    [-8.4, 5.8],
    [-4.2, 6.2],
    [4.2, 6.2],
    [8.4, 5.2],
  ];
  conePositions.forEach(([cx, cz]) => {
    addLegoBrick(group, 0.48, 0.08, 0.48, cx, 0.2, cz, coneOrangeMat, 0, 0);
    const cone = new THREE.Mesh(coneGeo, coneOrangeMat);
    cone.position.set(cx, 0.46, cz);
    cone.castShadow = true;
    group.add(cone);
  });

  // UPGRADE 1: LEGO Accessible Ramp
  const rampGroup = new THREE.Group();
  rampGroup.position.set(0.0, 0.16, 1.45);
  const rampParts: THREE.Object3D[] = [];
  const rampSlope = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.16, 1.95),
    createToonMaterial(0x94a3b8)
  );
  rampSlope.rotation.x = 0.15;
  rampSlope.position.set(0, 0.12, 0.2);
  addInkEdges(rampSlope, 30);
  rampGroup.add(rampSlope);
  rampParts.push(rampSlope);
  [-0.88, 0.88].forEach((rx) => {
    rampParts.push(addLegoBrick(rampGroup, 0.14, 0.55, 1.85, rx, 0.44, 0.2, railMat, 1, 4));
  });
  rampParts.forEach((p) => {
    p.userData.restY = p.position.y;
  });
  rampGroup.visible = false;
  group.add(rampGroup);

  // UPGRADE 2: LEGO Visual Briefing Board
  const briefingBoardGroup = new THREE.Group();
  briefingBoardGroup.position.set(-5.8, 0.16, -2.6);
  briefingBoardGroup.rotation.y = Math.PI / 5;
  const boardParts: THREE.Object3D[] = [];
  boardParts.push(addLegoBrick(briefingBoardGroup, 0.2, 1.6, 0.2, -0.7, 0.8, 0, blueBrickMat, 1, 1));
  boardParts.push(addLegoBrick(briefingBoardGroup, 0.2, 1.6, 0.2, 0.7, 0.8, 0, blueBrickMat, 1, 1));
  const boardBack = addLegoBrick(briefingBoardGroup, 1.8, 1.12, 0.16, 0, 1.25, 0, whiteBrickMat, 4, 1);
  const boardFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 0.92),
    new THREE.MeshBasicMaterial({ map: createBriefingBoardTexture(maxAnisotropy) })
  );
  boardFace.position.set(0, 0, 0.09);
  boardBack.add(boardFace);
  boardParts.push(boardBack);
  boardParts.forEach((p) => {
    p.userData.restY = p.position.y;
  });
  briefingBoardGroup.visible = false;
  group.add(briefingBoardGroup);

  // UPGRADE 3: LEGO Safety Guardrails on 2nd & 3rd floor
  const safetyRailsGroup = new THREE.Group();
  const railParts: THREE.Object3D[] = [];
  [1.95, 3.4].forEach((ry) => {
    railParts.push(addLegoBrick(safetyRailsGroup, 4.4, 0.14, 0.14, 0, ry, 0.5, railMat, 8, 1));
    railParts.push(addLegoBrick(safetyRailsGroup, 0.14, 0.14, 4.0, -2.2, ry, -1.5, railMat, 1, 8));
  });
  railParts.forEach((p) => {
    p.userData.restY = p.position.y;
  });
  safetyRailsGroup.visible = false;
  group.add(safetyRailsGroup);

  // WALKOUT / TURNOVER LEGO BARRIERS
  const walkoutBarriersGroup = new THREE.Group();
  [-1.6, 1.6].forEach((bx) => {
    addLegoBrick(walkoutBarriersGroup, 2.1, 0.65, 0.22, bx, 0.48, 3.2, coneOrangeMat, 4, 1);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.18, 0.24), whiteBrickMat);
    stripe.position.set(bx, 0.56, 3.2);
    walkoutBarriersGroup.add(stripe);
  });
  walkoutBarriersGroup.visible = false;
  group.add(walkoutBarriersGroup);

  // CELEBRATION RIBBON & LEGO TROPHY (Champion Ending)
  const celebrationGroup = new THREE.Group();
  const ribbonMat = createToonMaterial(0xef4444);
  const goldMat = createToonMaterial(0xfbbf24);
  const stanchionMat = createToonMaterial(0x334155);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 0.06), ribbonMat);
  ribbon.position.set(0, 0.92, 1.2);
  [-1.7, 1.7].forEach((sx) => {
    addLegoBrick(celebrationGroup, 0.16, 1.0, 0.16, sx, 0.66, 1.2, stanchionMat, 1, 1);
  });
  addLegoBrick(celebrationGroup, 0.55, 0.18, 0.55, 0, 4.92, -1.5, stanchionMat, 2, 2);
  const trophyStem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.22, 10), goldMat);
  trophyStem.position.set(0, 5.1, -1.5);
  const trophyCup = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.16, 0.42, 12), goldMat);
  trophyCup.position.set(0, 5.4, -1.5);
  celebrationGroup.add(ribbon, trophyStem, trophyCup);
  celebrationGroup.visible = false;
  group.add(celebrationGroup);

  return {
    group,
    floors,
    floorBricks,
    craneJib,
    rampGroup,
    rampParts,
    briefingBoardGroup,
    boardParts,
    safetyRailsGroup,
    railParts,
    walkoutBarriersGroup,
    celebrationGroup,
  };
}

export function createLockerModel(): THREE.Group {
  const group = new THREE.Group();
  const metalMat = createToonMaterial(0x2563eb);
  const trimMat = createToonMaterial(0x1e293b);
  const hatMat = createToonMaterial(0xfacc15);

  addLegoBrick(group, 1.15, 1.65, 0.68, 0, 0.825, 0, metalMat, 0, 0);
  addLegoBrick(group, 1.22, 0.14, 0.74, 0, 1.72, 0, trimMat, 3, 2);

  const hatDisplay = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hatMat
  );
  hatDisplay.position.set(0, 1.82, 0);
  group.add(hatDisplay);

  return group;
}

export function createContractDeskModel(): THREE.Group {
  const group = new THREE.Group();
  const frameMat = createToonMaterial(0x475569);
  const boardMat = createToonMaterial(0xdc2626);
  const paperMat = createToonMaterial(0xfef3c7);

  addLegoBrick(group, 0.36, 1.02, 0.36, 0, 0.51, 0, frameMat, 0, 0);

  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.76), boardMat);
  desk.position.y = 1.08;
  desk.rotation.x = 0.35;
  addInkEdges(desk, 30);
  group.add(desk);

  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.52), paperMat);
  paper.position.set(0, 1.14, 0.02);
  paper.rotation.x = 0.35;
  addInkEdges(paper, 30);
  group.add(paper);

  return group;
}

export interface ZoneBeacon {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  marker: THREE.Mesh;
  markerMat: THREE.MeshToonMaterial;
}

export function createZoneBeaconModel(): ZoneBeacon {
  const group = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x2563eb,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.32, 28), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.19;
  group.add(ring);

  // Floating rotating LEGO 2x2 brick marker
  const markerMat = createToonMaterial(0xfacc15, { emissive: 0x451a03, emissiveIntensity: 0.15 });
  const marker = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.46), markerMat);
  marker.position.y = 1.5;
  addInkEdges(marker, 30);
  for (const sx of [-0.11, 0.11]) {
    for (const sz of [-0.11, 0.11]) {
      const stud = new THREE.Mesh(sharedStudGeo, markerMat);
      stud.position.set(sx, 0.2, sz);
      marker.add(stud);
    }
  }
  group.add(marker);

  return { group, ring, ringMat, marker, markerMat };
}

export function createEnvironmentTrees(count = 24): THREE.Group {
  const trees = new THREE.Group();
  const trunkMat = createToonMaterial(0x78350f);
  const leafMat = createToonMaterial(0x16a34a);
  const leafMat2 = createToonMaterial(0x15803d);

  // Iconic stacked LEGO Pine Trees
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.85, 10);
  const tier1Geo = new THREE.CylinderGeometry(0.55, 0.95, 0.7, 12);
  const tier2Geo = new THREE.CylinderGeometry(0.32, 0.72, 0.68, 12);
  const tier3Geo = new THREE.CylinderGeometry(0.12, 0.48, 0.62, 12);
  const topStudGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.12, 10);

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + 0.25;
    const radius = 26.5 + (i % 3) * 4.0;
    const tree = new THREE.Group();
    tree.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    const scale = 0.95 + (i % 4) * 0.16;
    tree.scale.setScalar(scale);

    const mat = i % 2 === 0 ? leafMat : leafMat2;
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.425;
    addCelOutline(trunk, 1.045);
    tree.add(trunk);

    const t1 = new THREE.Mesh(tier1Geo, mat);
    t1.position.y = 1.15;
    addCelOutline(t1, 1.035);
    const t2 = new THREE.Mesh(tier2Geo, mat);
    t2.position.y = 1.78;
    addCelOutline(t2, 1.035);
    const t3 = new THREE.Mesh(tier3Geo, mat);
    t3.position.y = 2.38;
    addCelOutline(t3, 1.04);
    const stud = new THREE.Mesh(topStudGeo, mat);
    stud.position.y = 2.74;

    tree.add(t1, t2, t3, stud);
    trees.add(tree);
  }
  return trees;
}

export interface ScenarioPropsHandles {
  group: THREE.Group;
  dioramas: THREE.Group[];
  looseFence: THREE.Group;
  rainDrops: THREE.Mesh[];
  choiceProps: THREE.Group[][];
}

export function createScenarioPropsModel(maxAnisotropy: number): ScenarioPropsHandles {
  const group = new THREE.Group();

  const redMat = createToonMaterial(0xdc2626);
  const blueMat = createToonMaterial(0x2563eb);
  const yellowMat = createToonMaterial(0xfacc15);
  const orangeMat = createToonMaterial(0xea580c);
  const greenMat = createToonMaterial(0x16a34a);
  const whiteMat = createToonMaterial(0xf8fafc);
  const grayMat = createToonMaterial(0x94a3b8);
  const darkMat = createToonMaterial(0x1e293b);
  const brownMat = createToonMaterial(0x92400e);
  const rainMat = createToonMaterial(0x38bdf8);

  // --- SCENARIO 0 DIORAMA: Heavy Cart blocked at Narrow LEGO Stairs ---
  const d0 = new THREE.Group();
  // Narrow 3-step LEGO stairs leading toward building front
  for (let s = 0; s < 3; s++) {
    addLegoBrick(d0, 0.72, 0.18, 0.9 - s * 0.28, -1.9, 0.25 + s * 0.16, 1.35 - s * 0.14, grayMat, 1, 1);
  }
  // Heavy LEGO Wheelbarrow / Supply Cart stopped in front of stairs
  const cart = new THREE.Group();
  cart.position.set(-1.95, 0.16, 2.45);
  cart.rotation.y = 0.22;
  addLegoBrick(cart, 0.95, 0.16, 1.25, 0, 0.24, 0, yellowMat, 2, 3);
  addLegoBrick(cart, 0.76, 0.34, 0.85, 0, 0.48, -0.05, brownMat, 2, 2);
  addLegoBrick(cart, 0.42, 0.26, 0.42, 0.12, 0.78, -0.1, redMat, 1, 1);
  const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12);
  [-0.48, 0.48].forEach((wx) => {
    [-0.42, 0.42].forEach((wz) => {
      const w = new THREE.Mesh(wheelGeo, darkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.16, wz);
      w.castShadow = true;
      addCelOutline(w, 1.06);
      cart.add(w);
    });
  });
  // Cart push handle
  addLegoBrick(cart, 0.72, 0.1, 0.1, 0, 0.65, 0.68, darkMat, 2, 1);
  d0.add(cart);
  d0.visible = false;
  group.add(d0);

  // --- SCENARIO 1 DIORAMA: Signal Station, Radio & Unaligned Signal Flags ---
  const d1 = new THREE.Group();
  const signalStand = new THREE.Group();
  signalStand.position.set(2.45, 0.16, 2.15);
  signalStand.rotation.y = -0.35;
  addLegoBrick(signalStand, 0.9, 0.75, 0.7, 0, 0.375, 0, blueMat, 2, 2);
  addLegoBrick(signalStand, 0.16, 1.55, 0.16, -0.25, 1.25, -0.15, darkMat, 1, 1);
  addLegoBrick(signalStand, 0.65, 0.38, 0.08, 0.1, 1.8, -0.15, redMat, 2, 1);
  addLegoBrick(signalStand, 0.55, 0.32, 0.08, 0.05, 1.35, -0.15, greenMat, 2, 1);
  addLegoBrick(signalStand, 0.55, 0.08, 0.42, 0.15, 0.79, 0.08, whiteMat, 2, 1, false);
  d1.add(signalStand);
  d1.visible = false;
  group.add(d1);

  // --- SCENARIO 2 DIORAMA: Push Broom Alone vs Heavy Lifting Rig ---
  const d2 = new THREE.Group();
  // Left side: Push Broom & Stud Debris Pile
  const broomArea = new THREE.Group();
  broomArea.position.set(-3.1, 0.16, 1.55);
  addLegoBrick(broomArea, 0.75, 0.16, 0.24, 0, 0.08, 0, yellowMat, 3, 1);
  const broomStick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.25, 8), brownMat);
  broomStick.position.set(0, 0.68, -0.12);
  broomStick.rotation.x = -0.22;
  addCelOutline(broomStick, 1.06);
  broomArea.add(broomStick);
  addLegoBrick(broomArea, 0.32, 0.12, 0.32, 0.48, 0.06, 0.25, grayMat, 1, 1);
  addLegoBrick(broomArea, 0.24, 0.1, 0.24, -0.45, 0.05, 0.32, grayMat, 1, 1);
  d2.add(broomArea);

  // Right side: LEGO Forklift / Beam Hoist
  const hoist = new THREE.Group();
  hoist.position.set(2.9, 0.16, 1.65);
  hoist.rotation.y = -0.4;
  addLegoBrick(hoist, 1.05, 0.45, 1.15, 0, 0.36, 0, yellowMat, 2, 2);
  addLegoBrick(hoist, 0.16, 1.5, 0.16, -0.35, 0.85, 0.55, darkMat, 1, 1);
  addLegoBrick(hoist, 0.16, 1.5, 0.16, 0.35, 0.85, 0.55, darkMat, 1, 1);
  addLegoBrick(hoist, 1.65, 0.26, 0.32, 0, 1.15, 0.82, redMat, 4, 1);
  [-0.54, 0.54].forEach((hx) => {
    [-0.36, 0.36].forEach((hz) => {
      const hw = new THREE.Mesh(wheelGeo, darkMat);
      hw.rotation.z = Math.PI / 2;
      hw.position.set(hx, 0.16, hz);
      hoist.add(hw);
    });
  });
  d2.add(hoist);
  d2.visible = false;
  group.add(d2);

  // --- SCENARIO 3 DIORAMA: Loose Top Fence + Warning Beacons + LEGO Rain ---
  const d3 = new THREE.Group();
  const looseFence = new THREE.Group();
  looseFence.position.set(0.0, 2.05, 0.42);
  looseFence.rotation.z = 0.09;
  addLegoBrick(looseFence, 3.8, 0.16, 0.16, 0, 0, 0, yellowMat, 6, 1);
  addLegoBrick(looseFence, 0.18, 0.55, 0.18, -1.6, -0.25, 0, orangeMat, 1, 1);
  addLegoBrick(looseFence, 0.18, 0.55, 0.18, 1.6, -0.25, 0, orangeMat, 1, 1);
  d3.add(looseFence);

  const rainDrops: THREE.Mesh[] = [];
  const dropGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.32, 6);
  for (let r = 0; r < 22; r++) {
    const drop = new THREE.Mesh(dropGeo, rainMat);
    const rx = ((r * 7) % 11) - 5.2;
    const rz = ((r * 5) % 9) - 4.2;
    const ry = ((r * 1.37) % 5.5) + 0.8;
    drop.position.set(rx, ry, rz);
    drop.userData.baseY = ry;
    drop.userData.speed = 4.2 + (r % 3) * 0.7;
    d3.add(drop);
    rainDrops.push(drop);
  }
  d3.visible = false;
  group.add(d3);

  const dioramas = [d0, d1, d2, d3];

  // --- 12 CUSTOM 3D LEGO CHOICE PROPS (3 per scenario step) ---
  const makeMiniRamp = () => {
    const g = new THREE.Group();
    const slope = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.95), grayMat);
    slope.rotation.x = 0.32;
    addInkEdges(slope, 30);
    g.add(slope);
    addLegoBrick(g, 0.12, 0.28, 0.9, -0.45, 0.12, 0, yellowMat, 1, 2, false);
    addLegoBrick(g, 0.12, 0.28, 0.9, 0.45, 0.12, 0, yellowMat, 1, 2, false);
    return g;
  };

  const makeMiniSign = (boardColor: THREE.Material) => {
    const g = new THREE.Group();
    addLegoBrick(g, 0.16, 0.55, 0.16, 0, -0.1, 0, darkMat, 1, 1, false);
    const board = addLegoBrick(g, 0.95, 0.62, 0.14, 0, 0.28, 0, boardColor, 2, 1, false);
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.46),
      new THREE.MeshBasicMaterial({ map: createBriefingBoardTexture(maxAnisotropy) })
    );
    card.position.set(0, 0, 0.08);
    board.add(card);
    return g;
  };

  const makeMiniBarrier = () => {
    const g = new THREE.Group();
    addLegoBrick(g, 0.95, 0.32, 0.22, 0, 0.05, 0, orangeMat, 3, 1, false);
    addLegoBrick(g, 0.97, 0.12, 0.24, 0, 0.08, 0, whiteMat, 0, 0, false);
    return g;
  };

  const makeMiniHuddle = () => {
    const g = new THREE.Group();
    addLegoBrick(g, 0.72, 0.18, 0.72, 0, 0, 0, whiteMat, 2, 2, false);
    addLegoBrick(g, 0.22, 0.26, 0.22, -0.42, 0.08, -0.42, yellowMat, 1, 1, false);
    addLegoBrick(g, 0.22, 0.26, 0.22, 0.42, 0.08, -0.42, greenMat, 1, 1, false);
    addLegoBrick(g, 0.22, 0.26, 0.22, -0.42, 0.08, 0.42, blueMat, 1, 1, false);
    addLegoBrick(g, 0.22, 0.26, 0.22, 0.42, 0.08, 0.42, redMat, 1, 1, false);
    return g;
  };

  const makeMiniSoloWall = () => {
    const g = new THREE.Group();
    addLegoBrick(g, 0.9, 0.55, 0.24, 0, 0.1, 0, redMat, 3, 1, false);
    return g;
  };

  const makeMiniTeachTools = () => {
    const g = new THREE.Group();
    addLegoBrick(g, 0.75, 0.16, 0.16, 0, 0, 0, blueMat, 3, 1, false);
    addLegoBrick(g, 0.16, 0.75, 0.16, 0, 0, 0.02, yellowMat, 1, 1, false);
    return g;
  };

  const makeMiniClipboard = () => {
    const g = new THREE.Group();
    addLegoBrick(g, 0.58, 0.75, 0.12, 0, 0.1, 0, brownMat, 2, 1, false);
    addLegoBrick(g, 0.44, 0.56, 0.14, 0, 0.08, 0.02, whiteMat, 0, 0, false);
    return g;
  };

  const makeMiniBroom = () => {
    const g = new THREE.Group();
    addLegoBrick(g, 0.65, 0.18, 0.22, 0, -0.15, 0, orangeMat, 2, 1, false);
    addLegoBrick(g, 0.12, 0.75, 0.12, 0, 0.22, 0, brownMat, 1, 1, false);
    return g;
  };

  const makeMiniSafetyRail = () => {
    const g = new THREE.Group();
    addLegoBrick(g, 1.0, 0.16, 0.16, 0, 0.25, 0, yellowMat, 4, 1, false);
    addLegoBrick(g, 0.16, 0.55, 0.16, -0.38, 0, 0, yellowMat, 1, 1, false);
    addLegoBrick(g, 0.16, 0.55, 0.16, 0.38, 0, 0, yellowMat, 1, 1, false);
    return g;
  };

  const makeMiniCones = () => {
    const g = new THREE.Group();
    const miniConeGeo = new THREE.ConeGeometry(0.16, 0.4, 10);
    [-0.25, 0, 0.25].forEach((cx, i) => {
      const c = new THREE.Mesh(miniConeGeo, orangeMat);
      c.position.set(cx, 0.05, i === 1 ? -0.18 : 0.12);
      addCelOutline(c, 1.06);
      g.add(c);
    });
    return g;
  };

  const makeMiniHazardX = () => {
    const g = new THREE.Group();
    const b1 = addLegoBrick(g, 0.85, 0.18, 0.18, 0, 0.1, 0, redMat, 0, 0, false);
    b1.rotation.z = Math.PI / 4;
    const b2 = addLegoBrick(g, 0.85, 0.18, 0.18, 0, 0.1, 0, redMat, 0, 0, false);
    b2.rotation.z = -Math.PI / 4;
    return g;
  };

  const choiceProps: THREE.Group[][] = [
    [makeMiniRamp(), makeMiniSign(blueMat), makeMiniBarrier()],
    [makeMiniHuddle(), makeMiniSign(greenMat), makeMiniSoloWall()],
    [makeMiniTeachTools(), makeMiniClipboard(), makeMiniBroom()],
    [makeMiniSafetyRail(), makeMiniCones(), makeMiniHazardX()],
  ];

  choiceProps.forEach((stepList) => {
    stepList.forEach((prop) => {
      prop.visible = false;
      group.add(prop);
    });
  });

  return {
    group,
    dioramas,
    looseFence,
    rainDrops,
    choiceProps,
  };
}
