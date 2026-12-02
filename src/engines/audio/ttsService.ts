import {
  getTtsAudioFromIndexedDb,
  saveTtsAudioToIndexedDb,
} from '@/src/project/persistence/indexedDbStore';
import {
  pickDefaultVoiceForSpeaker,
  VOICE_STYLE_PRESETS,
} from '@/src/engines/audio/voiceCatalog';
import type { AudioCueEvent, StoryForgeProject } from '@/src/types/studio';

export function makeTtsCacheKey(
  text: string,
  voiceName: string,
  voiceStyle: string,
): string {
  const input = `${voiceName}|${voiceStyle}|${text.trim()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `tts_${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

export function parseWavDurationSeconds(buffer: ArrayBuffer): number {
  if (buffer.byteLength < 44) return 2;
  const view = new DataView(buffer);
  const byteRate = view.getUint32(28, true);
  if (byteRate <= 0) return 2;
  const dataSize = Math.max(0, buffer.byteLength - 44);
  return Math.max(0.4, Number((dataSize / byteRate).toFixed(2)));
}

export async function generateAndCacheTtsForCue(
  cue: AudioCueEvent,
): Promise<{
  cacheKey: string;
  voiceName: string;
  voiceStyle: string;
  durationSeconds: number;
  wavBuffer: ArrayBuffer;
  fromCache: boolean;
}> {
  const text = (cue.text ?? '').trim();
  if (!text) {
    throw new Error('Dialogue cue has no text to synthesize.');
  }
  const voiceName = cue.voiceName || pickDefaultVoiceForSpeaker(cue.speakerName);
  const voiceStyle = cue.voiceStyle || VOICE_STYLE_PRESETS[0];
  const cacheKey = makeTtsCacheKey(text, voiceName, voiceStyle);

  const existing = await getTtsAudioFromIndexedDb(cacheKey);
  if (existing) {
    return {
      cacheKey,
      voiceName,
      voiceStyle,
      durationSeconds: existing.durationSeconds,
      wavBuffer: existing.wavBuffer,
      fromCache: true,
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(
      'You are offline and this voice clip is not cached yet. Connect once to generate it, then it will play offline automatically.',
    );
  }

  const res = await fetch('/api/tts/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voiceName, voiceStyle }),
  });

  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errJson.error || `Neural TTS request failed (${res.status}).`);
  }

  const wavBuffer = await res.arrayBuffer();
  const durationSeconds = parseWavDurationSeconds(wavBuffer);

  await saveTtsAudioToIndexedDb({
    cacheKey,
    wavBuffer,
    mimeType: 'audio/wav',
    durationSeconds,
    voiceName,
    updatedAt: new Date().toISOString(),
  });

  return {
    cacheKey,
    voiceName,
    voiceStyle,
    durationSeconds,
    wavBuffer,
    fromCache: false,
  };
}

export async function getCachedCueWav(cue: AudioCueEvent): Promise<ArrayBuffer | null> {
  if (cue.type !== 'dialogue' || !cue.text?.trim()) return null;
  if (cue.ttsCacheKey) {
    const byKey = await getTtsAudioFromIndexedDb(cue.ttsCacheKey);
    if (byKey) return byKey.wavBuffer;
  }
  const voiceName = cue.voiceName || pickDefaultVoiceForSpeaker(cue.speakerName);
  const voiceStyle = cue.voiceStyle || VOICE_STYLE_PRESETS[0];
  const derivedKey = makeTtsCacheKey(cue.text, voiceName, voiceStyle);
  const byDerived = await getTtsAudioFromIndexedDb(derivedKey);
  return byDerived?.wavBuffer ?? null;
}

export async function generateMissingProjectVoices(
  project: StoryForgeProject,
  onProgress?: (done: number, total: number, label: string) => void,
): Promise<{
  updatedProject: StoryForgeProject;
  generatedCount: number;
  cachedCount: number;
}> {
  const dialogueCues: Array<{ sceneId: string; cue: AudioCueEvent }> = [];
  for (const scene of project.scenes) {
    const ordered = scene.audioEvents
      .filter((c) => c.type === 'dialogue' && c.text?.trim())
      .slice()
      .sort((a, b) => a.startTime - b.startTime);
    for (const cue of ordered) {
      dialogueCues.push({ sceneId: scene.id, cue });
    }
  }

  let generatedCount = 0;
  let cachedCount = 0;
  const updates = new Map<
    string,
    { cacheKey: string; voiceName: string; voiceStyle: string; durationSeconds: number }
  >();

  for (let i = 0; i < dialogueCues.length; i++) {
    const { cue } = dialogueCues[i];
    onProgress?.(
      i,
      dialogueCues.length,
      `${cue.speakerName || 'Narrator'}: "${(cue.text || '').slice(0, 32)}…"`,
    );
    const result = await generateAndCacheTtsForCue(cue);
    if (result.fromCache) cachedCount++;
    else generatedCount++;
    updates.set(cue.id, {
      cacheKey: result.cacheKey,
      voiceName: result.voiceName,
      voiceStyle: result.voiceStyle,
      durationSeconds: result.durationSeconds,
    });
  }

  onProgress?.(dialogueCues.length, dialogueCues.length, 'Voices synced to timeline with zero pauses.');

  // Tighten every scene's timing around actual Neural TTS durations so there are no awkward pauses
  const updatedScenes = project.scenes.map((scene) => {
    const dialoguesSorted = scene.audioEvents
      .filter((c) => c.type === 'dialogue' && updates.has(c.id))
      .slice()
      .sort((a, b) => a.startTime - b.startTime);

    const cueTimingRemap = new Map<
      string,
      { oldStart: number; oldEnd: number; newStart: number; newDur: number; speakerName?: string }
    >();

    let cursor = dialoguesSorted.length > 0 ? Math.min(0.06, dialoguesSorted[0].startTime) : 0.04;
    for (const dCue of dialoguesSorted) {
      const upd = updates.get(dCue.id);
      if (!upd) continue;
      const fittedDur = Math.max(0.65, Number((upd.durationSeconds + 0.04).toFixed(2)));
      const newStart = Number(cursor.toFixed(2));
      cueTimingRemap.set(dCue.id, {
        oldStart: dCue.startTime,
        oldEnd: dCue.startTime + dCue.duration,
        newStart,
        newDur: fittedDur,
        speakerName: dCue.speakerName,
      });
      cursor = newStart + fittedDur + 0.05; // crisp 50ms breath between lines
    }

    const audioEvents = scene.audioEvents.map((cue) => {
      const upd = updates.get(cue.id);
      const remap = cueTimingRemap.get(cue.id);
      if (!upd || !remap) return cue;
      return {
        ...cue,
        startTime: remap.newStart,
        duration: remap.newDur,
        voiceName: upd.voiceName,
        voiceStyle: upd.voiceStyle,
        ttsCacheKey: upd.cacheKey,
        ttsDuration: upd.durationSeconds,
      };
    });

    const lastDialogueEnd =
      dialoguesSorted.length > 0
        ? Math.max(
            ...dialoguesSorted.map((c) => {
              const r = cueTimingRemap.get(c.id);
              return r ? r.newStart + r.newDur : c.startTime + c.duration;
            }),
          )
        : 0;

    // Align animation events to matched spoken lines and clamp cleanly to scene duration
    const remappedValues = Array.from(cueTimingRemap.values());
    const alignedAnimations = scene.animationEvents.map((anim) => {
      // Find matching dialogue line close to this animation event's start window
      const matched = remappedValues.find(
        (r) =>
          Math.abs(r.oldStart - anim.startTime) < 0.75 ||
          (anim.startTime >= r.oldStart - 0.3 && anim.startTime <= r.oldEnd),
      );
      if (matched && (anim.action === 'talk' || anim.action === 'point' || anim.action === 'react' || anim.action === 'celebrate')) {
        return {
          ...anim,
          startTime: matched.newStart,
          duration: Math.max(0.5, matched.newDur),
        };
      }
      return anim;
    });

    const maxAnimEnd =
      alignedAnimations.length > 0
        ? Math.max(...alignedAnimations.map((a) => a.startTime + a.duration))
        : 0;

    const targetSceneDuration =
      lastDialogueEnd > 0
        ? Math.max(1.8, Math.min(20, Number((lastDialogueEnd + 0.06).toFixed(2))))
        : Math.max(1.8, Math.min(20, Number((Math.max(maxAnimEnd, scene.duration) + 0.05).toFixed(2))));

    // Clamp & scale camera events proportionally so camera choreography fits the exact trimmed scene
    const timeScale = scene.duration > 0.2 ? targetSceneDuration / scene.duration : 1;
    const sortedCams = scene.cameraEvents.slice().sort((a, b) => a.startTime - b.startTime);
    const trimmedCams = sortedCams.map((cam, idx) => {
      const scaledStart = Number((cam.startTime * timeScale).toFixed(2));
      const isLast = idx === sortedCams.length - 1;
      const nextScaledStart =
        !isLast ? Number((sortedCams[idx + 1].startTime * timeScale).toFixed(2)) : targetSceneDuration;
      const dur = Math.max(0.4, Number((nextScaledStart - scaledStart).toFixed(2)));
      return {
        ...cam,
        startTime: Math.min(targetSceneDuration - 0.35, scaledStart),
        duration: dur,
      };
    });

    const clampedAnimations = alignedAnimations
      .filter((a) => a.startTime < targetSceneDuration - 0.1)
      .map((a) => ({
        ...a,
        duration: Math.max(
          0.35,
          Number(Math.min(a.duration, targetSceneDuration - a.startTime).toFixed(2)),
        ),
      }));

    return {
      ...scene,
      duration: targetSceneDuration,
      animationEvents: clampedAnimations,
      cameraEvents: trimmedCams,
      audioEvents,
    };
  });

  return {
    updatedProject: {
      ...project,
      scenes: updatedScenes,
      updatedAt: new Date().toISOString(),
    },
    generatedCount,
    cachedCount,
  };
}
