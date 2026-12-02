import * as THREE from 'three';
import type { PropKind } from '@/src/types/studio';

export const PROP_CATALOG: Array<{
  kind: PropKind;
  label: string;
  defaultColor: string;
}> = [
  { kind: 'bench', label: 'Park Bench', defaultColor: '#8b5a2b' },
  { kind: 'crate', label: 'Supply Crate', defaultColor: '#b47b44' },
  { kind: 'hydrant', label: 'Fire Hydrant', defaultColor: '#dc2626' },
  { kind: 'lamppost', label: 'Street Lamp', defaultColor: '#334155' },
  { kind: 'compact_car', label: 'Block Sedan', defaultColor: '#3b82f6' },
  { kind: 'cafe_table', label: 'Cafe Table', defaultColor: '#e2e8f0' },
  { kind: 'trash_bin', label: 'Street Bin', defaultColor: '#475569' },
  { kind: 'mystery_parcel', label: 'Mystery Parcel', defaultColor: '#c28550' },
  { kind: 'blueprint_scroll', label: 'Town Blueprint', defaultColor: '#2563eb' },
  { kind: 'coffee_cup', label: 'Espresso Cup', defaultColor: '#f8fafc' },
];

export function buildPropMeshGroup(
  instanceId: string,
  kind: PropKind,
  colorHex: string,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `prop_${instanceId}`;
  group.userData.instanceId = instanceId;
  group.userData.entityKind = 'prop';

  const primaryMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: kind === 'compact_car' ? 0.28 : 0.62,
    metalness: kind === 'compact_car' || kind === 'lamppost' ? 0.45 : 0.08,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.45,
    metalness: 0.65,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.35,
    metalness: 0.4,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material = primaryMat,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  switch (kind) {
    case 'bench': {
      addBox(1.8, 0.08, 0.24, 0, 0.45, 0.13, primaryMat); // front slat
      addBox(1.8, 0.08, 0.24, 0, 0.45, -0.14, primaryMat); // rear slat
      addBox(1.8, 0.16, 0.07, 0, 0.66, -0.24, primaryMat); // lower backrest
      addBox(1.8, 0.16, 0.07, 0, 0.85, -0.24, primaryMat); // upper backrest
      addBox(0.1, 0.45, 0.52, -0.76, 0.225, 0, darkMetalMat);
      addBox(0.1, 0.45, 0.52, 0.76, 0.225, 0, darkMetalMat);
      addBox(0.08, 0.18, 0.52, -0.82, 0.54, 0, darkMetalMat); // armrests
      addBox(0.08, 0.18, 0.52, 0.82, 0.54, 0, darkMetalMat);
      break;
    }
    case 'crate': {
      addBox(0.95, 0.95, 0.95, 0, 0.475, 0, primaryMat);
      addBox(1.0, 0.12, 1.0, 0, 0.9, 0, darkMetalMat);
      addBox(1.0, 0.12, 1.0, 0, 0.06, 0, darkMetalMat);
      const brace = addBox(0.12, 1.05, 0.98, 0, 0.475, 0, trimMat);
      brace.rotation.z = 0.78;
      break;
    }
    case 'hydrant': {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 10), primaryMat);
      body.position.set(0, 0.35, 0);
      body.castShadow = true;
      group.add(body);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.16, 10), trimMat);
      cap.position.set(0, 0.76, 0);
      cap.castShadow = true;
      group.add(cap);
      addBox(0.46, 0.12, 0.12, 0, 0.52, 0, trimMat);
      break;
    }
    case 'lamppost': {
      addBox(0.4, 0.22, 0.4, 0, 0.11, 0, darkMetalMat);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.6, 8), primaryMat);
      pole.position.set(0, 1.9, 0);
      pole.castShadow = true;
      group.add(pole);
      addBox(0.85, 0.12, 0.14, 0.34, 3.65, 0, darkMetalMat);
      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#f59e0b',
        emissiveIntensity: 1.4,
        roughness: 0.2,
      });
      addBox(0.32, 0.16, 0.24, 0.65, 3.54, 0, bulbMat);
      break;
    }
    case 'compact_car': {
      addBox(1.85, 0.55, 3.6, 0, 0.52, 0, primaryMat);
      addBox(1.6, 0.55, 1.85, 0, 1.07, -0.15, primaryMat);
      const glassMat = new THREE.MeshStandardMaterial({
        color: '#93c5fd',
        roughness: 0.1,
        metalness: 0.2,
      });
      addBox(1.64, 0.38, 1.55, 0, 1.08, -0.15, glassMat);
      addBox(1.88, 0.18, 0.22, 0, 0.34, 1.75, trimMat);
      addBox(1.88, 0.18, 0.22, 0, 0.34, -1.75, trimMat);
      const headlightMat = new THREE.MeshStandardMaterial({
        color: '#fef9c3',
        emissive: '#fde047',
        emissiveIntensity: 0.7,
        roughness: 0.2,
      });
      const taillightMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#dc2626',
        emissiveIntensity: 0.6,
        roughness: 0.25,
      });
      addBox(0.3, 0.14, 0.08, -0.62, 0.56, 1.81, headlightMat);
      addBox(0.3, 0.14, 0.08, 0.62, 0.56, 1.81, headlightMat);
      addBox(0.3, 0.14, 0.08, -0.62, 0.56, -1.81, taillightMat);
      addBox(0.3, 0.14, 0.08, 0.62, 0.56, -1.81, taillightMat);

      const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      const wheelPositions: Array<[number, number, number]> = [
        [-0.9, 0.34, 1.05],
        [0.9, 0.34, 1.05],
        [-0.9, 0.34, -1.05],
        [0.9, 0.34, -1.05],
      ];
      for (const [wx, wy, wz] of wheelPositions) {
        const w = new THREE.Mesh(wheelGeo, darkMetalMat);
        w.position.set(wx, wy, wz);
        w.castShadow = true;
        group.add(w);
      }
      break;
    }
    case 'cafe_table': {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 12), primaryMat);
      top.position.set(0, 0.78, 0);
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.74, 8), darkMetalMat);
      stem.position.set(0, 0.39, 0);
      stem.castShadow = true;
      group.add(stem);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.38, 0.06, 10), darkMetalMat);
      base.position.set(0, 0.03, 0);
      group.add(base);
      // Small ceramic mug accent on table
      const mugMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35 });
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.14, 10), mugMat);
      mug.position.set(0.18, 0.89, 0.12);
      mug.castShadow = true;
      group.add(mug);
      break;
    }
    case 'mystery_parcel': {
      const ribbonMat = new THREE.MeshStandardMaterial({
        color: '#e11d48',
        roughness: 0.4,
        metalness: 0.1,
      });
      const sealMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.25,
        roughness: 0.3,
        metalness: 0.45,
      });
      addBox(0.66, 0.46, 0.56, 0, 0.23, 0, primaryMat);
      addBox(0.69, 0.48, 0.1, 0, 0.235, 0, ribbonMat);
      addBox(0.1, 0.48, 0.59, 0, 0.235, 0, ribbonMat);
      addBox(0.2, 0.08, 0.2, 0, 0.5, 0, sealMat); // golden wax crest on top
      addBox(0.24, 0.02, 0.16, 0.16, 0.465, 0.14, trimMat); // address label
      break;
    }
    case 'blueprint_scroll': {
      const paperMat = new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        roughness: 0.65,
        metalness: 0.02,
      });
      const pedMat = new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.55,
        metalness: 0.25,
      });
      // Compact display stand + unrolled architectural scroll
      addBox(0.86, 0.08, 0.56, 0, 0.04, 0, pedMat);
      addBox(0.76, 0.03, 0.46, 0, 0.095, 0, primaryMat);
      addBox(0.68, 0.02, 0.38, 0, 0.115, 0, paperMat);
      const rollGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.52, 12);
      rollGeo.rotateX(Math.PI / 2);
      const roll = new THREE.Mesh(rollGeo, primaryMat);
      roll.position.set(-0.32, 0.16, 0);
      roll.castShadow = true;
      group.add(roll);
      break;
    }
    case 'coffee_cup': {
      const sleeveMat = new THREE.MeshStandardMaterial({
        color: '#b45309',
        roughness: 0.78,
        metalness: 0.0,
      });
      const lidMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.4,
        metalness: 0.1,
      });
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.38, 12), primaryMat);
      cup.position.set(0, 0.19, 0);
      cup.castShadow = true;
      group.add(cup);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.135, 0.16, 12), sleeveMat);
      sleeve.position.set(0, 0.2, 0);
      group.add(sleeve);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.06, 12), lidMat);
      lid.position.set(0, 0.4, 0);
      lid.castShadow = true;
      group.add(lid);
      break;
    }
    case 'trash_bin':
    default: {
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.75, 10), primaryMat);
      bin.position.set(0, 0.375, 0);
      bin.castShadow = true;
      bin.receiveShadow = true;
      group.add(bin);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 10), darkMetalMat);
      lid.position.set(0, 0.78, 0);
      lid.castShadow = true;
      group.add(lid);
      break;
    }
  }

  group.traverse((child) => {
    child.userData.instanceId = instanceId;
    child.userData.entityKind = 'prop';
  });

  return group;
}
