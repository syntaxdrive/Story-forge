import type { StoryForgeProject } from '@/src/types/studio';
import {
  computeSceneSpans,
  getTotalProjectDuration,
} from '@/src/engines/timeline/TimelineEngine';
import { getCachedCueWav } from '@/src/engines/audio/ttsService';

function encodeWavFromAudioBuffer(buffer: AudioBuffer): ArrayBuffer {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return out;
}

export async function renderProjectAudioBuffer(
  project: StoryForgeProject,
  muted = false,
): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const duration = Math.max(0.5, getTotalProjectDuration(project));
  const totalSamples = Math.ceil(duration * sampleRate);

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (!OfflineCtx) {
    throw new Error('OfflineAudioContext is not supported in this browser.');
  }

  const ctx = new OfflineCtx(2, totalSamples, sampleRate);

  if (!muted) {
    const spans = computeSceneSpans(project.scenes);
    for (const span of spans) {
      for (const cue of span.scene.audioEvents) {
        const start = span.startTime + cue.startTime;
        if (start >= duration) continue;
        const vol = Math.max(0.05, Math.min(1, cue.volume * 0.85));

        if (cue.type === 'sfx_chime') {
          scheduleTone(ctx, 660, start, 0.25, 'sine', vol * 0.35);
          scheduleTone(ctx, 880, start + 0.09, 0.32, 'sine', vol * 0.28);
        } else if (cue.type === 'sfx_whoosh') {
          scheduleSweep(ctx, 340, 110, start, Math.min(0.4, cue.duration), vol * 0.32);
        } else if (cue.type === 'sfx_footstep') {
          scheduleNoiseBurst(ctx, start, 0.08, 240, vol * 0.32);
        } else if (cue.type === 'ambience_town') {
          scheduleTone(ctx, 196, start, Math.min(1.5, cue.duration), 'sine', vol * 0.12);
        } else if (cue.type === 'dialogue') {
          // Use cached natural Neural TTS WAV audio whenever available!
          const cachedWav = await getCachedCueWav(cue);
          if (cachedWav) {
            try {
              const decodedVoice = await ctx.decodeAudioData(cachedWav.slice(0));
              const src = ctx.createBufferSource();
              src.buffer = decodedVoice;
              const gain = ctx.createGain();
              gain.gain.value = vol;
              src.connect(gain);
              gain.connect(ctx.destination);
              src.start(start);
              continue;
            } catch {
              // Fall back below if decode fails
            }
          }

          // Fallback cadence cue only when no Neural TTS clip was generated
          const pitch = cue.pitch ?? 1.0;
          const words = Math.max(3, (cue.text ?? '').split(/\s+/).filter(Boolean).length);
          const syllables = Math.min(words * 2, 14);
          const step = Math.min(0.18, Math.max(0.09, cue.duration / syllables));
          for (let s = 0; s < syllables; s++) {
            const t = start + s * step;
            if (t >= duration) break;
            const freq = (240 + ((s * 47) % 90)) * pitch;
            scheduleTone(ctx, freq, t, step * 0.72, 'triangle', vol * 0.15);
          }
        }
      }
    }
  }

  return await ctx.startRendering();
}

export async function renderProjectAudioWav(
  project: StoryForgeProject,
  muted = false,
): Promise<ArrayBuffer> {
  const rendered = await renderProjectAudioBuffer(project, muted);
  return encodeWavFromAudioBuffer(rendered);
}

function scheduleTone(
  ctx: OfflineAudioContext,
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType,
  gainVal: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainVal), start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function scheduleSweep(
  ctx: OfflineAudioContext,
  startFreq: number,
  endFreq: number,
  start: number,
  dur: number,
  gainVal: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(startFreq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + dur);
  gain.gain.setValueAtTime(Math.max(0.001, gainVal), start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function scheduleNoiseBurst(
  ctx: OfflineAudioContext,
  start: number,
  dur: number,
  cutoff: number,
  gainVal: number,
): void {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.value = gainVal;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(start);
}
