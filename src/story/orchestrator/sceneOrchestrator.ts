import { DEFAULT_CHARACTER_LIBRARY } from '@/src/assets/characters/characterPresets';
import { ENVIRONMENT_PRESETS } from '@/src/assets/environments/environmentPresets';
import { PROP_CATALOG } from '@/src/assets/props/PropBuilder';
import {
  pickDefaultVoiceForSpeaker,
  VOICE_STYLE_PRESETS,
} from '@/src/engines/audio/voiceCatalog';
import type { AiStoryBreakdown } from '@/src/services/apiClient';
import { CURRENT_SCHEMA_VERSION } from '@/src/project/schema/projectSchema';
import type {
  AnimationClipEvent,
  AudioCueEvent,
  CameraEvent,
  CameraPresetType,
  CharacterAccessory,
  CharacterActionType,
  CharacterBodyBuild,
  CharacterDefinition,
  EnvironmentPresetId,
  FaceExpression,
  HairStyle,
  LightingMoodId,
  NeuralVoiceId,
  ProjectResolution,
  PropKind,
  SceneCharacterInstance,
  SceneDefinition,
  ScenePropInstance,
  StoryForgeProject,
  Vec3,
} from '@/src/types/studio';
import { createId } from '@/src/utils/id';
import type { ParsedStoryBeat } from '@/src/story/parser/storyParser';

const VALID_ENVS: EnvironmentPresetId[] = ['town_plaza', 'main_street', 'cafe_corner'];
const VALID_MOODS: LightingMoodId[] = ['daylight', 'golden_hour', 'night_plaza'];
const VALID_HAIRS: HairStyle[] = [
  'block_short',
  'side_part',
  'bob_cut',
  'cap',
  'spiky',
  'ponytail',
  'beanie',
];
const VALID_ACCESSORIES: CharacterAccessory[] = [
  'none',
  'backpack',
  'glasses',
  'vest',
  'apron',
  'scarf',
  'headphones',
  'satchel',
];
const VALID_BUILDS: CharacterBodyBuild[] = ['standard', 'tall', 'compact', 'athletic'];
const VALID_EXPRESSIONS: FaceExpression[] = [
  'neutral',
  'happy',
  'surprised',
  'determined',
  'worried',
  'excited',
];
const VALID_PROPS: PropKind[] = PROP_CATALOG.map((p) => p.kind);
const VALID_CAMS: CameraPresetType[] = [
  'establishing',
  'punch_in',
  'punch_out',
  'dolly_in',
  'tracking',
  'orbit',
  'reaction_closeup',
  'whip_pan',
  'camera_shake',
];
const VALID_ACTIONS: CharacterActionType[] = [
  'idle',
  'walk',
  'run',
  'talk',
  'wave',
  'turn',
  'point',
  'react',
  'celebrate',
  'inspect',
];
const VALID_VOICES: NeuralVoiceId[] = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];

function normalizeColor(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  return /^#[0-9a-fA-F]{6}$/.test(hex.trim()) ? hex.trim() : fallback;
}

function normalizeVoice(voice: string | undefined, speakerName?: string): NeuralVoiceId {
  if (voice && VALID_VOICES.includes(voice as NeuralVoiceId)) {
    return voice as NeuralVoiceId;
  }
  return pickDefaultVoiceForSpeaker(speakerName);
}

function angleToward(from: Vec3, to: Vec3, fallback = 0): number {
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  if (Math.hypot(dx, dz) < 0.02) return fallback;
  return Number(Math.atan2(dx, dz).toFixed(3));
}

function estimateSpeechSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.3, Number((words / 2.6 + 0.18).toFixed(2)));
}

export function createStarterProject(): StoryForgeProject {
  const now = new Date().toISOString();
  const lib = DEFAULT_CHARACTER_LIBRARY.map((c) => ({ ...c, appearance: { ...c.appearance } }));

  const s1Id = 'scene_shorts_hook';
  const s2Id = 'scene_shorts_clue';
  const s3Id = 'scene_shorts_street';
  const s4Id = 'scene_shorts_bakery';
  const s5Id = 'scene_shorts_twist';
  const s6Id = 'scene_shorts_payoff';

  const makeChar = (
    id: string,
    charId: string,
    name: string,
    pos: Vec3,
    yaw: number,
  ): SceneCharacterInstance => ({
    id,
    characterId: charId,
    name,
    transform: { position: pos, rotation: [0, yaw, 0], scale: [1, 1, 1] },
    visible: true,
  });

  // Scene 1: Town Plaza Hook (~5.4s, zero dead pauses)
  const s1AlexPos: Vec3 = [-2.6, 0.14, -5.8];
  const s1AlexStop: Vec3 = [-0.45, 0.14, -5.8];
  const s1MayaPos: Vec3 = [1.4, 0.14, -5.8];
  const scene1: SceneDefinition = {
    id: s1Id,
    title: '01. The 3-Second Hook',
    summary: 'Alex sprints into Brickwood Plaza holding the town blueprint as Maya reacts.',
    order: 0,
    duration: 5.4,
    environmentPreset: 'town_plaza',
    lightingMood: 'daylight',
    characters: [
      makeChar('inst_alex_s1', 'char_alex', 'Alex', s1AlexPos, angleToward(s1AlexPos, s1MayaPos)),
      makeChar('inst_maya_s1', 'char_maya', 'Maya', s1MayaPos, angleToward(s1MayaPos, s1AlexStop)),
    ],
    props: [
      {
        id: 'prop_blueprint_s1',
        kind: 'blueprint_scroll',
        name: 'Clock Blueprint',
        color: '#2563eb',
        transform: { position: [0.45, 0.14, -6.5], rotation: [0, 0.25, 0], scale: [1, 1, 1] },
      },
      {
        id: 'prop_bench_s1',
        kind: 'bench',
        name: 'Plaza Bench',
        color: '#8b5a2b',
        transform: { position: [2.8, 0.14, -8.1], rotation: [0, -0.25, 0], scale: [1, 1, 1] },
      },
    ],
    animationEvents: [
      {
        id: 'anim_s1_1',
        sceneId: s1Id,
        targetInstanceId: 'inst_alex_s1',
        action: 'run',
        startTime: 0,
        duration: 1.45,
        moveTo: s1AlexStop,
        lookAtPosition: s1MayaPos,
        expression: 'worried',
        speed: 2.7,
      },
      {
        id: 'anim_s1_2',
        sceneId: s1Id,
        targetInstanceId: 'inst_alex_s1',
        action: 'talk',
        startTime: 1.45,
        duration: 3.9,
        lookAtPosition: s1MayaPos,
        expression: 'determined',
      },
      {
        id: 'anim_s1_3',
        sceneId: s1Id,
        targetInstanceId: 'inst_maya_s1',
        action: 'react',
        startTime: 1.4,
        duration: 1.4,
        lookAtPosition: s1AlexStop,
        expression: 'surprised',
      },
    ],
    cameraEvents: [
      {
        id: 'cam_s1_1',
        sceneId: s1Id,
        preset: 'punch_in',
        startTime: 0,
        duration: 1.5,
        targetInstanceId: 'inst_alex_s1',
        intensity: 1.15,
        fov: 40,
      },
      {
        id: 'cam_s1_2',
        sceneId: s1Id,
        preset: 'reaction_closeup',
        startTime: 1.5,
        duration: 3.9,
        targetInstanceId: 'inst_alex_s1',
        intensity: 1.0,
        fov: 36,
      },
    ],
    audioEvents: [
      {
        id: 'aud_s1_1',
        sceneId: s1Id,
        type: 'sfx_whoosh',
        startTime: 0.02,
        duration: 0.38,
        volume: 0.65,
      },
      {
        id: 'aud_s1_2',
        sceneId: s1Id,
        type: 'dialogue',
        startTime: 0.05,
        duration: 5.25,
        speakerName: 'Alex',
        text: 'Stop scrolling! Brickwood Plaza only has sixty seconds before the town clock locks forever!',
        voiceName: 'Fenrir',
        voiceStyle: VOICE_STYLE_PRESETS[0],
        volume: 0.9,
      },
    ],
  };

  // Scene 2: Maya Points to Clue (~5.2s)
  const s2AlexPos: Vec3 = [-0.45, 0.14, -5.8];
  const s2MayaPos: Vec3 = [1.4, 0.14, -5.8];
  const s2ParcelPos: Vec3 = [0.5, 0.14, -6.5];
  const scene2: SceneDefinition = {
    id: s2Id,
    title: '02. Maya Spots the Clue',
    summary: 'Maya inspects the town blueprint and points toward the Brick Bakery.',
    order: 1,
    duration: 5.2,
    environmentPreset: 'town_plaza',
    lightingMood: 'daylight',
    characters: [
      makeChar('inst_alex_s2', 'char_alex', 'Alex', s2AlexPos, angleToward(s2AlexPos, s2MayaPos)),
      makeChar('inst_maya_s2', 'char_maya', 'Maya', s2MayaPos, angleToward(s2MayaPos, s2AlexPos)),
    ],
    props: [
      {
        id: 'prop_blueprint_s2',
        kind: 'blueprint_scroll',
        name: 'Marked Blueprint',
        color: '#2563eb',
        transform: { position: s2ParcelPos, rotation: [0, 0.25, 0], scale: [1, 1, 1] },
      },
      {
        id: 'prop_hydrant_s2',
        kind: 'hydrant',
        name: 'Corner Hydrant',
        color: '#dc2626',
        transform: { position: [-4.5, 0.12, -1.4], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    ],
    animationEvents: [
      {
        id: 'anim_s2_1',
        sceneId: s2Id,
        targetInstanceId: 'inst_maya_s2',
        action: 'point',
        startTime: 0.04,
        duration: 1.7,
        lookAtPosition: [-10, 0.14, -9],
        expression: 'excited',
      },
      {
        id: 'anim_s2_2',
        sceneId: s2Id,
        targetInstanceId: 'inst_maya_s2',
        action: 'talk',
        startTime: 1.74,
        duration: 3.4,
        lookAtPosition: s2AlexPos,
        expression: 'determined',
      },
      {
        id: 'anim_s2_3',
        sceneId: s2Id,
        targetInstanceId: 'inst_alex_s2',
        action: 'inspect',
        startTime: 0.2,
        duration: 2.2,
        lookAtPosition: s2ParcelPos,
      },
    ],
    cameraEvents: [
      {
        id: 'cam_s2_1',
        sceneId: s2Id,
        preset: 'whip_pan',
        startTime: 0,
        duration: 1.3,
        targetInstanceId: 'inst_maya_s2',
        intensity: 1.1,
        fov: 42,
      },
      {
        id: 'cam_s2_2',
        sceneId: s2Id,
        preset: 'dolly_in',
        startTime: 1.3,
        duration: 3.9,
        targetInstanceId: 'inst_maya_s2',
        intensity: 1.0,
        fov: 38,
      },
    ],
    audioEvents: [
      {
        id: 'aud_s2_1',
        sceneId: s2Id,
        type: 'dialogue',
        startTime: 0.05,
        duration: 5.05,
        speakerName: 'Maya',
        text: 'Wait—look at this mark! Someone hid the master brass gear behind the bakery!',
        voiceName: 'Kore',
        voiceStyle: VOICE_STYLE_PRESETS[0],
        volume: 0.9,
      },
    ],
  };

  // Scene 3: Sprint Down Main Street (~5.1s)
  const scene3: SceneDefinition = {
    id: s3Id,
    title: '03. Dash Down Main Street',
    summary: 'Alex and Maya sprint past the traffic light and parked sedan on Main Street.',
    order: 2,
    duration: 5.1,
    environmentPreset: 'main_street',
    lightingMood: 'daylight',
    characters: [
      makeChar('inst_alex_s3', 'char_alex', 'Alex', [-3.8, 0.04, 3.6], 1.55),
      makeChar('inst_maya_s3', 'char_maya', 'Maya', [-5.0, 0.04, 4.4], 1.55),
    ],
    props: [
      {
        id: 'prop_car_s3',
        kind: 'compact_car',
        name: 'Blue Sedan',
        color: '#2563eb',
        transform: { position: [-0.8, 0.04, 7.6], rotation: [0, 1.57, 0], scale: [1, 1, 1] },
      },
    ],
    animationEvents: [
      {
        id: 'anim_s3_1',
        sceneId: s3Id,
        targetInstanceId: 'inst_alex_s3',
        action: 'run',
        startTime: 0,
        duration: 4.9,
        moveTo: [2.8, 0.04, 3.6],
        expression: 'determined',
        speed: 2.8,
      },
      {
        id: 'anim_s3_2',
        sceneId: s3Id,
        targetInstanceId: 'inst_maya_s3',
        action: 'run',
        startTime: 0.1,
        duration: 4.8,
        moveTo: [1.6, 0.04, 4.4],
        expression: 'determined',
        speed: 2.7,
      },
    ],
    cameraEvents: [
      {
        id: 'cam_s3_1',
        sceneId: s3Id,
        preset: 'tracking',
        startTime: 0,
        duration: 3.1,
        targetInstanceId: 'inst_alex_s3',
        intensity: 1.05,
        fov: 44,
      },
      {
        id: 'cam_s3_2',
        sceneId: s3Id,
        preset: 'camera_shake',
        startTime: 3.1,
        duration: 2.0,
        targetInstanceId: 'inst_alex_s3',
        intensity: 0.85,
        fov: 42,
      },
    ],
    audioEvents: [
      {
        id: 'aud_s3_1',
        sceneId: s3Id,
        type: 'sfx_footstep',
        startTime: 0.05,
        duration: 0.3,
        volume: 0.7,
      },
      {
        id: 'aud_s3_2',
        sceneId: s3Id,
        type: 'dialogue',
        startTime: 0.08,
        duration: 4.9,
        speakerName: 'Officer Rex',
        text: 'With the boulevard siren blazing, they had thirty seconds left to reach the bakery.',
        voiceName: 'Charon',
        voiceStyle: VOICE_STYLE_PRESETS[2],
        volume: 0.9,
      },
    ],
  };

  // Scene 4: Golden Hour at Cafe Corner (~6.0s, zero pause between Maya & Sam/Alex)
  const s4AlexPos: Vec3 = [-9.8, 0.12, -3.9];
  const s4MayaPos: Vec3 = [-7.8, 0.12, -4.0];
  const s4TablePos: Vec3 = [-8.8, 0.12, -4.5];
  const scene4: SceneDefinition = {
    id: s4Id,
    title: '04. Golden Hour at the Bakery',
    summary: 'At Golden Hour outside Brick Bakery, they uncover the Mystery Parcel.',
    order: 3,
    duration: 6.0,
    environmentPreset: 'cafe_corner',
    lightingMood: 'golden_hour',
    characters: [
      makeChar('inst_alex_s4', 'char_alex', 'Alex', s4AlexPos, angleToward(s4AlexPos, s4TablePos)),
      makeChar('inst_maya_s4', 'char_maya', 'Maya', s4MayaPos, angleToward(s4MayaPos, s4TablePos)),
      makeChar('inst_sam_s4', 'char_sam', 'Sam', [-10.8, 0.12, -5.2], angleToward([-10.8, 0.12, -5.2], s4MayaPos)),
    ],
    props: [
      {
        id: 'prop_table_s4',
        kind: 'cafe_table',
        name: 'Terrace Table',
        color: '#f1f5f9',
        transform: { position: s4TablePos, rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
      {
        id: 'prop_parcel_s4',
        kind: 'mystery_parcel',
        name: 'Mystery Gear Parcel',
        color: '#c28550',
        transform: { position: [-8.8, 0.12, -3.5], rotation: [0, 0.4, 0], scale: [1, 1, 1] },
      },
    ],
    animationEvents: [
      {
        id: 'anim_s4_1',
        sceneId: s4Id,
        targetInstanceId: 'inst_maya_s4',
        action: 'point',
        startTime: 0.04,
        duration: 1.5,
        lookAtPosition: [-8.8, 0.12, -3.5],
        expression: 'excited',
      },
      {
        id: 'anim_s4_2',
        sceneId: s4Id,
        targetInstanceId: 'inst_maya_s4',
        action: 'talk',
        startTime: 1.54,
        duration: 2.2,
        lookAtPosition: s4AlexPos,
        expression: 'determined',
      },
      {
        id: 'anim_s4_3',
        sceneId: s4Id,
        targetInstanceId: 'inst_alex_s4',
        action: 'talk',
        startTime: 3.8,
        duration: 2.15,
        lookAtPosition: s4MayaPos,
        expression: 'excited',
      },
    ],
    cameraEvents: [
      {
        id: 'cam_s4_1',
        sceneId: s4Id,
        preset: 'orbit',
        startTime: 0,
        duration: 3.7,
        targetInstanceId: 'inst_maya_s4',
        intensity: 0.85,
        fov: 42,
      },
      {
        id: 'cam_s4_2',
        sceneId: s4Id,
        preset: 'punch_in',
        startTime: 3.7,
        duration: 2.3,
        targetInstanceId: 'inst_alex_s4',
        intensity: 1.05,
        fov: 38,
      },
    ],
    audioEvents: [
      {
        id: 'aud_s4_1',
        sceneId: s4Id,
        type: 'dialogue',
        startTime: 0.05,
        duration: 3.65,
        speakerName: 'Maya',
        text: 'There it is, taped beside the cafe table! Grab the parcel before sundown!',
        voiceName: 'Kore',
        voiceStyle: VOICE_STYLE_PRESETS[3],
        volume: 0.9,
      },
      {
        id: 'aud_s4_2',
        sceneId: s4Id,
        type: 'dialogue',
        startTime: 3.75,
        duration: 2.15,
        speakerName: 'Alex',
        text: 'Got the brass gear! Back to Clock Hall!',
        voiceName: 'Puck',
        voiceStyle: VOICE_STYLE_PRESETS[3],
        volume: 0.9,
      },
    ],
  };

  // Scene 5: Night Plaza Showdown (~4.8s)
  const s5AlexPos: Vec3 = [-0.7, 0.14, -5.8];
  const s5MayaPos: Vec3 = [1.1, 0.14, -5.8];
  const scene5: SceneDefinition = {
    id: s5Id,
    title: '05. Night Plaza Showdown',
    summary: 'Under the glowing lamps at night, Alex locks the brass gear into place.',
    order: 4,
    duration: 4.8,
    environmentPreset: 'town_plaza',
    lightingMood: 'night_plaza',
    characters: [
      makeChar('inst_alex_s5', 'char_alex', 'Alex', s5AlexPos, angleToward(s5AlexPos, s5MayaPos)),
      makeChar('inst_maya_s5', 'char_maya', 'Maya', s5MayaPos, angleToward(s5MayaPos, s5AlexPos)),
    ],
    props: [
      {
        id: 'prop_parcel_s5',
        kind: 'mystery_parcel',
        name: 'Opened Gear Box',
        color: '#c28550',
        transform: { position: [0.2, 0.14, -6.5], rotation: [0, 0.1, 0], scale: [1, 1, 1] },
      },
    ],
    animationEvents: [
      {
        id: 'anim_s5_1',
        sceneId: s5Id,
        targetInstanceId: 'inst_alex_s5',
        action: 'inspect',
        startTime: 0.04,
        duration: 1.8,
        lookAtPosition: [0.2, 0.14, -6.5],
        expression: 'determined',
      },
      {
        id: 'anim_s5_2',
        sceneId: s5Id,
        targetInstanceId: 'inst_alex_s5',
        action: 'talk',
        startTime: 1.85,
        duration: 2.85,
        lookAtPosition: s5MayaPos,
        expression: 'determined',
      },
    ],
    cameraEvents: [
      {
        id: 'cam_s5_1',
        sceneId: s5Id,
        preset: 'camera_shake',
        startTime: 0,
        duration: 2.2,
        targetInstanceId: 'inst_alex_s5',
        intensity: 1.0,
        fov: 40,
      },
      {
        id: 'cam_s5_2',
        sceneId: s5Id,
        preset: 'dolly_in',
        startTime: 2.2,
        duration: 2.6,
        targetInstanceId: 'inst_alex_s5',
        intensity: 1.1,
        fov: 36,
      },
    ],
    audioEvents: [
      {
        id: 'aud_s5_1',
        sceneId: s5Id,
        type: 'sfx_whoosh',
        startTime: 0.02,
        duration: 0.35,
        volume: 0.7,
      },
      {
        id: 'aud_s5_2',
        sceneId: s5Id,
        type: 'dialogue',
        startTime: 0.06,
        duration: 4.65,
        speakerName: 'Officer Rex',
        text: 'With one second left on the clock dial, Alex snapped the gear home!',
        voiceName: 'Charon',
        voiceStyle: VOICE_STYLE_PRESETS[1],
        volume: 0.9,
      },
    ],
  };

  // Scene 6: Plaza Lights Up (~5.2s)
  const s6AlexPos: Vec3 = [-0.7, 0.14, -5.8];
  const s6MayaPos: Vec3 = [1.1, 0.14, -5.8];
  const scene6: SceneDefinition = {
    id: s6Id,
    title: '06. Plaza Lights Up',
    summary: 'Every lantern lights up Brickwood Plaza as Alex and Maya celebrate.',
    order: 5,
    duration: 5.2,
    environmentPreset: 'town_plaza',
    lightingMood: 'golden_hour',
    characters: [
      makeChar('inst_alex_s6', 'char_alex', 'Alex', s6AlexPos, angleToward(s6AlexPos, s6MayaPos)),
      makeChar('inst_maya_s6', 'char_maya', 'Maya', s6MayaPos, angleToward(s6MayaPos, s6AlexPos)),
      makeChar('inst_sam_s6', 'char_sam', 'Sam', [2.6, 0.14, -5.4], angleToward([2.6, 0.14, -5.4], s6MayaPos)),
    ],
    props: [
      {
        id: 'prop_cup_s6',
        kind: 'coffee_cup',
        name: 'Victory Espresso',
        color: '#f8fafc',
        transform: { position: [2.0, 0.14, -5.0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    ],
    animationEvents: [
      {
        id: 'anim_s6_1',
        sceneId: s6Id,
        targetInstanceId: 'inst_alex_s6',
        action: 'celebrate',
        startTime: 0.05,
        duration: 5.05,
        lookAtPosition: [0, 0.14, -2],
        expression: 'excited',
      },
      {
        id: 'anim_s6_2',
        sceneId: s6Id,
        targetInstanceId: 'inst_maya_s6',
        action: 'talk',
        startTime: 0.05,
        duration: 5.05,
        lookAtPosition: [0, 0.14, -2],
        expression: 'excited',
      },
      {
        id: 'anim_s6_3',
        sceneId: s6Id,
        targetInstanceId: 'inst_sam_s6',
        action: 'celebrate',
        startTime: 0.3,
        duration: 4.8,
        lookAtPosition: s6MayaPos,
      },
    ],
    cameraEvents: [
      {
        id: 'cam_s6_1',
        sceneId: s6Id,
        preset: 'punch_out',
        startTime: 0,
        duration: 2.6,
        targetInstanceId: 'inst_maya_s6',
        intensity: 1.0,
        fov: 45,
      },
      {
        id: 'cam_s6_2',
        sceneId: s6Id,
        preset: 'orbit',
        startTime: 2.6,
        duration: 2.6,
        targetInstanceId: 'inst_maya_s6',
        intensity: 0.8,
        fov: 44,
      },
    ],
    audioEvents: [
      {
        id: 'aud_s6_1',
        sceneId: s6Id,
        type: 'sfx_chime',
        startTime: 0.02,
        duration: 0.7,
        volume: 0.75,
      },
      {
        id: 'aud_s6_2',
        sceneId: s6Id,
        type: 'dialogue',
        startTime: 0.1,
        duration: 5.0,
        speakerName: 'Maya',
        text: 'We made it! Subscribe for part two when the underground vault opens tomorrow!',
        voiceName: 'Kore',
        voiceStyle: VOICE_STYLE_PRESETS[0],
        volume: 0.9,
      },
    ],
  };

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: 'proj_brickwood_shorts',
    title: '60s to Save Brickwood Clock',
    logline:
      'Alex and Maya race across Brickwood Town before the plaza clock locks forever.',
    storyText:
      'Alex: Stop scrolling! Brickwood Plaza only has sixty seconds before the town clock locks forever!\n\nMaya: Wait—look at this mark! Someone hid the master brass gear behind the bakery!\n\nOfficer Rex: With the boulevard siren blazing, they had thirty seconds left to reach the bakery.\n\nMaya: There it is, taped beside the cafe table! Grab the parcel before sundown!\n\nAlex: Got the brass gear! Back to Clock Hall!\n\nOfficer Rex: With one second left on the clock dial, Alex snapped the gear home!\n\nMaya: We made it! Subscribe for part two when the underground vault opens tomorrow!',
    fps: 30,
    resolution: '1080x1920',
    createdAt: now,
    updatedAt: now,
    characterLibrary: lib,
    scenes: [scene1, scene2, scene3, scene4, scene5, scene6],
  };
}

export function buildProjectFromAiBreakdown(
  breakdown: AiStoryBreakdown,
  rawStoryText: string,
  resolution: ProjectResolution = '1080x1920',
): StoryForgeProject {
  const now = new Date().toISOString();
  const skins = ['#f1c29b', '#d79e72', '#eab88f', '#8d5524'];
  const keyToCharDef = new Map<string, CharacterDefinition>();
  const keyToVoice = new Map<string, { voiceName: NeuralVoiceId; voiceStyle: string }>();

  const characterLibrary: CharacterDefinition[] = breakdown.characters.map((c, idx) => {
    const hairStyle = VALID_HAIRS.includes(c.hairStyle as HairStyle)
      ? (c.hairStyle as HairStyle)
      : VALID_HAIRS[idx % VALID_HAIRS.length];
    const accessory = VALID_ACCESSORIES.includes(c.accessory as CharacterAccessory)
      ? (c.accessory as CharacterAccessory)
      : (['backpack', 'glasses', 'vest', 'apron'] as CharacterAccessory[])[idx % 4];
    const bodyBuild = VALID_BUILDS.includes(c.bodyBuild as CharacterBodyBuild)
      ? (c.bodyBuild as CharacterBodyBuild)
      : 'standard';

    const def: CharacterDefinition = {
      id: createId('char'),
      name: c.name || `Character ${idx + 1}`,
      role: c.role || 'Cast',
      appearance: {
        skinColor: normalizeColor(c.skinColor, skins[idx % skins.length]),
        shirtColor: normalizeColor(c.shirtColor, '#3b82f6'),
        pantsColor: normalizeColor(c.pantsColor, '#1e293b'),
        hairColor: normalizeColor(c.hairColor, '#27272a'),
        shoeColor: '#18181b',
        accentColor: normalizeColor(c.accentColor, '#f59e0b'),
        materialFinish: idx % 2 === 0 ? 'plastic' : 'fabric',
        hairStyle,
        faceExpression: 'neutral',
        accessory,
        bodyBuild,
      },
    };
    keyToCharDef.set(c.key, def);
    keyToVoice.set(c.key, {
      voiceName: normalizeVoice(c.voiceName, def.name),
      voiceStyle: c.voiceStyle?.trim() || VOICE_STYLE_PRESETS[0],
    });
    return def;
  });

  if (characterLibrary.length === 0) {
    characterLibrary.push(...DEFAULT_CHARACTER_LIBRARY.slice(0, 2));
  }

  const compiledScriptLines: string[] = [];

  const scenes: SceneDefinition[] = breakdown.scenes.map((sc, sIdx) => {
    const sceneId = createId('scene');
    const env: EnvironmentPresetId = VALID_ENVS.includes(sc.environmentPreset as EnvironmentPresetId)
      ? (sc.environmentPreset as EnvironmentPresetId)
      : VALID_ENVS[sIdx % VALID_ENVS.length];
    const mood: LightingMoodId = VALID_MOODS.includes(sc.lightingMood as LightingMoodId)
      ? (sc.lightingMood as LightingMoodId)
      : 'daylight';

    const stageOrigin = ENVIRONMENT_PRESETS[env].stageOrigin;
    const keyToInstance = new Map<string, SceneCharacterInstance>();
    const charKeys =
      sc.characterKeys.length > 0 ? sc.characterKeys : [breakdown.characters[0]?.key ?? 'char_0'];

    // Stage characters purposefully using AI placements or natural conversational formation
    const placementMap = new Map(
      (sc.characterPlacements ?? []).map((p) => [p.characterKey, p]),
    );

    const characters: SceneCharacterInstance[] = charKeys.map((key, cIdx) => {
      const def = keyToCharDef.get(key) ?? characterLibrary[cIdx % characterLibrary.length];
      const placement = placementMap.get(key);
      const defaultOffsetX = (cIdx - (charKeys.length - 1) / 2) * 2.1;
      const defaultOffsetZ = cIdx % 2 === 0 ? 0.15 : -0.15;
      const ox =
        placement && Number.isFinite(placement.startX)
          ? Math.max(-4.5, Math.min(4.5, placement.startX))
          : defaultOffsetX;
      const oz =
        placement && Number.isFinite(placement.startZ)
          ? Math.max(-4.5, Math.min(4.5, placement.startZ))
          : defaultOffsetZ;

      const inst: SceneCharacterInstance = {
        id: createId('inst'),
        characterId: def.id,
        name: def.name,
        transform: {
          position: [
            Number((stageOrigin[0] + ox).toFixed(2)),
            stageOrigin[1],
            Number((stageOrigin[2] + oz).toFixed(2)),
          ],
          rotation: [0, cIdx % 2 === 0 ? 0.9 : -0.9, 0],
          scale: [1, 1, 1],
        },
        visible: true,
      };
      keyToInstance.set(key, inst);
      return inst;
    });

    // Orient initial rotations cleanly toward facingCharacterKey or stage partner
    for (let i = 0; i < charKeys.length; i++) {
      const key = charKeys[i];
      const inst = keyToInstance.get(key);
      if (!inst) continue;
      const placement = placementMap.get(key);
      const partnerInst =
        (placement?.facingCharacterKey && keyToInstance.get(placement.facingCharacterKey)) ||
        characters.find((c) => c.id !== inst.id);
      if (partnerInst) {
        inst.transform.rotation[1] = angleToward(
          inst.transform.position,
          partnerInst.transform.position,
          inst.transform.rotation[1],
        );
      } else {
        // Face toward default camera side (+Z)
        inst.transform.rotation[1] = 0.15;
      }
    }

    // Build props requested by AI (placed relative to stageOrigin on elevated ground)
    const props: ScenePropInstance[] = (sc.props ?? []).slice(0, 4).map((p, pIdx) => {
      const kind: PropKind = VALID_PROPS.includes(p.kind as PropKind)
        ? (p.kind as PropKind)
        : 'mystery_parcel';
      const catalogMatch = PROP_CATALOG.find((c) => c.kind === kind);
      const px = Number.isFinite(p.offsetX)
        ? Math.max(-5, Math.min(5, p.offsetX!))
        : (pIdx - 0.5) * 1.6;
      const pz = Number.isFinite(p.offsetZ)
        ? Math.max(-5, Math.min(5, p.offsetZ!))
        : -0.9;
      return {
        id: createId('prop'),
        kind,
        name: p.name || catalogMatch?.label || kind,
        color: normalizeColor(p.color, catalogMatch?.defaultColor ?? '#c28550'),
        transform: {
          position: [
            Number((stageOrigin[0] + px).toFixed(2)),
            stageOrigin[1],
            Number((stageOrigin[2] + pz).toFixed(2)),
          ],
          rotation: [0, 0.2 * (pIdx + 1), 0],
          scale: [1, 1, 1],
        },
      };
    });

    const fallbackInst = characters[0];
    const animationEvents: AnimationClipEvent[] = [];
    const audioEvents: AudioCueEvent[] = [];

    // Pack sequential story beats tightly with zero dead pauses
    const rawActions = sc.actions.slice().sort((a, b) => a.startOffset - b.startOffset);
    const livePositions = new Map<string, Vec3>();
    for (const c of characters) {
      livePositions.set(c.id, [...c.transform.position] as Vec3);
    }

    let beatCursor = 0.04;
    const remappedCameraBeats: Array<{ start: number; dur: number; targetId?: string }> = [];

    for (const act of rawActions) {
      const targetInst = keyToInstance.get(act.characterKey) ?? fallbackInst;
      if (!targetInst) continue;

      const actionType: CharacterActionType = VALID_ACTIONS.includes(
        act.actionType as CharacterActionType,
      )
        ? (act.actionType as CharacterActionType)
        : act.dialogue
          ? 'talk'
          : 'idle';

      const expression = VALID_EXPRESSIONS.includes(act.expression as FaceExpression)
        ? (act.expression as FaceExpression)
        : undefined;

      const hasDialogue = Boolean(act.dialogue && act.dialogue.trim().length > 0);
      const speechEst = hasDialogue ? estimateSpeechSeconds(act.dialogue!.trim()) : 0;
      const beatDur = hasDialogue
        ? Math.max(speechEst, Math.min(8.5, Number(act.duration) || speechEst))
        : Math.max(1.0, Math.min(4.5, Number(act.duration) || 1.6));

      const startTime = Number(beatCursor.toFixed(2));
      const partnerInst =
        (act.targetCharacterKey && keyToInstance.get(act.targetCharacterKey)) ||
        characters.find((c) => c.id !== targetInst.id);

      const curPos = livePositions.get(targetInst.id) ?? targetInst.transform.position;
      let moveTo: Vec3 | undefined;

      if (actionType === 'walk' || actionType === 'run') {
        if (typeof act.moveOffsetX === 'number' || typeof act.moveOffsetZ === 'number') {
          const mx = Math.max(-5.5, Math.min(5.5, act.moveOffsetX ?? 0));
          const mz = Math.max(-5.5, Math.min(5.5, act.moveOffsetZ ?? 0));
          moveTo = [
            Number((stageOrigin[0] + mx).toFixed(2)),
            stageOrigin[1],
            Number((stageOrigin[2] + mz).toFixed(2)),
          ];
        } else if (partnerInst) {
          // Walk cleanly toward 1.4m beside partner instead of blind offset
          const pPos = livePositions.get(partnerInst.id) ?? partnerInst.transform.position;
          const dx = pPos[0] - curPos[0];
          const dz = pPos[2] - curPos[2];
          const dist = Math.hypot(dx, dz);
          if (dist > 1.6) {
            const stopDist = 1.45;
            const ratio = (dist - stopDist) / dist;
            moveTo = [
              Number((curPos[0] + dx * ratio).toFixed(2)),
              curPos[1],
              Number((curPos[2] + dz * ratio).toFixed(2)),
            ];
          } else {
            moveTo = [
              Number((curPos[0] + 1.5).toFixed(2)),
              curPos[1],
              curPos[2],
            ];
          }
        } else {
          moveTo = [
            Number((curPos[0] + 2.0).toFixed(2)),
            curPos[1],
            curPos[2],
          ];
        }
        livePositions.set(targetInst.id, moveTo);
      }

      const lookAtPos = partnerInst
        ? [...(livePositions.get(partnerInst.id) ?? partnerInst.transform.position)] as Vec3
        : props[0]
          ? [...props[0].transform.position] as Vec3
          : undefined;

      animationEvents.push({
        id: createId('anim'),
        sceneId,
        targetInstanceId: targetInst.id,
        action: actionType,
        startTime,
        duration: Number(beatDur.toFixed(2)),
        moveTo,
        lookAtPosition: lookAtPos,
        expression,
        speed: actionType === 'run' ? 2.8 : 1.9,
        label: `${targetInst.name} ${actionType}`,
      });

      if (hasDialogue) {
        const lineText = act.dialogue!.trim();
        compiledScriptLines.push(`${targetInst.name}: ${lineText}`);
        const voiceSpec = keyToVoice.get(act.characterKey);
        const chosenVoice = normalizeVoice(
          act.voiceName ?? voiceSpec?.voiceName,
          targetInst.name,
        );
        audioEvents.push({
          id: createId('aud'),
          sceneId,
          type: 'dialogue',
          startTime,
          duration: Number(beatDur.toFixed(2)),
          speakerName: targetInst.name,
          text: lineText,
          voiceName: chosenVoice,
          voiceStyle: voiceSpec?.voiceStyle ?? VOICE_STYLE_PRESETS[0],
          pitch: 1.0,
          volume: 0.9,
        });
      }

      remappedCameraBeats.push({
        start: startTime,
        dur: Number(beatDur.toFixed(2)),
        targetId: targetInst.id,
      });

      beatCursor = startTime + beatDur + 0.05; // tight 50ms transition, no pause!
    }

    const totalPackedDuration = Math.max(
      1.8,
      Math.min(20, Number((beatCursor + 0.04).toFixed(2))),
    );

    // Map AI cameraShots smoothly onto the packed duration so camera cuts stay 100% locked to beats
    const rawCams = sc.cameraShots.slice().sort((a, b) => a.startOffset - b.startOffset);
    const aiRawDur = Math.max(
      totalPackedDuration,
      Number(sc.duration) || totalPackedDuration,
      rawCams.reduce((mx, c) => Math.max(mx, c.startOffset + c.duration), 0),
    );
    const camScale = aiRawDur > 0.1 ? totalPackedDuration / aiRawDur : 1;

    const cameraEvents: CameraEvent[] =
      rawCams.length > 0
        ? rawCams.map((shot, idx) => {
            const preset = VALID_CAMS.includes(shot.preset as CameraPresetType)
              ? (shot.preset as CameraPresetType)
              : 'punch_in';
            const scaledStart = Number((shot.startOffset * camScale).toFixed(2));
            const nextStart =
              idx < rawCams.length - 1
                ? Number((rawCams[idx + 1].startOffset * camScale).toFixed(2))
                : totalPackedDuration;
            const dur = Math.max(0.45, Number((nextStart - scaledStart).toFixed(2)));
            const beatTarget = remappedCameraBeats[idx % Math.max(1, remappedCameraBeats.length)]?.targetId;
            const targetInst = shot.targetCharacterKey
              ? keyToInstance.get(shot.targetCharacterKey) ?? fallbackInst
              : characters.find((c) => c.id === beatTarget) ?? fallbackInst;
            return {
              id: createId('cam'),
              sceneId,
              preset,
              startTime: Math.min(totalPackedDuration - 0.35, Math.max(0, scaledStart)),
              duration: dur,
              targetInstanceId: targetInst?.id,
              intensity: 1.05,
              fov: preset === 'reaction_closeup' ? 35 : 43,
              label: preset.replace('_', ' '),
            };
          })
        : [
            {
              id: createId('cam'),
              sceneId,
              preset: 'punch_in',
              startTime: 0,
              duration: totalPackedDuration,
              targetInstanceId: fallbackInst?.id,
              intensity: 1.05,
              fov: 42,
              label: 'punch in',
            },
          ];

    return {
      id: sceneId,
      title: sc.title || `Scene ${sIdx + 1}`,
      summary: sc.summary || '',
      order: sIdx,
      duration: totalPackedDuration,
      environmentPreset: env,
      lightingMood: mood,
      characters,
      props,
      animationEvents,
      cameraEvents,
      audioEvents,
    };
  });

  const finalStoryText =
    breakdown.fullScript?.trim() ||
    (compiledScriptLines.length > 0 ? compiledScriptLines.join('\n\n') : rawStoryText);

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: createId('proj'),
    title: breakdown.projectTitle || 'AI Directed YouTube Short',
    logline: breakdown.logline || '',
    storyText: finalStoryText,
    fps: 30,
    resolution,
    createdAt: now,
    updatedAt: now,
    characterLibrary,
    scenes,
  };
}

export function buildScenesFromLocalBeats(
  beats: ParsedStoryBeat[],
  characterLibrary: CharacterDefinition[],
): SceneDefinition[] {
  const lib = characterLibrary.length > 0 ? characterLibrary : DEFAULT_CHARACTER_LIBRARY;
  return beats.map((beat, idx) => {
    const sceneId = createId('scene');
    const origin = ENVIRONMENT_PRESETS[beat.environmentPreset].stageOrigin;
    const c1 = lib[0];
    const c2 = lib[1 % lib.length];
    const pos1: Vec3 = [Number((origin[0] - 1.1).toFixed(2)), origin[1], origin[2]];
    const pos2: Vec3 = [Number((origin[0] + 1.1).toFixed(2)), origin[1], origin[2]];

    const inst1: SceneCharacterInstance = {
      id: createId('inst'),
      characterId: c1.id,
      name: c1.name,
      transform: {
        position: pos1,
        rotation: [0, angleToward(pos1, pos2), 0],
        scale: [1, 1, 1],
      },
      visible: true,
    };
    const inst2: SceneCharacterInstance = {
      id: createId('inst'),
      characterId: c2.id,
      name: c2.name,
      transform: {
        position: pos2,
        rotation: [0, angleToward(pos2, pos1), 0],
        scale: [1, 1, 1],
      },
      visible: true,
    };

    const audioEvents: AudioCueEvent[] = [];
    const animationEvents: AnimationClipEvent[] = [];
    let cursor = 0.04;

    beat.dialogueLines.forEach((d, dIdx) => {
      const speakerInst = dIdx % 2 === 0 ? inst1 : inst2;
      const partnerInst = dIdx % 2 === 0 ? inst2 : inst1;
      const dur = estimateSpeechSeconds(d.text);
      audioEvents.push({
        id: createId('aud'),
        sceneId,
        type: 'dialogue',
        startTime: Number(cursor.toFixed(2)),
        duration: dur,
        speakerName: d.speaker,
        text: d.text,
        voiceName: pickDefaultVoiceForSpeaker(d.speaker),
        voiceStyle: VOICE_STYLE_PRESETS[0],
        pitch: 1.0,
        volume: 0.9,
      });
      animationEvents.push({
        id: createId('anim'),
        sceneId,
        targetInstanceId: speakerInst.id,
        action: dIdx === 0 && idx % 2 === 1 ? 'point' : 'talk',
        startTime: Number(cursor.toFixed(2)),
        duration: dur,
        lookAtPosition: [...partnerInst.transform.position] as Vec3,
      });
      cursor += dur + 0.05;
    });

    const packedDur = Math.max(1.8, Number((cursor + 0.04).toFixed(2)));
    if (animationEvents.length === 0) {
      animationEvents.push({
        id: createId('anim'),
        sceneId,
        targetInstanceId: inst1.id,
        action: 'walk',
        startTime: 0,
        duration: packedDur,
        moveTo: [Number((origin[0] + 0.3).toFixed(2)), origin[1], origin[2]],
        lookAtPosition: [...pos2] as Vec3,
      });
    }

    return {
      id: sceneId,
      title: beat.title,
      summary: beat.summary,
      order: idx,
      duration: packedDur,
      environmentPreset: beat.environmentPreset,
      lightingMood: beat.lightingMood,
      characters: [inst1, inst2],
      props: [],
      animationEvents,
      cameraEvents: [
        {
          id: createId('cam'),
          sceneId,
          preset: beat.suggestedCamera,
          startTime: 0,
          duration: packedDur,
          targetInstanceId: inst1.id,
          intensity: 1.05,
          fov: 42,
        },
      ],
      audioEvents,
    };
  });
}
