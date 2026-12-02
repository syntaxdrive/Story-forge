import { z } from 'zod';

export const CURRENT_SCHEMA_VERSION = 1 as const;

export const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);

export const TransformDataSchema = z.object({
  position: Vec3Schema,
  rotation: Vec3Schema,
  scale: Vec3Schema,
});

export const EnvironmentPresetIdSchema = z.enum(['town_plaza', 'main_street', 'cafe_corner']);
export const LightingMoodIdSchema = z.enum(['daylight', 'golden_hour', 'night_plaza']);
export const MaterialFinishSchema = z.enum(['matte', 'plastic', 'metallic', 'fabric']);
export const HairStyleSchema = z.enum([
  'block_short',
  'side_part',
  'bob_cut',
  'cap',
  'spiky',
  'ponytail',
  'beanie',
]);
export const FaceExpressionSchema = z.enum([
  'neutral',
  'happy',
  'surprised',
  'determined',
  'worried',
  'excited',
]);
export const CharacterAccessorySchema = z.enum([
  'none',
  'backpack',
  'glasses',
  'vest',
  'apron',
  'scarf',
  'headphones',
  'satchel',
]);
export const CharacterBodyBuildSchema = z.enum(['standard', 'tall', 'compact', 'athletic']);

export const CharacterAppearanceSchema = z.object({
  skinColor: z.string().min(4),
  shirtColor: z.string().min(4),
  pantsColor: z.string().min(4),
  hairColor: z.string().min(4),
  shoeColor: z.string().min(4),
  accentColor: z.string().min(4).optional(),
  materialFinish: MaterialFinishSchema,
  hairStyle: HairStyleSchema,
  faceExpression: FaceExpressionSchema,
  accessory: CharacterAccessorySchema.optional(),
  bodyBuild: CharacterBodyBuildSchema.optional(),
});

export const CharacterDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string(),
  appearance: CharacterAppearanceSchema,
});

export const SceneCharacterInstanceSchema = z.object({
  id: z.string().min(1),
  characterId: z.string().min(1),
  name: z.string().min(1),
  transform: TransformDataSchema,
  visible: z.boolean(),
});

export const PropKindSchema = z.enum([
  'bench',
  'crate',
  'hydrant',
  'lamppost',
  'compact_car',
  'cafe_table',
  'trash_bin',
  'mystery_parcel',
  'blueprint_scroll',
  'coffee_cup',
]);

export const ScenePropInstanceSchema = z.object({
  id: z.string().min(1),
  kind: PropKindSchema,
  name: z.string().min(1),
  color: z.string().min(4),
  transform: TransformDataSchema,
});

export const CharacterActionTypeSchema = z.enum([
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
]);

export const AnimationClipEventSchema = z.object({
  id: z.string().min(1),
  sceneId: z.string().min(1),
  targetInstanceId: z.string().min(1),
  action: CharacterActionTypeSchema,
  startTime: z.number().min(0),
  duration: z.number().positive(),
  moveTo: Vec3Schema.optional(),
  lookAtPosition: Vec3Schema.optional(),
  faceAngleY: z.number().optional(),
  expression: FaceExpressionSchema.optional(),
  speed: z.number().positive().optional(),
  label: z.string().optional(),
});

export const CameraPresetTypeSchema = z.enum([
  'establishing',
  'punch_in',
  'punch_out',
  'dolly_in',
  'tracking',
  'orbit',
  'reaction_closeup',
  'whip_pan',
  'camera_shake',
]);

export const CameraEventSchema = z.object({
  id: z.string().min(1),
  sceneId: z.string().min(1),
  preset: CameraPresetTypeSchema,
  startTime: z.number().min(0),
  duration: z.number().positive(),
  targetInstanceId: z.string().optional(),
  customTarget: Vec3Schema.optional(),
  intensity: z.number().min(0.1).max(3.0),
  fov: z.number().min(18).max(95),
  label: z.string().optional(),
});

export const AudioCueTypeSchema = z.enum([
  'dialogue',
  'sfx_footstep',
  'sfx_chime',
  'sfx_whoosh',
  'ambience_town',
]);

export const AudioCueEventSchema = z.object({
  id: z.string().min(1),
  sceneId: z.string().min(1),
  type: AudioCueTypeSchema,
  startTime: z.number().min(0),
  duration: z.number().positive(),
  speakerName: z.string().optional(),
  text: z.string().optional(),
  voiceName: z.string().optional(),
  voiceStyle: z.string().optional(),
  ttsCacheKey: z.string().optional(),
  ttsDuration: z.number().positive().optional(),
  pitch: z.number().min(0.5).max(2.0).optional(),
  volume: z.number().min(0).max(1),
});

export const SceneDefinitionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  order: z.number().int().min(0),
  duration: z.number().min(0.5).max(120),
  environmentPreset: EnvironmentPresetIdSchema,
  lightingMood: LightingMoodIdSchema,
  characters: z.array(SceneCharacterInstanceSchema),
  props: z.array(ScenePropInstanceSchema),
  animationEvents: z.array(AnimationClipEventSchema),
  cameraEvents: z.array(CameraEventSchema),
  audioEvents: z.array(AudioCueEventSchema),
});

export const StoryForgeProjectSchema = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  id: z.string().min(1),
  title: z.string().min(1),
  logline: z.string(),
  storyText: z.string(),
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]),
  resolution: z.enum(['1080x1920', '720x1280', '1280x720', '1920x1080']),
  createdAt: z.string(),
  updatedAt: z.string(),
  characterLibrary: z.array(CharacterDefinitionSchema),
  scenes: z.array(SceneDefinitionSchema).min(1),
});

export function validateProject(input: unknown) {
  return StoryForgeProjectSchema.safeParse(input);
}
