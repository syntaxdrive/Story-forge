import type {
  CameraPresetType,
  EnvironmentPresetId,
  LightingMoodId,
} from '@/src/types/studio';

export interface ParsedStoryBeat {
  title: string;
  summary: string;
  environmentPreset: EnvironmentPresetId;
  lightingMood: LightingMoodId;
  duration: number;
  dialogueLines: Array<{ speaker: string; text: string }>;
  suggestedCamera: CameraPresetType;
}

function estimateSpeechSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(2.0, Number((words / 2.6 + 0.25).toFixed(2)));
}

export function parseStoryLocally(
  storyText: string,
  _targetDurationSeconds = 45,
): ParsedStoryBeat[] {
  const blocks = storyText
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  let chunks =
    blocks.length > 0
      ? blocks
      : [storyText.trim() || 'Two friends uncover a hidden secret in Brickwood Plaza.'];

  if (chunks.length <= 2) {
    const sentences = storyText
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (sentences.length >= 6) {
      const grouped: string[] = [];
      for (let i = 0; i < sentences.length; i += 2) {
        grouped.push(sentences.slice(i, i + 2).join(' '));
      }
      chunks = grouped;
    } else if (sentences.length >= 4) {
      chunks = sentences;
    } else {
      const premise = sentences[0] || chunks[0];
      const followUp = sentences[1] || 'Everyone stops to see what happens next.';
      const twist = sentences[2] || 'Wait—nobody expected what was inside.';
      chunks = [
        `Alex: Wait for it—${premise}`,
        `Maya: Hold on, look closer at that clue!`,
        `Alex: ${followUp}`,
        `Sam: Are you serious right now? Check outside the bakery!`,
        `Maya: ${twist}`,
        `Alex: Now the whole town knows—and everything changes from here!`,
      ];
    }
  }

  const limited = chunks.slice(0, 10);
  const envs: EnvironmentPresetId[] = ['town_plaza', 'main_street', 'cafe_corner'];
  const cams: CameraPresetType[] = [
    'punch_in',
    'whip_pan',
    'tracking',
    'reaction_closeup',
    'dolly_in',
    'orbit',
    'camera_shake',
  ];

  return limited.map((chunk, idx) => {
    const lower = chunk.toLowerCase();
    let environmentPreset: EnvironmentPresetId = envs[idx % envs.length];
    if (lower.includes('cafe') || lower.includes('coffee') || lower.includes('bakery')) {
      environmentPreset = 'cafe_corner';
    } else if (lower.includes('street') || lower.includes('road') || lower.includes('car')) {
      environmentPreset = 'main_street';
    } else if (lower.includes('plaza') || lower.includes('square') || lower.includes('hall')) {
      environmentPreset = 'town_plaza';
    }

    let lightingMood: LightingMoodId = 'daylight';
    if (lower.includes('night') || lower.includes('midnight') || lower.includes('dark')) {
      lightingMood = 'night_plaza';
    } else if (lower.includes('sunset') || lower.includes('evening') || lower.includes('golden')) {
      lightingMood = 'golden_hour';
    }

    const dialogueLines: Array<{ speaker: string; text: string }> = [];
    const lineRegex = /^([A-Z][a-zA-Z0-9 _-]{1,20}):\s*(.+)$/gm;
    let match: RegExpExecArray | null;
    while ((match = lineRegex.exec(chunk)) !== null) {
      dialogueLines.push({ speaker: match[1].trim(), text: match[2].trim() });
    }

    if (dialogueLines.length === 0 && chunk.trim().length > 0) {
      dialogueLines.push({
        speaker: idx % 2 === 0 ? 'Alex' : 'Maya',
        text: chunk.replace(/\s+/g, ' ').slice(0, 180),
      });
    }

    // Tight beat-matched duration so offline scenes don't drag with trailing pauses
    const spokenDur = dialogueLines.reduce(
      (acc, d) => acc + estimateSpeechSeconds(d.text) + 0.06,
      0.08,
    );

    const firstSentence = chunk.split(/[.!?]/)[0]?.trim() || `Beat ${idx + 1}`;
    const title =
      firstSentence.length > 32 ? `${firstSentence.slice(0, 30).trim()}…` : firstSentence;

    return {
      title: `${String(idx + 1).padStart(2, '0')}. ${title}`,
      summary: chunk.slice(0, 200),
      environmentPreset,
      lightingMood,
      duration: Math.max(2.2, Math.min(12, Number(spokenDur.toFixed(2)))),
      dialogueLines,
      suggestedCamera: cams[idx % cams.length],
    };
  });
}
