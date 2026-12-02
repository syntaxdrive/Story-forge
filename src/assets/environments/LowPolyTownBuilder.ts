import * as THREE from 'three';
import type { EnvironmentPresetId } from '@/src/types/studio';
import {
  createRoadTexture,
  createStudPlateTexture,
} from '@/src/engines/scene/materials';

export interface LowPolyTownHandles {
  root: THREE.Group;
  lampBulbMaterial: THREE.MeshStandardMaterial;
  windowGlowMaterial: THREE.MeshStandardMaterial;
  lampPointLights: THREE.PointLight[];
  setLampAndWindowEmissive: (lampIntensity: number, windowIntensity: number) => void;
}

/**
 * Builds a procedural Roblox-inspired low-poly town with:
 * - Extended grass base + distant low-poly perimeter hills (no floating void edges)
 * - Asphalt roads with lane markings + crosswalks + raised sidewalks
 * - 3 distinct multi-part buildings (Bakery Cafe w/ terrace, Metro Loft Tower, Clock Town Hall)
 * - Central Town Plaza Clock Fountain monument, flower planters & traffic signals
 * - Instanced trees and built-in street lamps
 */
export function buildLowPolyTown(
  _preset: EnvironmentPresetId,
  maxAnisotropy = 4,
): LowPolyTownHandles {
  const root = new THREE.Group();
  root.name = 'procedural_low_poly_town';

  const grassTex = createStudPlateTexture('#4f7c42', maxAnisotropy);
  grassTex.repeat.set(28, 28);
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.88,
    metalness: 0.0,
  });

  const sidewalkTex = createStudPlateTexture('#9ca3af', maxAnisotropy);
  sidewalkTex.repeat.set(12, 12);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.78,
    metalness: 0.04,
  });

  const roadTex = createRoadTexture(maxAnisotropy);
  roadTex.repeat.set(1, 7);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.82,
    metalness: 0.05,
  });

  const roadCrossTex = createRoadTexture(maxAnisotropy);
  roadCrossTex.repeat.set(1, 7);
  roadCrossTex.rotation = Math.PI / 2;
  roadCrossTex.center.set(0.5, 0.5);
  const roadCrossMat = new THREE.MeshStandardMaterial({
    map: roadCrossTex,
    roughness: 0.82,
    metalness: 0.05,
  });

  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    roughness: 0.7,
    metalness: 0.0,
  });

  const lampBulbMaterial = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#f59e0b',
    emissiveIntensity: 0.25,
    roughness: 0.2,
    metalness: 0.0,
  });

  const windowGlowMaterial = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#fde68a',
    emissiveIntensity: 0.25,
    roughness: 0.16,
    metalness: 0.3,
  });

  const addBoxTo = (
    parent: THREE.Group,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // 1. Extended Ground Plane (140x140 so horizon fog fades naturally)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  root.add(ground);

  // Outer perimeter low-poly hills
  const hillMat = new THREE.MeshStandardMaterial({
    color: '#3f6a37',
    roughness: 0.9,
    metalness: 0.0,
  });
  const hillPositions: Array<[number, number, number, number]> = [
    [-38, 3, -36, 14],
    [0, 4, -44, 18],
    [36, 3.5, -34, 15],
    [-42, 2.5, 10, 13],
    [42, 3, 14, 15],
    [-32, 3, 40, 16],
    [28, 3.5, 42, 17],
  ];
  for (const [hx, hy, hz, hr] of hillPositions) {
    const hill = new THREE.Mesh(new THREE.BoxGeometry(hr * 1.4, hy * 2, hr * 1.2), hillMat);
    hill.position.set(hx, hy - 0.1, hz);
    hill.rotation.y = (hx + hz) * 0.03;
    hill.receiveShadow = true;
    root.add(hill);
  }

  // 2. Roads (North-South boulevard & East-West avenue)
  const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.04, 68), roadMat);
  nsRoad.position.set(0, 0.02, 0);
  nsRoad.receiveShadow = true;
  root.add(nsRoad);

  const ewRoad = new THREE.Mesh(new THREE.BoxGeometry(68, 0.04, 7.2), roadCrossMat);
  ewRoad.position.set(0, 0.025, 6);
  ewRoad.receiveShadow = true;
  root.add(ewRoad);

  // Crosswalk stripes at central intersection
  for (let i = -2; i <= 2; i++) {
    const stripeN = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.015, 2.2), stripeMat);
    stripeN.position.set(i * 1.2, 0.048, 1.3);
    stripeN.receiveShadow = true;
    root.add(stripeN);

    const stripeS = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.015, 2.2), stripeMat);
    stripeS.position.set(i * 1.2, 0.048, 10.7);
    stripeS.receiveShadow = true;
    root.add(stripeS);
  }

  // 3. Sidewalk Blocks & Central Plaza Pad
  const addSidewalk = (w: number, d: number, x: number, z: number) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), sidewalkMat);
    pad.position.set(x, 0.06, z);
    pad.receiveShadow = true;
    root.add(pad);
  };
  addSidewalk(18, 16, -13.2, -6.2); // NW quadrant (Bakery Cafe)
  addSidewalk(18, 16, 13.2, -6.2); // NE quadrant (Town Hall + Plaza)
  addSidewalk(18, 16, -13.2, 18.2); // SW quadrant (Metro Tower)
  addSidewalk(18, 16, 13.2, 18.2); // SE quadrant (Park Green)

  // Central Plaza Paving behind intersection
  const plazaPad = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.14, 10.2), sidewalkMat);
  plazaPad.position.set(0, 0.07, -7.2);
  plazaPad.receiveShadow = true;
  root.add(plazaPad);

  // Reusable architectural materials
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#272b33',
    roughness: 0.5,
    metalness: 0.35,
  });
  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.55,
    metalness: 0.05,
  });
  const goldAccentMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.32,
    metalness: 0.55,
  });

  // =========================================================================
  // PLAZA MONUMENT: Tiered Water Fountain & Planters at (0, 0.14, -10.5)
  // =========================================================================
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(0, 0.14, -10.5);
  const stoneBasinMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.72,
    metalness: 0.05,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.18,
    roughness: 0.14,
    metalness: 0.25,
  });
  const basinOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 2.3, 0.42, 16),
    stoneBasinMat,
  );
  basinOuter.position.y = 0.21;
  basinOuter.castShadow = true;
  basinOuter.receiveShadow = true;
  fountainGroup.add(basinOuter);

  const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.08, 16), waterMat);
  waterDisc.position.y = 0.36;
  waterDisc.receiveShadow = true;
  fountainGroup.add(waterDisc);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 1.45, 12), stoneBasinMat);
  spire.position.y = 0.85;
  spire.castShadow = true;
  fountainGroup.add(spire);

  const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.45, 0.24, 12), stoneBasinMat);
  upperBowl.position.y = 1.45;
  upperBowl.castShadow = true;
  fountainGroup.add(upperBowl);

  const finial = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 0.32), goldAccentMat);
  finial.position.y = 1.8;
  finial.castShadow = true;
  fountainGroup.add(finial);
  root.add(fountainGroup);

  // Corner flower planters framing Town Plaza
  const planterSoilMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.9 });
  const flowerMats = [
    new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.6 }),
    new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.6 }),
  ];
  const planterSpots: Array<[number, number]> = [
    [-4.3, -3.4],
    [4.3, -3.4],
    [-4.3, -11.4],
    [4.3, -11.4],
  ];
  planterSpots.forEach(([px, pz], idx) => {
    const planter = new THREE.Group();
    planter.position.set(px, 0.14, pz);
    addBoxTo(planter, 1.1, 0.38, 1.1, 0, 0.19, 0, stoneBasinMat);
    addBoxTo(planter, 0.88, 0.06, 0.88, 0, 0.39, 0, planterSoilMat);
    addBoxTo(planter, 0.56, 0.22, 0.56, 0, 0.5, 0, hillMat);
    addBoxTo(planter, 0.22, 0.14, 0.22, -0.14, 0.64, 0.08, flowerMats[idx % 2]);
    addBoxTo(planter, 0.2, 0.14, 0.2, 0.16, 0.64, -0.1, flowerMats[(idx + 1) % 2]);
    root.add(planter);
  });

  // =========================================================================
  // BUILDING 1: Corner Brick Bakery & Cafe (NW Quadrant: x = -11.5, z = -9.5)
  // =========================================================================
  const bakeryGroup = new THREE.Group();
  bakeryGroup.position.set(-11.5, 0.12, -9.5);

  const brickMat = new THREE.MeshStandardMaterial({
    color: '#b4533c',
    roughness: 0.82,
    metalness: 0.02,
  });
  const roofSlateMat = new THREE.MeshStandardMaterial({
    color: '#3f4756',
    roughness: 0.72,
    metalness: 0.12,
  });
  const awningMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    roughness: 0.65,
    metalness: 0.0,
  });

  addBoxTo(bakeryGroup, 9.2, 0.4, 7.2, 0, 0.2, 0, darkTrimMat);
  addBoxTo(bakeryGroup, 8.8, 5.4, 6.8, 0, 3.1, 0, brickMat);
  addBoxTo(bakeryGroup, 9.4, 0.45, 7.4, 0, 5.95, 0, whiteTrimMat);
  addBoxTo(bakeryGroup, 8.2, 0.9, 6.2, 0, 6.6, 0, roofSlateMat);

  // Striped Awning + Shop Signboard over front facade (+Z)
  const awning = addBoxTo(bakeryGroup, 6.8, 0.28, 1.85, 0, 2.95, 4.12, awningMat);
  awning.rotation.x = 0.22;
  addBoxTo(bakeryGroup, 4.2, 0.65, 0.22, 0, 3.65, 3.55, darkTrimMat);
  addBoxTo(bakeryGroup, 3.8, 0.42, 0.25, 0, 3.65, 3.58, goldAccentMat);

  // Front door & storefront windows
  addBoxTo(bakeryGroup, 1.4, 2.3, 0.2, -1.6, 1.55, 3.42, darkTrimMat);
  addBoxTo(bakeryGroup, 1.0, 1.6, 0.22, -1.6, 1.75, 3.45, windowGlowMaterial);
  addBoxTo(bakeryGroup, 3.2, 1.6, 0.18, 1.6, 1.85, 3.42, windowGlowMaterial);
  addBoxTo(bakeryGroup, 3.5, 1.8, 0.12, 1.6, 1.85, 3.38, whiteTrimMat);

  // Cafe Corner A-frame menu board & terrace flower box
  addBoxTo(bakeryGroup, 0.72, 1.05, 0.12, 3.8, 0.55, 4.3, darkTrimMat);
  addBoxTo(bakeryGroup, 0.56, 0.72, 0.14, 3.8, 0.62, 4.3, whiteTrimMat);
  addBoxTo(bakeryGroup, 3.0, 0.42, 0.65, 1.6, 0.21, 4.15, darkTrimMat);
  addBoxTo(bakeryGroup, 2.7, 0.18, 0.45, 1.6, 0.48, 4.15, hillMat);

  // Upper floor windows
  for (const wx of [-2.4, 0, 2.4]) {
    addBoxTo(bakeryGroup, 1.5, 1.3, 0.16, wx, 4.35, 3.42, windowGlowMaterial);
    addBoxTo(bakeryGroup, 1.7, 0.16, 0.28, wx, 3.65, 3.48, whiteTrimMat);
  }
  root.add(bakeryGroup);

  // =========================================================================
  // BUILDING 2: Metro Studio Loft Tower (SW Quadrant: x = -13.5, z = 19)
  // =========================================================================
  const towerGroup = new THREE.Group();
  towerGroup.position.set(-13.5, 0.12, 19);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#525b6c',
    roughness: 0.72,
    metalness: 0.12,
  });
  const towerAccentMat = new THREE.MeshStandardMaterial({
    color: '#2563eb',
    roughness: 0.35,
    metalness: 0.28,
  });

  addBoxTo(towerGroup, 10.4, 0.5, 9.2, 0, 0.25, 0, darkTrimMat);
  addBoxTo(towerGroup, 9.8, 10.5, 8.6, 0, 5.75, 0, concreteMat);
  addBoxTo(towerGroup, 7.6, 2.6, 6.8, 0, 12.2, 0, concreteMat);
  addBoxTo(towerGroup, 10.2, 0.35, 9.0, 0, 11.0, 0, towerAccentMat);
  for (let floor = 0; floor < 3; floor++) {
    const fy = 2.6 + floor * 2.8;
    addBoxTo(towerGroup, 7.8, 1.4, 0.18, 0, fy, -4.32, windowGlowMaterial);
    addBoxTo(towerGroup, 0.18, 1.4, 6.6, 4.92, fy, 0, windowGlowMaterial);
  }
  addBoxTo(towerGroup, 1.4, 0.8, 1.4, -1.6, 13.9, 1.0, darkTrimMat);
  addBoxTo(towerGroup, 0.14, 2.4, 0.14, -1.6, 15.4, 1.0, whiteTrimMat);
  root.add(towerGroup);

  // =========================================================================
  // BUILDING 3: Clock Town Hall (NE Quadrant: x = 13.5, z = -9.5)
  // =========================================================================
  const hallGroup = new THREE.Group();
  hallGroup.position.set(13.5, 0.12, -9.5);

  const limestoneMat = new THREE.MeshStandardMaterial({
    color: '#d6cfc2',
    roughness: 0.78,
    metalness: 0.02,
  });
  const copperRoofMat = new THREE.MeshStandardMaterial({
    color: '#2d7a6e',
    roughness: 0.52,
    metalness: 0.25,
  });

  addBoxTo(hallGroup, 10.8, 0.55, 8.4, 0, 0.275, 0, darkTrimMat);
  addBoxTo(hallGroup, 10.0, 6.2, 7.4, 0, 3.65, 0, limestoneMat);
  for (const cx of [-3.4, -1.2, 1.2, 3.4]) {
    addBoxTo(hallGroup, 0.55, 4.2, 0.55, cx, 2.65, 4.1, whiteTrimMat);
  }
  addBoxTo(hallGroup, 8.4, 0.7, 1.6, 0, 5.05, 4.0, limestoneMat);
  addBoxTo(hallGroup, 3.4, 3.6, 3.4, 0, 8.55, 0.6, limestoneMat);
  addBoxTo(hallGroup, 3.8, 0.45, 3.8, 0, 10.55, 0.6, copperRoofMat);
  addBoxTo(hallGroup, 2.2, 1.4, 2.2, 0, 11.45, 0.6, copperRoofMat);

  // Clock face medallion + brass hands
  const clockRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 0.12, 16),
    goldAccentMat,
  );
  clockRim.rotation.x = Math.PI / 2;
  clockRim.position.set(0, 8.7, 2.31);
  hallGroup.add(clockRim);

  const clockDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.82, 0.16, 16),
    whiteTrimMat,
  );
  clockDisc.rotation.x = Math.PI / 2;
  clockDisc.position.set(0, 8.7, 2.35);
  hallGroup.add(clockDisc);

  addBoxTo(hallGroup, 0.08, 0.52, 0.06, 0, 8.92, 2.45, darkTrimMat); // minute hand
  addBoxTo(hallGroup, 0.36, 0.08, 0.06, 0.16, 8.7, 2.45, darkTrimMat); // hour hand

  for (const wx of [-3.1, 3.1]) {
    addBoxTo(hallGroup, 1.4, 2.2, 0.16, wx, 2.6, 3.72, windowGlowMaterial);
  }
  addBoxTo(hallGroup, 1.8, 2.6, 0.2, 0, 1.85, 3.72, darkTrimMat);
  root.add(hallGroup);

  // =========================================================================
  // 4. Main Street Traffic Signal Mast & Roadside Bollards
  // =========================================================================
  const signalGroup = new THREE.Group();
  signalGroup.position.set(-4.3, 0.12, 1.8);
  addBoxTo(signalGroup, 0.34, 0.2, 0.34, 0, 0.1, 0, darkTrimMat);
  addBoxTo(signalGroup, 0.18, 3.8, 0.18, 0, 2.0, 0, darkTrimMat);
  addBoxTo(signalGroup, 2.1, 0.18, 0.18, 1.0, 3.85, 0, darkTrimMat);
  addBoxTo(signalGroup, 0.42, 0.95, 0.32, 1.65, 3.5, 0, darkTrimMat);
  addBoxTo(
    signalGroup,
    0.22,
    0.2,
    0.08,
    1.65,
    3.78,
    0.17,
    new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 1.1 }),
  );
  addBoxTo(
    signalGroup,
    0.22,
    0.2,
    0.08,
    1.65,
    3.5,
    0.17,
    new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.3 }),
  );
  addBoxTo(
    signalGroup,
    0.22,
    0.2,
    0.08,
    1.65,
    3.22,
    0.17,
    new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#16a34a', emissiveIntensity: 0.9 }),
  );
  root.add(signalGroup);

  // =========================================================================
  // 5. Instanced Stylized Low-Poly Trees
  // =========================================================================
  const treeCoords: Array<[number, number]> = [
    [-20, -14],
    [-21, -2],
    [-6, -15],
    [6.5, -15],
    [20.5, -14],
    [21, -1],
    [-20.5, 12],
    [-21, 24],
    [7, 14],
    [13, 14],
    [19, 14],
    [9, 22],
    [17, 23],
    [21, 18],
    [-5.5, 23],
    [5.5, 25],
    [-16, -24],
    [16, -24],
    [-26, 6],
    [26, 6],
    [-26, -18],
    [26, -18],
    [-26, 22],
    [26, 22],
  ];

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.6, 7);
  trunkGeo.translate(0, 0.8, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#6b4423',
    roughness: 0.9,
    metalness: 0.0,
  });

  const canopyLowerGeo = new THREE.BoxGeometry(2.1, 1.5, 2.1);
  canopyLowerGeo.translate(0, 2.25, 0);
  const canopyUpperGeo = new THREE.BoxGeometry(1.45, 1.15, 1.45);
  canopyUpperGeo.translate(0, 3.45, 0);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.8,
    metalness: 0.0,
  });

  const count = treeCoords.length;
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const canopyLowerInst = new THREE.InstancedMesh(canopyLowerGeo, canopyMat, count);
  const canopyUpperInst = new THREE.InstancedMesh(canopyUpperGeo, canopyMat, count);

  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  canopyLowerInst.castShadow = true;
  canopyLowerInst.receiveShadow = true;
  canopyUpperInst.castShadow = true;
  canopyUpperInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const palette = ['#2f7d42', '#3a8f4e', '#286c39', '#459b56'];

  for (let i = 0; i < count; i++) {
    const [tx, tz] = treeCoords[i];
    const scaleFactor = 0.88 + ((i * 37) % 100) * 0.0026;
    dummy.position.set(tx, 0.02, tz);
    dummy.rotation.set(0, ((i * 53) % 360) * (Math.PI / 180), 0);
    dummy.scale.set(scaleFactor, scaleFactor, scaleFactor);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(i, dummy.matrix);
    canopyLowerInst.setMatrixAt(i, dummy.matrix);
    canopyUpperInst.setMatrixAt(i, dummy.matrix);

    tint.set(palette[i % palette.length]);
    canopyLowerInst.setColorAt(i, tint);
    tint.offsetHSL(0, 0, 0.05);
    canopyUpperInst.setColorAt(i, tint);
  }

  trunkInst.instanceMatrix.needsUpdate = true;
  canopyLowerInst.instanceMatrix.needsUpdate = true;
  canopyUpperInst.instanceMatrix.needsUpdate = true;
  if (canopyLowerInst.instanceColor) canopyLowerInst.instanceColor.needsUpdate = true;
  if (canopyUpperInst.instanceColor) canopyUpperInst.instanceColor.needsUpdate = true;

  trunkInst.computeBoundingSphere();
  canopyLowerInst.computeBoundingSphere();
  canopyUpperInst.computeBoundingSphere();

  root.add(trunkInst, canopyLowerInst, canopyUpperInst);

  // =========================================================================
  // 6. Built-in Streetlights along the boulevard
  // =========================================================================
  const lampPostCoords: Array<[number, number, number]> = [
    [-4.6, -2.5, 0],
    [4.6, -2.5, Math.PI],
    [-4.6, 12.5, 0],
    [4.6, 12.5, Math.PI],
  ];
  const lampPointLights: THREE.PointLight[] = [];

  for (const [lx, lz, lrot] of lampPostCoords) {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0.12, lz);
    lamp.rotation.y = lrot;

    addBoxTo(lamp, 0.42, 0.24, 0.42, 0, 0.12, 0, darkTrimMat);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.6, 8), darkTrimMat);
    pole.position.set(0, 1.9, 0);
    pole.castShadow = true;
    lamp.add(pole);
    addBoxTo(lamp, 0.9, 0.12, 0.14, 0.36, 3.65, 0, darkTrimMat);
    addBoxTo(lamp, 0.34, 0.16, 0.26, 0.68, 3.53, 0, lampBulbMaterial);

    const ptLight = new THREE.PointLight('#fbbf24', 0, 14, 1.8);
    ptLight.position.set(0.68, 3.35, 0);
    lamp.add(ptLight);
    lampPointLights.push(ptLight);

    root.add(lamp);
  }

  return {
    root,
    lampBulbMaterial,
    windowGlowMaterial,
    lampPointLights,
    setLampAndWindowEmissive(lampIntensity: number, windowIntensity: number) {
      lampBulbMaterial.emissiveIntensity = lampIntensity;
      windowGlowMaterial.emissiveIntensity = windowIntensity;
      const pointStrength = lampIntensity > 1 ? (lampIntensity - 0.8) * 3.2 : 0;
      for (const l of lampPointLights) {
        l.intensity = pointStrength;
      }
    },
  };
}
