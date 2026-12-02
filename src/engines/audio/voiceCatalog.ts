import type { NeuralVoiceId } from '@/src/types/studio';

export interface YouTubeVoicePreset {
  id: NeuralVoiceId;
  label: string;
  persona: string;
  defaultStyle: string;
  openaiEquivalent: string;
}

export const YOUTUBE_VOICE_PRESETS: YouTubeVoicePreset[] = [
  {
    id: 'Fenrir',
    label: 'Adam / Bold Shorts Storyteller',
    persona: 'Punchy, viral YouTube Shorts & Reddit story narrator',
    defaultStyle:
      'Energetic, engaging YouTube Shorts storyteller with clear emphasis and brisk natural pacing',
    openaiEquivalent: 'onyx',
  },
  {
    id: 'Puck',
    label: 'Alex / Upbeat Creator',
    persona: 'Bright, expressive male character & reaction voice',
    defaultStyle: 'Upbeat, conversational YouTube creator with lively inflection',
    openaiEquivalent: 'echo',
  },
  {
    id: 'Kore',
    label: 'Maya / Crisp Host',
    persona: 'Clear, modern female explainer & dialogue voice',
    defaultStyle: 'Clear, expressive, natural storytelling host with crisp articulation',
    openaiEquivalent: 'nova',
  },
  {
    id: 'Charon',
    label: 'Marcus / Deep Mystery Narrator',
    persona: 'Rich, dramatic documentary & twist narrator',
    defaultStyle: 'Deep, calm, dramatic YouTube mystery narrator with steady pacing',
    openaiEquivalent: 'ash',
  },
  {
    id: 'Zephyr',
    label: 'Sam / Warm Conversational',
    persona: 'Warm, relatable friendly narrator',
    defaultStyle: 'Warm, natural, friendly storyteller speaking to camera',
    openaiEquivalent: 'alloy',
  },
];

export const VOICE_STYLE_PRESETS = [
  'Energetic, engaging YouTube Shorts storyteller with crisp pacing',
  'Dramatic, suspenseful YouTube mystery narrator',
  'Warm, conversational, friendly creator voice',
  'Excited fast-paced reaction with high energy',
  'Calm, clear educational explainer',
] as const;

export function pickDefaultVoiceForSpeaker(speakerName?: string): NeuralVoiceId {
  const lower = (speakerName ?? '').toLowerCase();
  if (!lower || lower.includes('narrator') || lower.includes('story')) return 'Fenrir';
  if (
    lower.includes('maya') ||
    lower.includes('sarah') ||
    lower.includes('elena') ||
    lower.includes('emma') ||
    lower.includes('lily') ||
    lower.includes('ava')
  ) {
    return 'Kore';
  }
  if (lower.includes('marcus') || lower.includes('detective') || lower.includes('clockmaker')) {
    return 'Charon';
  }
  if (lower.includes('sam') || lower.includes('leo')) {
    return 'Zephyr';
  }
  return 'Puck';
}
