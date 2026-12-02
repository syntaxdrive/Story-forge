import * as THREE from 'three';
import type { LightingMoodId } from '@/src/types/studio';
import { LIGHTING_MOODS } from '@/src/assets/environments/environmentPresets';

export interface StudioLightingRig {
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  applyMood: (scene: THREE.Scene, mood: LightingMoodId) => void;
  dispose: () => void;
}

export function createStudioLightingRig(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
): StudioLightingRig {
  const keyLight = new THREE.DirectionalLight('#fff5e0', 2.1);
  keyLight.position.set(18, 28, 16);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 85;
  const d = 26;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const hemiLight = new THREE.HemisphereLight('#b8dcff', '#3e4c3b', 0.85);
  hemiLight.position.set(0, 30, 0);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight('#a5d8ff', 0.65);
  rimLight.position.set(-18, 14, -20);
  scene.add(rimLight);

  return {
    keyLight,
    hemiLight,
    rimLight,
    applyMood(targetScene: THREE.Scene, moodId: LightingMoodId) {
      const mood = LIGHTING_MOODS[moodId] ?? LIGHTING_MOODS.daylight;
      targetScene.background = new THREE.Color(mood.skyColor);
      targetScene.fog = new THREE.FogExp2(mood.fogColor, mood.fogDensity);

      keyLight.color.set(mood.keyColor);
      keyLight.intensity = mood.keyIntensity;
      keyLight.position.set(...mood.keyPosition);

      hemiLight.color.set(mood.hemiSky);
      hemiLight.groundColor.set(mood.hemiGround);
      hemiLight.intensity = mood.hemiIntensity;

      rimLight.color.set(mood.rimColor);
      rimLight.intensity = mood.rimIntensity;
    },
    dispose() {
      scene.remove(keyLight);
      scene.remove(keyLight.target);
      scene.remove(hemiLight);
      scene.remove(rimLight);
    },
  };
}
