export type Vec3 = [number, number, number];

export interface TransformData {
  position: Vec3;
  rotation: Vec3; // radians [x, y, z]
  scale: Vec3;
}

export type EnvironmentPresetId = 'town_plaza' | 'main_street' | 'cafe_corner';
export type LightingMoodId = 'daylight' | 'golden_hour' | 'night_plaza';
export type MaterialFinish = 'matte' | 'plastic' | 'metallic' | 'fabric';
export type HairStyle =
  | 'block_short'
  | 'side_part'
  | 'bob_cut'
  | 'cap'
  | 'spiky'
  | 'ponytail'
  | 'beanie';
export type FaceExpression =
  | 'neutral'
  | 'happy'
  | 'surprised'
  | 'determined'
  | 'worried'
  | 'excited';
export type CharacterAccessory =
  | 'none'
  | 'backpack'
  | 'glasses'
  | 'vest'
  | 'apron'
  | 'scarf'
  | 'headphones'
  | 'satchel';
export type CharacterBodyBuild = 'standard' | 'tall' | 'compact' | 'athletic';

export interface CharacterAppearance {
  skinColor: string;
  shirtColor: string;
  pantsColor: string;
  hairColor: string;
  shoeColor: string;
  accentColor?: string;
  materialFinish: MaterialFinish;
  hairStyle: HairStyle;
  faceExpression: FaceExpression;
  accessory?: CharacterAccessory;
  bodyBuild?: CharacterBodyBuild;
}

export interface CharacterDefinition {
  id: string;
  name: string;
  role: string;
  appearance: CharacterAppearance;
}

export interface SceneCharacterInstance {
  id: string;
  characterId: string;
  name: string;
  transform: TransformData;
  visible: boolean;
}

export type PropKind =
  | 'bench'
  | 'crate'
  | 'hydrant'
  | 'lamppost'
  | 'compact_car'
  | 'cafe_table'
  | 'trash_bin'
  | 'mystery_parcel'
  | 'blueprint_scroll'
  | 'coffee_cup';

export interface ScenePropInstance {
  id: string;
  kind: PropKind;
  name: string;
  color: string;
  transform: TransformData;
}

export type CharacterActionType =
  | 'idle'
  | 'walk'
  | 'run'
  | 'talk'
  | 'wave'
  | 'turn'
  | 'point'
  | 'react'
  | 'celebrate'
  | 'inspect';

export interface AnimationClipEvent {
  id: string;
  sceneId: string;
  targetInstanceId: string;
  action: CharacterActionType;
  startTime: number; // relative to scene start (seconds)
  duration: number; // seconds
  moveTo?: Vec3;
  lookAtPosition?: Vec3;
  faceAngleY?: number;
  expression?: FaceExpression;
  speed?: number;
  label?: string;
}

export type CameraPresetType =
  | 'establishing'
  | 'punch_in'
  | 'punch_out'
  | 'dolly_in'
  | 'tracking'
  | 'orbit'
  | 'reaction_closeup'
  | 'whip_pan'
  | 'camera_shake';

export interface CameraEvent {
  id: string;
  sceneId: string;
  preset: CameraPresetType;
  startTime: number; // relative to scene start (seconds)
  duration: number;
  targetInstanceId?: string;
  customTarget?: Vec3;
  intensity: number; // 0.1 - 2.0
  fov: number; // degrees, default 45
  label?: string;
}

export type AudioCueType =
  | 'dialogue'
  | 'sfx_footstep'
  | 'sfx_chime'
  | 'sfx_whoosh'
  | 'ambience_town';

export type NeuralVoiceId = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export interface AudioCueEvent {
  id: string;
  sceneId: string;
  type: AudioCueType;
  startTime: number;
  duration: number;
  speakerName?: string;
  text?: string;
  voiceName?: string;
  voiceStyle?: string;
  ttsCacheKey?: string;
  ttsDuration?: number;
  pitch?: number;
  volume: number; // 0 - 1
}

export interface SceneDefinition {
  id: string;
  title: string;
  summary: string;
  order: number;
  duration: number; // seconds
  environmentPreset: EnvironmentPresetId;
  lightingMood: LightingMoodId;
  characters: SceneCharacterInstance[];
  props: ScenePropInstance[];
  animationEvents: AnimationClipEvent[];
  cameraEvents: CameraEvent[];
  audioEvents: AudioCueEvent[];
}

export type ProjectResolution = '1080x1920' | '720x1280' | '1280x720' | '1920x1080';

export interface StoryForgeProject {
  schemaVersion: 1;
  id: string;
  title: string;
  logline: string;
  storyText: string;
  fps: 24 | 30 | 60;
  resolution: ProjectResolution;
  createdAt: string;
  updatedAt: string;
  characterLibrary: CharacterDefinition[];
  scenes: SceneDefinition[];
}

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

export type SelectionTarget =
  | { kind: 'scene'; id: string }
  | { kind: 'character'; sceneId: string; id: string }
  | { kind: 'prop'; sceneId: string; id: string }
  | { kind: 'animation_event'; sceneId: string; id: string }
  | { kind: 'camera_event'; sceneId: string; id: string }
  | { kind: 'audio_event'; sceneId: string; id: string }
  | null;

export type TransformGizmoMode = 'translate' | 'rotate' | 'scale';

export interface SceneTimeSpan {
  scene: SceneDefinition;
  index: number;
  startTime: number;
  endTime: number;
}
