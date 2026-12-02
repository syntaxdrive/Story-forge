import type { AiProviderConfig } from '@/src/types/ai';
import type { LightingMoodId } from '@/src/types/studio';

export interface ServerHealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  groqConfigured?: boolean;
  ttsConfigured?: boolean;
  renderWorkerConfigured: boolean;
  renderPipelineMode: string;
}

export interface AiStoryCharacterProposal {
  key: string;
  name: string;
  role: string;
  skinColor?: string;
  shirtColor: string;
  pantsColor: string;
  hairColor: string;
  accentColor?: string;
  hairStyle: string;
  accessory?: string;
  bodyBuild?: string;
  voiceName?: string;
  voiceStyle?: string;
}

export interface AiStoryScenePropProposal {
  kind: string;
  name?: string;
  offsetX?: number;
  offsetZ?: number;
  color?: string;
}

export interface AiStoryScenePlacementProposal {
  characterKey: string;
  startX: number;
  startZ: number;
  facingCharacterKey?: string;
}

export interface AiStorySceneProposal {
  title: string;
  summary: string;
  scriptLine?: string;
  environmentPreset: string;
  lightingMood: string;
  duration: number;
  characterKeys: string[];
  props?: AiStoryScenePropProposal[];
  characterPlacements?: AiStoryScenePlacementProposal[];
  cameraShots: Array<{
    preset: string;
    startOffset: number;
    duration: number;
    targetCharacterKey?: string;
  }>;
  actions: Array<{
    characterKey: string;
    actionType: string;
    expression?: string;
    targetCharacterKey?: string;
    moveOffsetX?: number;
    moveOffsetZ?: number;
    startOffset: number;
    duration: number;
    dialogue?: string;
    voiceName?: string;
  }>;
}

export interface AiStoryBreakdown {
  projectTitle: string;
  logline: string;
  fullScript?: string;
  characters: AiStoryCharacterProposal[];
  scenes: AiStorySceneProposal[];
}

export type AiScriptMode = 'auto' | 'idea_to_script' | 'strict_script';

export async function fetchServerHealth(): Promise<ServerHealthStatus> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`);
  }
  return (await res.json()) as ServerHealthStatus;
}

function validateLocalOllamaBaseUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid local Ollama URL. Example: http://127.0.0.1:11434/v1');
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'localhost' && host !== '127.0.0.1') {
    throw new Error('Offline Local AI mode only connects to localhost / 127.0.0.1.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Local AI URL must use http:// or https://.');
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
}

async function callLocalOllamaDirect(params: {
  storyText: string;
  targetSceneCount: number; // 0 = AI decides
  targetDurationSeconds: number;
  aspectRatio: '9:16' | '16:9';
  visualMood: LightingMoodId;
  scriptMode?: AiScriptMode;
  providerConfig: AiProviderConfig;
}): Promise<AiStoryBreakdown> {
  const baseUrl = validateLocalOllamaBaseUrl(
    params.providerConfig.baseUrl || 'http://127.0.0.1:11434/v1',
  );
  const model = params.providerConfig.model.trim() || 'llama3.2';
  const sceneRule =
    params.targetSceneCount > 0
      ? `exactly ${params.targetSceneCount} scenes`
      : 'an optimal number of fast-paced scenes (typically 5 to 9 scenes depending on story beats)';

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(params.providerConfig.apiKey.trim()
        ? { Authorization: `Bearer ${params.providerConfig.apiKey.trim()}` }
        : {}),
    },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a YouTube Shorts 3D animation director. Return ONLY valid JSON with keys: projectTitle, logline, fullScript, characters (key, name, role, skinColor, shirtColor, pantsColor, hairColor, accentColor, hairStyle, accessory, bodyBuild, voiceName), scenes (title, summary, environmentPreset, lightingMood, duration, characterKeys, props, characterPlacements, cameraShots, actions).',
        },
        {
          role: 'user',
          content: `Create ${sceneRule} totaling ~${params.targetDurationSeconds}s in ${params.aspectRatio} from:\n${params.storyText}\nMode: ${params.scriptMode || 'auto'}. Mood: ${params.visualMood}. Fast cuts, zero dead pauses (~2.5 words/sec). Environments: town_plaza, main_street, cafe_corner. HairStyles: block_short, side_part, bob_cut, cap, spiky, ponytail, beanie. Accessories: none, backpack, glasses, vest, apron, scarf, headphones, satchel. BodyBuilds: standard, tall, compact, athletic. Actions: idle, walk, run, talk, wave, turn, point, react, celebrate, inspect. Expressions: neutral, happy, surprised, determined, worried, excited. Props: bench, crate, hydrant, lamppost, compact_car, cafe_table, trash_bin, mystery_parcel, blueprint_scroll, coffee_cup. Camera presets: establishing, punch_in, punch_out, dolly_in, tracking, orbit, reaction_closeup, whip_pan, camera_shake. Voices: Fenrir, Puck, Kore, Charon, Zephyr.`,
        },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(
      `Local AI endpoint returned HTTP ${res.status}. Make sure Ollama/LM Studio is running with CORS enabled.`,
    );
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('Local AI model returned an empty response.');
  }
  return JSON.parse(content) as AiStoryBreakdown;
}

export async function requestAiStoryBreakdown(params: {
  storyText: string;
  targetSceneCount: number; // 0 = AI decides
  targetDurationSeconds: number;
  aspectRatio: '9:16' | '16:9';
  visualMood: LightingMoodId;
  scriptMode?: AiScriptMode;
  providerConfig?: AiProviderConfig;
}): Promise<AiStoryBreakdown> {
  if (params.providerConfig?.provider === 'ollama_local') {
    return callLocalOllamaDirect({
      storyText: params.storyText,
      targetSceneCount: params.targetSceneCount,
      targetDurationSeconds: params.targetDurationSeconds,
      aspectRatio: params.aspectRatio,
      visualMood: params.visualMood,
      scriptMode: params.scriptMode,
      providerConfig: params.providerConfig,
    });
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.providerConfig?.apiKey.trim()) {
    headers['X-Provider-Api-Key'] = params.providerConfig.apiKey.trim();
  }

  const res = await fetch('/api/story/direct', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      storyText: params.storyText,
      targetSceneCount: params.targetSceneCount,
      targetDurationSeconds: params.targetDurationSeconds,
      aspectRatio: params.aspectRatio,
      visualMood: params.visualMood,
      scriptMode: params.scriptMode ?? 'auto',
      providerConfig: params.providerConfig
        ? {
            provider: params.providerConfig.provider,
            baseUrl: params.providerConfig.baseUrl || undefined,
            model: params.providerConfig.model || undefined,
          }
        : undefined,
    }),
  });
  const rawBody = await res.text();
  let data: { breakdown?: AiStoryBreakdown; error?: string; details?: string } = {};
  try {
    data = JSON.parse(rawBody) as typeof data;
  } catch {
    data = {};
  }
  if (!res.ok || !data.breakdown) {
    throw new Error(
      data.error ||
        data.details ||
        `AI Story Director returned HTTP ${res.status}. Please retry or try another AI provider.`,
    );
  }
  return data.breakdown;
}

export async function submitRenderJobSpec(payload: {
  projectId: string;
  projectTitle: string;
  schemaVersion: number;
  resolution: '1080x1920' | '720x1280' | '1280x720' | '1920x1080';
  fps: 24 | 30 | 60;
  format: 'mp4' | 'webm' | 'remotion_bundle';
  totalDuration: number;
  sceneCount: number;
}): Promise<{ error?: string; details?: string; jobSpecification?: unknown }> {
  const res = await fetch('/api/render/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as { error?: string; details?: string; jobSpecification?: unknown };
}
