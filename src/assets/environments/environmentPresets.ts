import type { EnvironmentPresetId, LightingMoodId, Vec3 } from '@/src/types/studio';

export interface EnvironmentPresetSpec {
  id: EnvironmentPresetId;
  label: string;
  description: string;
  defaultCameraPos: Vec3;
  defaultTarget: Vec3;
  stageOrigin: Vec3;
}

export interface LightingMoodSpec {
  id: LightingMoodId;
  label: string;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPosition: Vec3;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  streetLampEmissive: number;
  windowEmissive: number;
}

export const ENVIRONMENT_PRESETS: Record<EnvironmentPresetId, EnvironmentPresetSpec> = {
  town_plaza: {
    id: 'town_plaza',
    label: 'Town Plaza',
    description: 'Central plaza fountain overlooking the Bakery, Clock Hall, and planters.',
    defaultCameraPos: [0.6, 3.8, 2.2],
    defaultTarget: [0, 1.25, -5.8],
    stageOrigin: [0, 0.14, -5.8],
  },
  main_street: {
    id: 'main_street',
    label: 'Main Street',
    description: 'Asphalt boulevard flanked by traffic signals, crosswalks, and Metro Tower.',
    defaultCameraPos: [5.5, 3.6, 11.5],
    defaultTarget: [-1.2, 1.25, 4.2],
    stageOrigin: [-1.2, 0.04, 4.2],
  },
  cafe_corner: {
    id: 'cafe_corner',
    label: 'Cafe Corner',
    description: 'Cozy sidewalk terrace outside the Brick Bakery with awning and tables.',
    defaultCameraPos: [-4.5, 3.3, 1.2],
    defaultTarget: [-9.2, 1.25, -4.6],
    stageOrigin: [-9.2, 0.12, -4.6],
  },
};

export const LIGHTING_MOODS: Record<LightingMoodId, LightingMoodSpec> = {
  daylight: {
    id: 'daylight',
    label: 'Crisp Daylight',
    skyColor: '#9dc4e6',
    fogColor: '#9dc4e6',
    fogDensity: 0.011,
    keyColor: '#fff5e0',
    keyIntensity: 2.1,
    keyPosition: [18, 28, 16],
    hemiSky: '#b8dcff',
    hemiGround: '#3e4c3b',
    hemiIntensity: 0.85,
    rimColor: '#a5d8ff',
    rimIntensity: 0.65,
    streetLampEmissive: 0.15,
    windowEmissive: 0.25,
  },
  golden_hour: {
    id: 'golden_hour',
    label: 'Golden Hour',
    skyColor: '#d99a6c',
    fogColor: '#cf8e63',
    fogDensity: 0.014,
    keyColor: '#ffae52',
    keyIntensity: 2.35,
    keyPosition: [-26, 13, 14],
    hemiSky: '#f7b277',
    hemiGround: '#362d38',
    hemiIntensity: 0.75,
    rimColor: '#ffd8a8',
    rimIntensity: 0.8,
    streetLampEmissive: 0.8,
    windowEmissive: 0.75,
  },
  night_plaza: {
    id: 'night_plaza',
    label: 'Night Plaza',
    skyColor: '#131926',
    fogColor: '#131926',
    fogDensity: 0.018,
    keyColor: '#9db7eb',
    keyIntensity: 0.95,
    keyPosition: [-14, 24, -12],
    hemiSky: '#293959',
    hemiGround: '#14171f',
    hemiIntensity: 0.65,
    rimColor: '#5ea0ff',
    rimIntensity: 0.7,
    streetLampEmissive: 2.2,
    windowEmissive: 1.6,
  },
};
