import * as THREE from 'three';
import type {
  CharacterAccessory,
  CharacterAppearance,
  CharacterBodyBuild,
  FaceExpression,
  HairStyle,
} from '@/src/types/studio';
import {
  createContactShadowTexture,
  getFinishPbrParams,
} from '@/src/engines/scene/materials';

export interface CharacterRigHandles {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  hairGroup: THREE.Group;
  headAccessoryGroup: THREE.Group;
  torsoAccessoryGroup: THREE.Group;
  facePlane: THREE.Mesh;
  materials: {
    skin: THREE.MeshStandardMaterial;
    shirt: THREE.MeshStandardMaterial;
    pants: THREE.MeshStandardMaterial;
    hair: THREE.MeshStandardMaterial;
    shoe: THREE.MeshStandardMaterial;
    accent: THREE.MeshStandardMaterial;
    face: THREE.MeshStandardMaterial;
  };
  currentExpression: FaceExpression;
  currentHairStyle: HairStyle;
  currentAccessory: CharacterAccessory;
  currentBodyBuild: CharacterBodyBuild;
  mouthOpenAmount: number;
  setExpression: (expr: FaceExpression, mouthOpen?: number) => void;
  updateAppearance: (appearance: CharacterAppearance) => void;
}

function getBuildScale(build: CharacterBodyBuild = 'standard'): [number, number, number] {
  switch (build) {
    case 'tall':
      return [0.96, 1.09, 0.96];
    case 'compact':
      return [1.04, 0.9, 1.04];
    case 'athletic':
      return [1.08, 1.02, 1.06];
    case 'standard':
    default:
      return [1, 1, 1];
  }
}

function resolveAccentHex(appearance: CharacterAppearance): string {
  if (appearance.accentColor && /^#[0-9a-fA-F]{3,8}$/.test(appearance.accentColor)) {
    return appearance.accentColor;
  }
  return `#${new THREE.Color(appearance.shirtColor).offsetHSL(0, 0, -0.14).getHexString()}`;
}

function drawFaceCanvas(
  canvas: HTMLCanvasElement,
  expression: FaceExpression,
  mouthOpen = 0,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle warm cheek blush on happy / excited / worried
  if (expression === 'happy' || expression === 'excited') {
    ctx.fillStyle = 'rgba(244, 114, 128, 0.32)';
    ctx.beginPath();
    ctx.ellipse(w * 0.24, h * 0.56, 8, 4.5, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.76, h * 0.56, 8, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyes
  ctx.fillStyle = '#18181b';
  if (expression === 'surprised' || expression === 'excited') {
    const r = expression === 'excited' ? 8 : 7.5;
    ctx.beginPath();
    ctx.arc(w * 0.34, h * 0.43, r, 0, Math.PI * 2);
    ctx.arc(w * 0.66, h * 0.43, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w * 0.315, h * 0.395, 2.8, 0, Math.PI * 2);
    ctx.arc(w * 0.635, h * 0.395, 2.8, 0, Math.PI * 2);
    ctx.fill();

    if (expression === 'excited') {
      ctx.beginPath();
      ctx.arc(w * 0.36, h * 0.46, 1.4, 0, Math.PI * 2);
      ctx.arc(w * 0.68, h * 0.46, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.ellipse(w * 0.34, h * 0.44, 5.8, 7.6, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.66, h * 0.44, 5.8, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w * 0.32, h * 0.405, 2.2, 0, Math.PI * 2);
    ctx.arc(w * 0.64, h * 0.405, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (expression === 'determined') {
    ctx.moveTo(w * 0.23, h * 0.29);
    ctx.lineTo(w * 0.42, h * 0.345);
    ctx.moveTo(w * 0.77, h * 0.29);
    ctx.lineTo(w * 0.58, h * 0.345);
  } else if (expression === 'worried') {
    ctx.moveTo(w * 0.24, h * 0.34);
    ctx.lineTo(w * 0.41, h * 0.28);
    ctx.moveTo(w * 0.76, h * 0.34);
    ctx.lineTo(w * 0.59, h * 0.28);
  } else if (expression === 'surprised' || expression === 'excited') {
    ctx.moveTo(w * 0.25, h * 0.27);
    ctx.quadraticCurveTo(w * 0.34, h * 0.21, w * 0.42, h * 0.27);
    ctx.moveTo(w * 0.58, h * 0.27);
    ctx.quadraticCurveTo(w * 0.66, h * 0.21, w * 0.75, h * 0.27);
  } else if (expression === 'happy') {
    ctx.moveTo(w * 0.25, h * 0.31);
    ctx.quadraticCurveTo(w * 0.34, h * 0.27, w * 0.42, h * 0.31);
    ctx.moveTo(w * 0.58, h * 0.31);
    ctx.quadraticCurveTo(w * 0.66, h * 0.27, w * 0.75, h * 0.31);
  } else {
    ctx.moveTo(w * 0.26, h * 0.31);
    ctx.lineTo(w * 0.41, h * 0.31);
    ctx.moveTo(w * 0.59, h * 0.31);
    ctx.lineTo(w * 0.74, h * 0.31);
  }
  ctx.stroke();

  // Mouth (modulated by mouthOpen during talking)
  ctx.fillStyle = '#271316';
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 4;
  if (mouthOpen > 0.14) {
    const openH = 4 + mouthOpen * 9.5;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.68, 12.5, openH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tiny tongue hint when open wide
    if (mouthOpen > 0.45) {
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.68 + openH * 0.42, 7, openH * 0.35, 0, 0, Math.PI);
      ctx.fill();
    }
  } else if (expression === 'excited') {
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.61, 15, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'happy') {
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.62, 14, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (expression === 'surprised') {
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.69, 7.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'worried') {
    ctx.beginPath();
    ctx.moveTo(w * 0.38, h * 0.71);
    ctx.quadraticCurveTo(w * 0.45, h * 0.65, w * 0.5, h * 0.69);
    ctx.quadraticCurveTo(w * 0.55, h * 0.73, w * 0.62, h * 0.68);
    ctx.stroke();
  } else if (expression === 'determined') {
    ctx.beginPath();
    ctx.moveTo(w * 0.39, h * 0.68);
    ctx.lineTo(w * 0.61, h * 0.65);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(w * 0.4, h * 0.68);
    ctx.quadraticCurveTo(w * 0.5, h * 0.72, w * 0.6, h * 0.68);
    ctx.stroke();
  }
}

function clearGroup(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        mesh.geometry.dispose();
      }
    });
  }
}

function populateHairGroup(
  hairGroup: THREE.Group,
  style: HairStyle,
  hairMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
): void {
  clearGroup(hairGroup);

  const addPart = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material = hairMat,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    hairGroup.add(mesh);
    return mesh;
  };

  switch (style) {
    case 'bob_cut': {
      addPart(0.54, 0.14, 0.54, 0, 0.25, 0);
      addPart(0.54, 0.38, 0.12, 0, 0.02, -0.22);
      addPart(0.08, 0.34, 0.44, -0.25, 0.02, -0.02);
      addPart(0.08, 0.34, 0.44, 0.25, 0.02, -0.02);
      addPart(0.32, 0.08, 0.08, 0.08, 0.19, 0.24);
      break;
    }
    case 'ponytail': {
      addPart(0.54, 0.14, 0.54, 0, 0.25, 0);
      addPart(0.52, 0.26, 0.11, 0, 0.09, -0.22);
      addPart(0.24, 0.08, 0.09, -0.11, 0.21, 0.23);
      addPart(0.08, 0.22, 0.26, -0.24, 0.11, -0.06);
      addPart(0.08, 0.22, 0.26, 0.24, 0.11, -0.06);
      // Hair tie + high ponytail tail
      addPart(0.14, 0.11, 0.12, 0, 0.19, -0.28, accentMat);
      const tail = addPart(0.18, 0.36, 0.16, 0, 0.04, -0.36);
      tail.rotation.x = 0.24;
      break;
    }
    case 'beanie': {
      addPart(0.55, 0.11, 0.55, 0, 0.2, 0, accentMat);
      addPart(0.51, 0.18, 0.51, 0, 0.31, 0, hairMat);
      addPart(0.15, 0.12, 0.15, 0, 0.43, 0, accentMat); // pom-pom
      addPart(0.48, 0.14, 0.08, 0, 0.07, -0.23);
      break;
    }
    case 'cap': {
      addPart(0.54, 0.16, 0.54, 0, 0.23, 0, accentMat);
      addPart(0.52, 0.05, 0.24, 0, 0.16, 0.29, accentMat);
      addPart(0.12, 0.05, 0.06, 0, 0.32, 0, hairMat);
      addPart(0.46, 0.12, 0.08, 0, 0.08, -0.23);
      break;
    }
    case 'spiky': {
      addPart(0.52, 0.12, 0.52, 0, 0.24, 0);
      addPart(0.14, 0.18, 0.14, -0.14, 0.34, 0.08);
      addPart(0.16, 0.22, 0.16, 0.04, 0.36, 0.04);
      addPart(0.14, 0.16, 0.14, 0.16, 0.33, -0.06);
      addPart(0.5, 0.24, 0.1, 0, 0.1, -0.22);
      break;
    }
    case 'side_part': {
      addPart(0.54, 0.14, 0.54, 0, 0.24, 0);
      addPart(0.28, 0.1, 0.14, -0.1, 0.28, 0.14);
      addPart(0.52, 0.28, 0.1, 0, 0.08, -0.22);
      addPart(0.08, 0.18, 0.26, -0.24, 0.12, -0.06);
      addPart(0.08, 0.18, 0.26, 0.24, 0.12, -0.06);
      break;
    }
    case 'block_short':
    default: {
      addPart(0.52, 0.13, 0.52, 0, 0.24, 0);
      addPart(0.52, 0.26, 0.1, 0, 0.09, -0.22);
      addPart(0.08, 0.16, 0.22, -0.23, 0.14, -0.08);
      addPart(0.08, 0.16, 0.22, 0.23, 0.14, -0.08);
      break;
    }
  }
}

function populateAccessoryGroups(
  headAccessoryGroup: THREE.Group,
  torsoAccessoryGroup: THREE.Group,
  accessory: CharacterAccessory,
  accentMat: THREE.MeshStandardMaterial,
  shirtMat: THREE.MeshStandardMaterial,
  pantsMat: THREE.MeshStandardMaterial,
): void {
  clearGroup(headAccessoryGroup);
  clearGroup(torsoAccessoryGroup);

  const darkFrameMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.32,
    metalness: 0.45,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#6d3f22',
    roughness: 0.72,
    metalness: 0.05,
  });
  const linenMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.8,
    metalness: 0.0,
  });

  const addMesh = (
    target: THREE.Group,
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
    target.add(m);
    return m;
  };

  switch (accessory) {
    case 'backpack': {
      addMesh(torsoAccessoryGroup, 0.48, 0.52, 0.22, 0, 0.36, -0.28, accentMat);
      addMesh(torsoAccessoryGroup, 0.5, 0.14, 0.24, 0, 0.54, -0.29, leatherMat);
      addMesh(torsoAccessoryGroup, 0.36, 0.2, 0.06, 0, 0.25, -0.4, leatherMat);
      // Shoulder straps wrapping torso
      addMesh(torsoAccessoryGroup, 0.08, 0.56, 0.38, -0.18, 0.38, 0, leatherMat);
      addMesh(torsoAccessoryGroup, 0.08, 0.56, 0.38, 0.18, 0.38, 0, leatherMat);
      break;
    }
    case 'glasses': {
      // Positioned in headGroup local coordinates (face is at y=0.28, z=0.244)
      addMesh(headAccessoryGroup, 0.16, 0.11, 0.03, -0.105, 0.31, 0.255, darkFrameMat);
      addMesh(headAccessoryGroup, 0.16, 0.11, 0.03, 0.105, 0.31, 0.255, darkFrameMat);
      addMesh(headAccessoryGroup, 0.07, 0.025, 0.03, 0, 0.32, 0.255, darkFrameMat);
      addMesh(headAccessoryGroup, 0.025, 0.025, 0.26, -0.245, 0.31, 0.12, darkFrameMat);
      addMesh(headAccessoryGroup, 0.025, 0.025, 0.26, 0.245, 0.31, 0.12, darkFrameMat);
      break;
    }
    case 'vest': {
      addMesh(torsoAccessoryGroup, 0.26, 0.64, 0.38, -0.18, 0.34, 0.01, accentMat);
      addMesh(torsoAccessoryGroup, 0.26, 0.64, 0.38, 0.18, 0.34, 0.01, accentMat);
      addMesh(torsoAccessoryGroup, 0.12, 0.08, 0.03, -0.15, 0.48, 0.205, linenMat); // badge
      addMesh(torsoAccessoryGroup, 0.64, 0.07, 0.38, 0, 0.22, 0.01, darkFrameMat);
      break;
    }
    case 'apron': {
      addMesh(torsoAccessoryGroup, 0.52, 0.56, 0.04, 0, 0.26, 0.19, linenMat);
      addMesh(torsoAccessoryGroup, 0.36, 0.22, 0.04, 0, 0.56, 0.19, linenMat);
      addMesh(torsoAccessoryGroup, 0.64, 0.05, 0.38, 0, 0.28, 0, accentMat); // apron waist band
      addMesh(torsoAccessoryGroup, 0.28, 0.16, 0.03, 0, 0.18, 0.215, accentMat); // pocket
      break;
    }
    case 'scarf': {
      addMesh(torsoAccessoryGroup, 0.54, 0.14, 0.44, 0, 0.67, 0.02, accentMat);
      const tail = addMesh(torsoAccessoryGroup, 0.17, 0.38, 0.06, 0.14, 0.46, 0.21, accentMat);
      tail.rotation.z = -0.1;
      break;
    }
    case 'headphones': {
      addMesh(headAccessoryGroup, 0.56, 0.06, 0.1, 0, 0.54, 0, darkFrameMat);
      addMesh(headAccessoryGroup, 0.08, 0.22, 0.18, -0.27, 0.29, 0, accentMat);
      addMesh(headAccessoryGroup, 0.08, 0.22, 0.18, 0.27, 0.29, 0, accentMat);
      addMesh(headAccessoryGroup, 0.05, 0.25, 0.08, -0.26, 0.43, 0, darkFrameMat);
      addMesh(headAccessoryGroup, 0.05, 0.25, 0.08, 0.26, 0.43, 0, darkFrameMat);
      break;
    }
    case 'satchel': {
      const strap = addMesh(torsoAccessoryGroup, 0.08, 0.78, 0.38, 0, 0.34, 0, leatherMat);
      strap.rotation.z = 0.42;
      addMesh(torsoAccessoryGroup, 0.18, 0.3, 0.32, 0.34, 0.08, 0.02, accentMat);
      addMesh(torsoAccessoryGroup, 0.2, 0.1, 0.33, 0.34, 0.18, 0.02, leatherMat);
      break;
    }
    case 'none':
    default: {
      // Subtle jacket lapel/pocket keeps standard outfit crisp
      const pocket = addMesh(torsoAccessoryGroup, 0.14, 0.13, 0.03, 0.15, 0.46, 0.18, shirtMat);
      pocket.scale.setScalar(0.95);
      void pantsMat;
      break;
    }
  }
}

export function buildBlockCharacterRig(
  instanceId: string,
  appearance: CharacterAppearance,
): CharacterRigHandles {
  const root = new THREE.Group();
  root.name = `character_${instanceId}`;
  root.userData.instanceId = instanceId;
  root.userData.entityKind = 'character';

  const pbr = getFinishPbrParams(appearance.materialFinish);
  const accentHex = resolveAccentHex(appearance);

  const skinMat = new THREE.MeshStandardMaterial({
    color: appearance.skinColor,
    roughness: 0.62,
    metalness: 0.02,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: appearance.shirtColor,
    roughness: pbr.roughness,
    metalness: pbr.metalness,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: appearance.pantsColor,
    roughness: Math.min(0.95, pbr.roughness + 0.12),
    metalness: pbr.metalness * 0.5,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: appearance.hairColor,
    roughness: 0.72,
    metalness: 0.03,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: appearance.shoeColor,
    roughness: 0.55,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: Math.max(0.22, pbr.roughness - 0.08),
    metalness: pbr.metalness,
  });

  // Procedural face texture
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 128;
  faceCanvas.height = 128;
  drawFaceCanvas(faceCanvas, appearance.faceExpression, 0);
  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTexture,
    transparent: true,
    roughness: 0.5,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // Contact shadow disc grounded at y = 0.012
  const shadowGeo = new THREE.PlaneGeometry(1.18, 1.18);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.012;
  root.add(contactShadow);

  const initialBuild: CharacterBodyBuild = appearance.bodyBuild ?? 'standard';
  const [bsx, bsy, bsz] = getBuildScale(initialBuild);

  // Hips / pelvis pivot (y = 0.72 * bsy so shoes rest cleanly on ground y = 0)
  const hips = new THREE.Group();
  hips.position.set(0, 0.72 * bsy, 0);
  hips.scale.set(bsx, bsy, bsz);
  root.add(hips);

  // Belt + subtle buckle
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, 0.36), accentMat);
  belt.position.set(0, 0.04, 0);
  belt.castShadow = true;
  belt.receiveShadow = true;
  hips.add(belt);

  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.09, 0.04),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.6 }),
  );
  buckle.position.set(0, 0.04, 0.185);
  hips.add(buckle);

  // Torso group
  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  hips.add(torso);

  const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.34), shirtMat);
  torsoMesh.position.set(0, 0.34, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // Collar / neckline detail
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.36), accentMat);
  collar.position.set(0, 0.66, 0);
  collar.castShadow = true;
  torso.add(collar);

  const torsoAccessoryGroup = new THREE.Group();
  torso.add(torsoAccessoryGroup);

  // Head pivot at top of torso
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0);
  torso.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.1, 10), skinMat);
  neck.position.set(0, 0.03, 0);
  headGroup.add(neck);

  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.48), skinMat);
  headMesh.position.set(0, 0.28, 0);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Subtle sculpted ears
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.08), skinMat);
  earL.position.set(-0.255, 0.27, 0);
  const earR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.08), skinMat);
  earR.position.set(0.255, 0.27, 0);
  headGroup.add(earL, earR);

  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), faceMat);
  facePlane.position.set(0, 0.28, 0.244);
  headGroup.add(facePlane);

  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, 0.28, 0);
  headGroup.add(hairGroup);
  populateHairGroup(hairGroup, appearance.hairStyle, hairMat, accentMat);

  const headAccessoryGroup = new THREE.Group();
  headGroup.add(headAccessoryGroup);

  const initialAccessory: CharacterAccessory = appearance.accessory ?? 'none';
  populateAccessoryGroups(
    headAccessoryGroup,
    torsoAccessoryGroup,
    initialAccessory,
    accentMat,
    shirtMat,
    pantsMat,
  );

  // Arms (pivoted at shoulder height y = 0.62 in torso space)
  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.44, 0.62, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.26), shirtMat);
    sleeve.position.set(0, -0.16, 0);
    sleeve.castShadow = true;
    sleeve.receiveShadow = true;
    pivot.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.22, 0.23), skinMat);
    forearm.position.set(0, -0.43, 0);
    forearm.castShadow = true;
    forearm.receiveShadow = true;
    pivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.2), skinMat);
    hand.position.set(0, -0.59, 0.02);
    hand.castShadow = true;
    pivot.add(hand);

    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.27), accentMat);
    cuff.position.set(0, -0.33, 0);
    pivot.add(cuff);

    torso.add(pivot);
    return pivot;
  };

  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);

  // Legs (pivoted at hip level y = 0.72 in hips space)
  const soleMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.75,
    metalness: 0.04,
  });

  const buildLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.16, 0, 0);

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.56, 0.28), pantsMat);
    leg.position.set(0, -0.28, 0);
    leg.castShadow = true;
    leg.receiveShadow = true;
    pivot.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.34), shoeMat);
    shoe.position.set(0, -0.625, 0.03);
    shoe.castShadow = true;
    shoe.receiveShadow = true;
    pivot.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.04, 0.36), soleMat);
    sole.position.set(0, -0.7, 0.03);
    sole.receiveShadow = true;
    pivot.add(sole);

    hips.add(pivot);
    return pivot;
  };

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);

  const tagChildren = () => {
    root.traverse((child) => {
      child.userData.instanceId = instanceId;
      child.userData.entityKind = 'character';
    });
  };
  tagChildren();

  const handles: CharacterRigHandles = {
    root,
    hips,
    torso,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    hairGroup,
    headAccessoryGroup,
    torsoAccessoryGroup,
    facePlane,
    materials: {
      skin: skinMat,
      shirt: shirtMat,
      pants: pantsMat,
      hair: hairMat,
      shoe: shoeMat,
      accent: accentMat,
      face: faceMat,
    },
    currentExpression: appearance.faceExpression,
    currentHairStyle: appearance.hairStyle,
    currentAccessory: initialAccessory,
    currentBodyBuild: initialBuild,
    mouthOpenAmount: 0,
    setExpression(expr: FaceExpression, mouthOpen = 0) {
      const quantizedMouth = Math.round(mouthOpen * 6) / 6;
      if (
        handles.currentExpression === expr &&
        Math.abs(handles.mouthOpenAmount - quantizedMouth) < 0.05
      ) {
        return;
      }
      handles.currentExpression = expr;
      handles.mouthOpenAmount = quantizedMouth;
      drawFaceCanvas(faceCanvas, expr, quantizedMouth);
      faceTexture.needsUpdate = true;
    },
    updateAppearance(next: CharacterAppearance) {
      const nextPbr = getFinishPbrParams(next.materialFinish);
      skinMat.color.set(next.skinColor);
      shirtMat.color.set(next.shirtColor);
      shirtMat.roughness = nextPbr.roughness;
      shirtMat.metalness = nextPbr.metalness;

      pantsMat.color.set(next.pantsColor);
      pantsMat.roughness = Math.min(0.95, nextPbr.roughness + 0.12);
      pantsMat.metalness = nextPbr.metalness * 0.5;

      hairMat.color.set(next.hairColor);
      shoeMat.color.set(next.shoeColor);

      accentMat.color.set(resolveAccentHex(next));
      accentMat.roughness = Math.max(0.22, nextPbr.roughness - 0.08);
      accentMat.metalness = nextPbr.metalness;

      const nextBuild: CharacterBodyBuild = next.bodyBuild ?? 'standard';
      if (handles.currentBodyBuild !== nextBuild) {
        handles.currentBodyBuild = nextBuild;
        const [nx, ny, nz] = getBuildScale(nextBuild);
        hips.scale.set(nx, ny, nz);
        hips.position.y = 0.72 * ny;
      }

      if (handles.currentHairStyle !== next.hairStyle) {
        handles.currentHairStyle = next.hairStyle;
        populateHairGroup(hairGroup, next.hairStyle, hairMat, accentMat);
        tagChildren();
      }

      const nextAcc: CharacterAccessory = next.accessory ?? 'none';
      if (handles.currentAccessory !== nextAcc) {
        handles.currentAccessory = nextAcc;
        populateAccessoryGroups(
          headAccessoryGroup,
          torsoAccessoryGroup,
          nextAcc,
          accentMat,
          shirtMat,
          pantsMat,
        );
        tagChildren();
      }

      if (handles.currentExpression !== next.faceExpression) {
        handles.setExpression(next.faceExpression, handles.mouthOpenAmount);
      }
    },
  };

  return handles;
}
