import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_EXTERNAL_AI_HOSTS = new Set([
  'api.groq.com',
  'api.openai.com',
  'openrouter.ai',
  'api.together.xyz',
]);

const DirectStoryRequestSchema = z.object({
  storyText: z.string().trim().min(2, 'Please enter at least 2 characters for your story idea or script.').max(14000),
  targetSceneCount: z.number().int().min(0).max(12).optional().default(0),
  targetDurationSeconds: z.number().int().min(12).max(65).optional().default(45),
  aspectRatio: z.enum(['9:16', '16:9']).optional().default('9:16'),
  visualMood: z.enum(['daylight', 'golden_hour', 'night_plaza']).optional().default('daylight'),
  scriptMode: z.enum(['auto', 'idea_to_script', 'strict_script']).optional().default('auto'),
  providerConfig: z
    .object({
      provider: z.enum(['gemini', 'groq', 'openai', 'openrouter', 'together']).default('gemini'),
      baseUrl: z.string().max(240).optional(),
      model: z.string().min(1).max(120).optional(),
    })
    .optional(),
});

const TtsGenerateSchema = z.object({
  text: z.string().trim().min(1, 'Dialogue text is required.').max(1500),
  voiceName: z.enum(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']).optional().default('Fenrir'),
  voiceStyle: z
    .string()
    .trim()
    .max(240)
    .optional()
    .default('Energetic, engaging YouTube Shorts storyteller with crisp natural pacing'),
});

const optStr = z.string().nullish().transform((v) => v ?? undefined);
const optNum = z.coerce.number().nullish().transform((v) => (v !== null && v !== undefined && Number.isFinite(v) ? v : undefined));

const AiBreakdownSchema = z.object({
  projectTitle: z.string().min(1).catch('AI Directed Story'),
  logline: z.string().nullish().transform((v) => v ?? ''),
  fullScript: optStr,
  characters: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      role: z.string().nullish().transform((v) => v ?? 'Cast'),
      skinColor: optStr,
      shirtColor: z.string().nullish().transform((v) => v ?? '#3b82f6'),
      pantsColor: z.string().nullish().transform((v) => v ?? '#1e293b'),
      hairColor: z.string().nullish().transform((v) => v ?? '#27272a'),
      accentColor: optStr,
      hairStyle: z.string().nullish().transform((v) => v ?? 'side_part'),
      accessory: optStr,
      bodyBuild: optStr,
      voiceName: optStr,
      voiceStyle: optStr,
    }),
  ).min(1),
  scenes: z.array(
    z.object({
      title: z.string().nullish().transform((v) => v ?? 'Scene'),
      summary: z.string().nullish().transform((v) => v ?? ''),
      scriptLine: optStr,
      environmentPreset: z.string().nullish().transform((v) => v ?? 'town_plaza'),
      lightingMood: z.string().nullish().transform((v) => v ?? 'daylight'),
      duration: z.coerce.number().catch(5),
      characterKeys: z.array(z.string()).nullish().transform((v) => v ?? []),
      props: z
        .array(
          z.object({
            kind: z.string(),
            name: optStr,
            offsetX: optNum,
            offsetZ: optNum,
            color: optStr,
          }),
        )
        .nullish()
        .transform((v) => v ?? undefined),
      characterPlacements: z
        .array(
          z.object({
            characterKey: z.string(),
            startX: z.coerce.number().catch(0),
            startZ: z.coerce.number().catch(0),
            facingCharacterKey: optStr,
          }),
        )
        .nullish()
        .transform((v) => v ?? undefined),
      cameraShots: z.array(
        z.object({
          preset: z.string(),
          startOffset: z.coerce.number().catch(0),
          duration: z.coerce.number().catch(2),
          targetCharacterKey: optStr,
        }),
      ).nullish().transform((v) => v ?? []),
      actions: z.array(
        z.object({
          characterKey: z.string(),
          actionType: z.string(),
          expression: optStr,
          targetCharacterKey: optStr,
          moveOffsetX: optNum,
          moveOffsetZ: optNum,
          startOffset: z.coerce.number().catch(0),
          duration: z.coerce.number().catch(2),
          dialogue: optStr,
          voiceName: optStr,
        }),
      ).nullish().transform((v) => v ?? []),
    }),
  ).min(1),
});

const RenderJobRequestSchema = z.object({
  projectId: z.string().min(1),
  projectTitle: z.string().min(1),
  schemaVersion: z.number().int().positive(),
  resolution: z.enum(['1080x1920', '720x1280', '1280x720', '1920x1080']),
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]),
  format: z.enum(['mp4', 'webm', 'remotion_bundle']),
  totalDuration: z.number().positive(),
  sceneCount: z.number().int().positive(),
});

const RenderInitSchema = z.object({
  projectTitle: z.string().min(1).max(120),
  width: z.number().int().min(320).max(3840),
  height: z.number().int().min(320).max(3840),
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]),
  totalFrames: z.number().int().min(1).max(12000),
  format: z.enum(['mp4', 'webm']),
});

interface ActiveRenderJob {
  jobId: string;
  dir: string;
  safeTitle: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  format: 'mp4' | 'webm';
  hasAudio: boolean;
  outputPath: string | null;
  createdAt: number;
}

const RENDER_ROOT = path.join(os.tmpdir(), 'storyforge-renders');
const activeRenderJobs = new Map<string, ActiveRenderJob>();

function isValidJobId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{8,64}$/.test(id);
}

function validateExternalAiBaseUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid AI provider base URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('External AI provider URLs proxied via server must use HTTPS.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Unsupported port on external AI provider URL.');
  }
  if (!ALLOWED_EXTERNAL_AI_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      `Host "${parsed.hostname}" is not in the server allowlist (Groq, OpenAI, OpenRouter, Together). For local Ollama, use the Local Ollama (100% Offline) mode.`,
    );
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${cleanPath}`;
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('Model returned invalid JSON.');
  }
}

function buildStoryDirectorPrompt(params: {
  storyText: string;
  targetSceneCount: number;
  targetDurationSeconds: number;
  aspectRatio: '9:16' | '16:9';
  visualMood: string;
  scriptMode: 'auto' | 'idea_to_script' | 'strict_script';
}): string {
  const sceneDirective =
    params.targetSceneCount > 0
      ? `Create exactly ${params.targetSceneCount} fast-paced scenes`
      : `Choose the optimal number of scenes (typically 5 to 7 crisp scenes based on story beats and tension shifts)`;

  const scriptInstruction =
    params.scriptMode === 'strict_script'
      ? 'Preserve the dialogue and plot beats of the script provided below faithfully while blocking camera shots and character actions to match every line.'
      : params.scriptMode === 'idea_to_script'
        ? 'Write a complete, snappy, high-retention spoken script (fullScript AND per-action dialogue, ~2.5 words/sec total) based on the premise below, starting with a 3-second hook, conflict, twist, and payoff.'
        : 'If the input is a short premise or idea, first write a complete high-retention spoken script (fullScript, ~2.5 words/sec total); if a full script is given, direct it tightly with zero filler.';

  return `${sceneDirective} for an animated 3D block-character video formatted for ${
    params.aspectRatio === '9:16'
      ? 'YouTube Shorts (9:16 vertical, fast-paced, ZERO dead air between lines or scenes)'
      : 'Widescreen (16:9)'
  }.

Source idea or script:
"""
${params.storyText}
"""

Requirements:
1. SCRIPT & PACING: ${scriptInstruction}
   - Target total duration ~${params.targetDurationSeconds} seconds across all scenes.
   - ZERO dead pauses: start actions/dialogue at startOffset 0.04s, keep beats back-to-back (~0.05s gaps), and set each scene's duration strictly equal to the end of its last spoken beat (~2.5 spoken words per second).
2. INTENTIONAL CHARACTER DESIGN (2–4 distinct characters):
   - Give every character purposeful visual contrast matching their role: distinct skinColor, shirtColor, pantsColor, hairColor, accentColor (6-digit hex), hairStyle ("block_short" | "side_part" | "bob_cut" | "cap" | "spiky" | "ponytail" | "beanie"), accessory ("none" | "backpack" | "glasses" | "vest" | "apron" | "scarf" | "headphones" | "satchel"), bodyBuild ("standard" | "tall" | "compact" | "athletic"), and Neural voiceName ("Fenrir" | "Puck" | "Kore" | "Charon" | "Zephyr").
3. STAGING, PROPS & SYNCHRONIZED MOVEMENT:
   - Environments MUST be from: "town_plaza", "main_street", "cafe_corner".
   - Lighting moods: preferred "${params.visualMood}", or shift between "daylight", "golden_hour", "night_plaza" for story progression.
   - Provide 'characterPlacements' ('startX', 'startZ' in -3.5..3.5, 'facingCharacterKey') so characters stand naturally and face who they talk to!
   - Include relevant 'props' ('kind' from "bench" | "crate" | "hydrant" | "lamppost" | "compact_car" | "cafe_table" | "trash_bin" | "mystery_parcel" | "blueprint_scroll" | "coffee_cup", 'offsetX', 'offsetZ').
   - Actions MUST be from: "idle" | "walk" | "run" | "talk" | "wave" | "turn" | "point" | "react" | "celebrate" | "inspect". Set 'targetCharacterKey' so speakers face their listener, 'moveOffsetX'/'moveOffsetZ' when walking/running, and 'expression' ("neutral" | "happy" | "surprised" | "determined" | "worried" | "excited") matching emotion!
4. SCRIPT-LOCKED CAMERA DIRECTOR:
   - Camera presets MUST be from: "establishing" | "punch_in" | "punch_out" | "dolly_in" | "tracking" | "orbit" | "reaction_closeup" | "whip_pan" | "camera_shake".
   - Keep summaries to 1 short sentence and include 1–2 actions + 2 camera shots per scene anchored to the active 'targetCharacterKey' (use 'punch_in' / 'reaction_closeup' on speakers, 'tracking' on walking/running, 'whip_pan' when cutting to another character).`;
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
      if (stderr.length > 8000) stderr = stderr.slice(-8000);
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-500)}`));
    });
  });
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|ETIMEDOUT|ECONNRESET|fetch failed|temporarily/i.test(
    msg,
  );
}

function formatFriendlyGeminiError(err: unknown, fallbackLabel: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)) {
    return 'Gemini API key error (invalid or lacking permission). Check GEMINI_API_KEY in Settings > Secrets.';
  }
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) {
    return 'Gemini is temporarily busy due to high demand. Please click retry in a moment or choose Groq / Local Ollama.';
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return 'Gemini rate/quota limit reached (429). Wait a few seconds and retry, or check your quota in Settings > Secrets.';
  }
  return `${fallbackLabel}: ${raw}`;
}

async function runWithModelFallback<T>(
  models: string[],
  runner: (model: string, attempt: number) => Promise<T>,
): Promise<{ result: T; modelUsed: string }> {
  let lastErr: unknown;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    try {
      const result = await runner(model, i);
      return { result, modelUsed: model };
    } catch (err) {
      lastErr = err;
      if (!isTransientGeminiError(err) || i === models.length - 1) {
        throw err;
      }
      const delayMs = 600 * (i + 1);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

async function startServer() {
  await fsp.mkdir(RENDER_ROOT, { recursive: true });

  // Periodically prune expired render directories (> 20 mins)
  setInterval(() => {
    const cutoff = Date.now() - 20 * 60 * 1000;
    for (const [id, job] of activeRenderJobs.entries()) {
      if (job.createdAt < cutoff) {
        activeRenderJobs.delete(id);
        void fsp.rm(job.dir, { recursive: true, force: true });
      }
    }
  }, 5 * 60 * 1000).unref();

  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '4mb' }));

  // Health & capability endpoint
  app.get('/api/health', (_req, res) => {
    const aiReady = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    );
    const groqReady = Boolean(process.env.GROQ_API_KEY);
    res.json({
      ok: true,
      aiConfigured: aiReady,
      groqConfigured: groqReady,
      ttsConfigured: aiReady,
      renderWorkerConfigured: true,
      renderPipelineMode: 'ffmpeg_server_worker',
    });
  });

  // AI Story Director endpoint (supports Gemini AI + Groq / OpenAI-compatible providers)
  app.post('/api/story/direct', async (req, res) => {
    const parsed = DirectStoryRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid story director request.',
        details: parsed.error.issues.map((i) => i.message).join('; '),
      });
      return;
    }

    const {
      storyText,
      targetSceneCount,
      targetDurationSeconds,
      aspectRatio,
      visualMood,
      scriptMode,
      providerConfig,
    } = parsed.data;
    const provider = providerConfig?.provider ?? 'gemini';
    const userPrompt = buildStoryDirectorPrompt({
      storyText,
      targetSceneCount,
      targetDurationSeconds,
      aspectRatio,
      visualMood,
      scriptMode,
    });

    if (provider === 'gemini') {
      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Select Groq / Custom AI API, Local Ollama, or set GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      try {
        const storySchema = {
          type: Type.OBJECT,
          properties: {
            projectTitle: { type: Type.STRING },
            logline: { type: Type.STRING },
            fullScript: { type: Type.STRING },
            characters: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  key: { type: Type.STRING },
                  name: { type: Type.STRING },
                  role: { type: Type.STRING },
                  skinColor: { type: Type.STRING },
                  shirtColor: { type: Type.STRING },
                  pantsColor: { type: Type.STRING },
                  hairColor: { type: Type.STRING },
                  accentColor: { type: Type.STRING },
                  hairStyle: { type: Type.STRING },
                  accessory: { type: Type.STRING },
                  bodyBuild: { type: Type.STRING },
                  voiceName: { type: Type.STRING },
                  voiceStyle: { type: Type.STRING },
                },
                required: [
                  'key',
                  'name',
                  'role',
                  'shirtColor',
                  'pantsColor',
                  'hairColor',
                  'hairStyle',
                ],
              },
            },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  scriptLine: { type: Type.STRING },
                  environmentPreset: { type: Type.STRING },
                  lightingMood: { type: Type.STRING },
                  duration: { type: Type.NUMBER },
                  characterKeys: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  props: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        kind: { type: Type.STRING },
                        name: { type: Type.STRING },
                        offsetX: { type: Type.NUMBER },
                        offsetZ: { type: Type.NUMBER },
                        color: { type: Type.STRING },
                      },
                      required: ['kind'],
                    },
                  },
                  characterPlacements: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        characterKey: { type: Type.STRING },
                        startX: { type: Type.NUMBER },
                        startZ: { type: Type.NUMBER },
                        facingCharacterKey: { type: Type.STRING },
                      },
                      required: ['characterKey', 'startX', 'startZ'],
                    },
                  },
                  cameraShots: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        preset: { type: Type.STRING },
                        startOffset: { type: Type.NUMBER },
                        duration: { type: Type.NUMBER },
                        targetCharacterKey: { type: Type.STRING },
                      },
                      required: ['preset', 'startOffset', 'duration'],
                    },
                  },
                  actions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        characterKey: { type: Type.STRING },
                        actionType: { type: Type.STRING },
                        expression: { type: Type.STRING },
                        targetCharacterKey: { type: Type.STRING },
                        moveOffsetX: { type: Type.NUMBER },
                        moveOffsetZ: { type: Type.NUMBER },
                        startOffset: { type: Type.NUMBER },
                        duration: { type: Type.NUMBER },
                        dialogue: { type: Type.STRING },
                        voiceName: { type: Type.STRING },
                      },
                      required: ['characterKey', 'actionType', 'startOffset', 'duration'],
                    },
                  },
                },
                required: [
                  'title',
                  'summary',
                  'environmentPreset',
                  'lightingMood',
                  'duration',
                  'characterKeys',
                  'cameraShots',
                  'actions',
                ],
              },
            },
          },
          required: ['projectTitle', 'logline', 'characters', 'scenes'],
        };

        const { result: response, modelUsed } = await runWithModelFallback(
          ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
          (model) =>
            ai.models.generateContent({
              model,
              contents: userPrompt,
              config: {
                systemInstruction:
                  'You are a senior YouTube Shorts & 3D animation director for block-style low-poly town storytelling. Be concise and return strictly valid JSON matching the schema.',
                responseMimeType: 'application/json',
                thinkingConfig: {
                  thinkingLevel:
                    model === 'gemini-3.1-flash-lite'
                      ? ThinkingLevel.MINIMAL
                      : ThinkingLevel.LOW,
                },
                responseSchema: storySchema,
              },
            }),
        );

        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          res.status(502).json({ error: 'Gemini returned an empty response.' });
          return;
        }

        const validated = AiBreakdownSchema.safeParse(extractJsonObject(rawText));
        if (!validated.success) {
          res.status(502).json({
            error: 'Gemini breakdown did not match expected schema.',
            details: validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
          });
          return;
        }
        res.json({ breakdown: validated.data, providerUsed: `gemini:${modelUsed}` });
        return;
      } catch (err: unknown) {
        console.error('[AI Story Director Error]', err);
        const status = isTransientGeminiError(err) ? 503 : 502;
        res.status(status).json({
          error: formatFriendlyGeminiError(err, 'AI Story Director failed'),
        });
        return;
      }
    }

    // External OpenAI-Compatible Providers (Groq, OpenAI, OpenRouter, Together)
    const defaultUrls: Record<string, string> = {
      groq: 'https://api.groq.com/openai/v1',
      openai: 'https://api.openai.com/v1',
      openrouter: 'https://openrouter.ai/api/v1',
      together: 'https://api.together.xyz/v1',
    };
    const defaultModels: Record<string, string> = {
      groq: 'llama-3.3-70b-versatile',
      openai: 'gpt-4o-mini',
      openrouter: 'meta-llama/llama-3.3-70b-instruct',
      together: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    };

    const headerKey = req.header('x-provider-api-key')?.trim() || '';
    const envKey = provider === 'groq' ? (process.env.GROQ_API_KEY?.trim() ?? '') : '';
    const apiKey = headerKey || envKey;

    if (!apiKey) {
      res.status(400).json({
        error: `Missing API key for ${provider.toUpperCase()}. Enter your API key in the AI Provider settings or configure it on the server.`,
      });
      return;
    }

    let safeBaseUrl: string;
    try {
      safeBaseUrl = validateExternalAiBaseUrl(providerConfig?.baseUrl || defaultUrls[provider]);
    } catch (err: unknown) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid provider URL.',
      });
      return;
    }

    const modelName = providerConfig?.model?.trim() || defaultModels[provider];
    const jsonShapeExample = `{
  "projectTitle": "string",
  "logline": "string",
  "fullScript": "Alex: Line 1\\n\\nMaya: Line 2",
  "characters": [
    { "key": "char_1", "name": "Alex", "role": "Courier", "skinColor": "#f1c29b", "shirtColor": "#2563eb", "pantsColor": "#1e293b", "hairColor": "#2c1d11", "accentColor": "#38bdf8", "hairStyle": "side_part", "accessory": "backpack", "bodyBuild": "athletic", "voiceName": "Fenrir" }
  ],
  "scenes": [
    {
      "title": "01. Hook",
      "summary": "string",
      "environmentPreset": "town_plaza | main_street | cafe_corner",
      "lightingMood": "daylight | golden_hour | night_plaza",
      "duration": 5.5,
      "characterKeys": ["char_1", "char_2"],
      "props": [{ "kind": "mystery_parcel", "name": "Parcel", "offsetX": 0, "offsetZ": -0.6 }],
      "characterPlacements": [{ "characterKey": "char_1", "startX": -1.2, "startZ": 0.1, "facingCharacterKey": "char_2" }],
      "cameraShots": [{ "preset": "punch_in", "startOffset": 0, "duration": 2.5, "targetCharacterKey": "char_1" }],
      "actions": [{ "characterKey": "char_1", "actionType": "talk", "expression": "excited", "targetCharacterKey": "char_2", "startOffset": 0.04, "duration": 2.5, "dialogue": "Spoken line", "voiceName": "Fenrir" }]
    }
  ]
}`;

    try {
      const upstreamRes = await fetch(`${safeBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: modelName,
          temperature: 0.7,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: `You are a senior YouTube Shorts & 3D animation director. Return ONLY strictly valid JSON matching this exact shape:\n${jsonShapeExample}`,
            },
            {
              role: 'user',
              content: userPrompt,
            },
          ],
        }),
      });

      const data = (await upstreamRes.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      };

      if (!upstreamRes.ok) {
        res.status(502).json({
          error:
            data.error?.message ||
            `${provider.toUpperCase()} API returned HTTP ${upstreamRes.status}.`,
        });
        return;
      }

      const content = data.choices?.[0]?.message?.content?.trim();
      if (!content) {
        res.status(502).json({ error: `${provider.toUpperCase()} returned an empty response.` });
        return;
      }

      const validated = AiBreakdownSchema.safeParse(extractJsonObject(content));
      if (!validated.success) {
        res.status(502).json({
          error: `${provider.toUpperCase()} returned JSON missing required scene fields.`,
          details: validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
        });
        return;
      }

      res.json({ breakdown: validated.data, providerUsed: `${provider}:${modelName}` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'External AI request failed.';
      console.error(`[AI Story Director ${provider} Error]`, msg);
      res.status(502).json({ error: msg });
    }
  });

  // Neural Text-to-Speech endpoint (Gemini 3.8 TTS for natural YouTube creator voices)
  app.post('/api/tts/generate', async (req, res) => {
    const parsed = TtsGenerateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid TTS generation request.',
        details: parsed.error.issues.map((i) => i.message).join('; '),
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server for Neural TTS. Add it in Settings > Secrets.',
      });
      return;
    }

    const { text, voiceName, voiceStyle } = parsed.data;
    const usesExpressiveTags = /<(laugh|gasp|breath|sigh)>|\|[a-z]+\|/i.test(text);
    const ttsModel = usesExpressiveTags ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';

    try {
      const ttsModels =
        ttsModel === 'gemini-3.8-flash-tts'
          ? ['gemini-3.8-flash-tts', 'gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']
          : ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-lite-tts'];

      const { result: response, modelUsed } = await runWithModelFallback(ttsModels, (model) =>
        ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text,
                  speechMetadata: {
                    style: voiceStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Neural TTS returned no audio payload.' });
        return;
      }

      const wavBuffer = Buffer.from(base64Audio, 'base64');
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('X-TTS-Model', modelUsed);
      res.send(wavBuffer);
    } catch (err: unknown) {
      const message = formatFriendlyGeminiError(err, 'Neural TTS generation failed');
      console.error('[Neural TTS Error]', message);
      res.status(isTransientGeminiError(err) ? 503 : 502).json({ error: message });
    }
  });

  // FFmpeg Server Render Pipeline
  app.post('/api/render/jobs/init', async (req, res) => {
    const parsed = RenderInitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid render initialization payload.',
        details: parsed.error.issues.map((i) => i.message).join('; '),
      });
      return;
    }

    const jobId = `job_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const jobDir = path.join(RENDER_ROOT, jobId);
    await fsp.mkdir(jobDir, { recursive: true });

    const safeTitle =
      parsed.data.projectTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'storyforge-video';

    const job: ActiveRenderJob = {
      jobId,
      dir: jobDir,
      safeTitle,
      width: parsed.data.width,
      height: parsed.data.height,
      fps: parsed.data.fps,
      totalFrames: parsed.data.totalFrames,
      format: parsed.data.format,
      hasAudio: false,
      outputPath: null,
      createdAt: Date.now(),
    };
    activeRenderJobs.set(jobId, job);
    res.json({ jobId });
  });

  app.post(
    '/api/render/jobs/:jobId/frames/:frameIndex',
    express.raw({ type: ['image/jpeg', 'image/png', 'application/octet-stream'], limit: '15mb' }),
    async (req, res) => {
      const { jobId, frameIndex } = req.params;
      if (!isValidJobId(jobId)) {
        res.status(400).json({ error: 'Invalid jobId.' });
        return;
      }
      const job = activeRenderJobs.get(jobId);
      if (!job) {
        res.status(404).json({ error: 'Render job not found.' });
        return;
      }
      const idx = Number(frameIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx >= job.totalFrames) {
        res.status(400).json({ error: 'Invalid frame index.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Empty frame buffer.' });
        return;
      }
      const frameFile = path.join(job.dir, `frame_${String(idx).padStart(6, '0')}.jpg`);
      await fsp.writeFile(frameFile, req.body);
      res.json({ ok: true, frameIndex: idx });
    },
  );

  app.post(
    '/api/render/jobs/:jobId/audio',
    express.raw({ type: ['audio/wav', 'application/octet-stream'], limit: '60mb' }),
    async (req, res) => {
      const { jobId } = req.params;
      if (!isValidJobId(jobId)) {
        res.status(400).json({ error: 'Invalid jobId.' });
        return;
      }
      const job = activeRenderJobs.get(jobId);
      if (!job) {
        res.status(404).json({ error: 'Render job not found.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length < 44) {
        res.status(400).json({ error: 'Invalid WAV audio payload.' });
        return;
      }
      await fsp.writeFile(path.join(job.dir, 'audio.wav'), req.body);
      job.hasAudio = true;
      res.json({ ok: true });
    },
  );

  app.post('/api/render/jobs/:jobId/finalize', async (req, res) => {
    const { jobId } = req.params;
    if (!isValidJobId(jobId)) {
      res.status(400).json({ error: 'Invalid jobId.' });
      return;
    }
    const job = activeRenderJobs.get(jobId);
    if (!job) {
      res.status(404).json({ error: 'Render job not found.' });
      return;
    }

    const inputPattern = path.join(job.dir, 'frame_%06d.jpg');
    const audioPath = path.join(job.dir, 'audio.wav');
    const outExt = job.format === 'webm' ? 'webm' : 'mp4';
    const outputPath = path.join(job.dir, `output.${outExt}`);

    const evenW = job.width % 2 === 0 ? job.width : job.width - 1;
    const evenH = job.height % 2 === 0 ? job.height : job.height - 1;

    const args: string[] = ['-y', '-framerate', String(job.fps), '-i', inputPattern];

    if (job.hasAudio && fs.existsSync(audioPath)) {
      args.push('-i', audioPath);
    }

    args.push('-vf', `scale=${evenW}:${evenH}`);

    if (outExt === 'mp4') {
      args.push(
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '20',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
      );
      if (job.hasAudio && fs.existsSync(audioPath)) {
        args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
      }
    } else {
      args.push('-c:v', 'libvpx', '-b:v', '3500k', '-crf', '18');
      if (job.hasAudio && fs.existsSync(audioPath)) {
        args.push('-c:a', 'libvorbis', '-b:a', '160k', '-shortest');
      }
    }

    args.push(outputPath);

    try {
      await runFfmpeg(args);
      const stat = await fsp.stat(outputPath);
      job.outputPath = outputPath;
      res.json({
        ok: true,
        format: outExt,
        sizeBytes: stat.size,
        videoUrl: `/api/render/jobs/${jobId}/video`,
        downloadUrl: `/api/render/jobs/${jobId}/video?download=1`,
        fileName: `${job.safeTitle}.${outExt}`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'FFmpeg encoding failed.';
      console.error('[Render Finalize Error]', err);
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/render/jobs/:jobId/video', (req, res) => {
    const { jobId } = req.params;
    if (!isValidJobId(jobId)) {
      res.status(400).send('Invalid jobId.');
      return;
    }
    const job = activeRenderJobs.get(jobId);
    if (!job || !job.outputPath || !fs.existsSync(job.outputPath)) {
      res.status(404).send('Rendered video not found.');
      return;
    }
    const ext = job.format === 'webm' ? 'webm' : 'mp4';
    res.type(ext === 'mp4' ? 'video/mp4' : 'video/webm');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${job.safeTitle}.${ext}"`);
    }
    res.sendFile(job.outputPath);
  });

  app.delete('/api/render/jobs/:jobId', async (req, res) => {
    const { jobId } = req.params;
    if (!isValidJobId(jobId)) {
      res.status(400).json({ error: 'Invalid jobId.' });
      return;
    }
    const job = activeRenderJobs.get(jobId);
    if (job) {
      activeRenderJobs.delete(jobId);
      await fsp.rm(job.dir, { recursive: true, force: true });
    }
    res.json({ ok: true });
  });

  // Render Job Spec validation endpoint
  app.post('/api/render/jobs', (req, res) => {
    const parsed = RenderJobRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid render job payload.',
        details: parsed.error.issues.map((i) => i.message).join('; '),
      });
      return;
    }

    res.json({
      ok: true,
      jobSpecification: {
        ...parsed.data,
        workerTarget: 'ffmpeg-server-worker',
        deterministicTimelineRequired: true,
        status: 'ready',
      },
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`StoryForge Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StoryForge Studio server:', err);
  process.exit(1);
});
