import type { AudioCueEvent } from '@/src/types/studio';
import {
  generateAndCacheTtsForCue,
  getCachedCueWav,
} from '@/src/engines/audio/ttsService';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private triggeredCueIds = new Set<string>();
  private decodedVoiceCache = new Map<string, AudioBuffer>();
  private inFlightFetches = new Set<string>();
  private activeVoiceSources = new Set<AudioBufferSourceNode>();
  private playbackEpoch = 0;
  private muted = false;
  private masterVolume = 0.8;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        this.ctx = new Ctor();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopActiveVoices();
    }
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
  }

  private stopActiveVoices(): void {
    this.playbackEpoch++;
    for (const src of this.activeVoiceSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped
      }
    }
    this.activeVoiceSources.clear();
  }

  public resetPlaybackTriggers(): void {
    this.triggeredCueIds.clear();
    this.stopActiveVoices();
  }

  public async preloadSceneVoices(cues: AudioCueEvent[]): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;

    for (const cue of cues) {
      if (cue.type !== 'dialogue' || !cue.text?.trim()) continue;
      const cacheId = cue.ttsCacheKey || `${cue.id}:${cue.text}:${cue.voiceName ?? ''}`;
      if (this.decodedVoiceCache.has(cacheId)) continue;
      try {
        const wav = await getCachedCueWav(cue);
        if (wav) {
          const decoded = await ctx.decodeAudioData(wav.slice(0));
          this.decodedVoiceCache.set(cacheId, decoded);
        }
      } catch {
        // Skip corrupt/unsupported cache item
      }
    }
  }

  public processSceneCuesAtTime(
    sceneId: string,
    cues: AudioCueEvent[],
    localTime: number,
  ): void {
    if (this.muted) return;

    for (const cue of cues) {
      const key = `${sceneId}:${cue.id}`;
      const inWindow =
        localTime >= cue.startTime &&
        localTime <= Math.min(cue.startTime + 0.35, cue.startTime + cue.duration);
      if (inWindow && !this.triggeredCueIds.has(key)) {
        this.triggeredCueIds.add(key);
        this.triggerCue(cue);
      }
    }
  }

  public previewCue(cue: AudioCueEvent): void {
    if (this.muted) return;
    this.triggerCue(cue);
  }

  private triggerCue(cue: AudioCueEvent): void {
    const vol = Math.max(0.05, Math.min(1, cue.volume * this.masterVolume));

    if (cue.type === 'dialogue') {
      const cacheId = cue.ttsCacheKey || `${cue.id}:${cue.text ?? ''}:${cue.voiceName ?? ''}`;
      const cachedBuffer = this.decodedVoiceCache.get(cacheId);
      if (cachedBuffer) {
        this.playAudioBuffer(cachedBuffer, vol);
        return;
      }

      // Fetch cached Neural WAV from IndexedDB or synthesize Neural TTS on-demand (never fallback to robotic OS speech)
      void this.tryPlayNeuralSpeech(cue, cacheId, vol, this.playbackEpoch);
      return;
    }

    if (cue.type === 'sfx_chime') {
      this.playTone(660, 0.25, 'sine', vol * 0.4);
      setTimeout(() => this.playTone(880, 0.3, 'sine', vol * 0.32), 90);
      return;
    }

    if (cue.type === 'sfx_footstep') {
      this.playNoiseBurst(0.07, 220, vol * 0.35);
      return;
    }

    if (cue.type === 'sfx_whoosh') {
      this.playSweep(320, 110, 0.28, vol * 0.35);
      return;
    }

    if (cue.type === 'ambience_town') {
      this.playTone(196, 0.45, 'sine', vol * 0.15);
    }
  }

  private async tryPlayNeuralSpeech(
    cue: AudioCueEvent,
    cacheId: string,
    vol: number,
    epochAtTrigger: number,
  ): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx || !cue.text?.trim()) return;

    try {
      const wav = await getCachedCueWav(cue);
      if (wav) {
        if (this.muted || this.playbackEpoch !== epochAtTrigger) return;
        const decoded = await ctx.decodeAudioData(wav.slice(0));
        this.decodedVoiceCache.set(cacheId, decoded);
        this.playAudioBuffer(decoded, vol);
        return;
      }
    } catch {
      // Try live Neural TTS below if online
    }

    if (this.muted || this.playbackEpoch !== epochAtTrigger) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      // Offline & uncached: keep visual playback & captions silent rather than robotic computer voice
      return;
    }

    if (this.inFlightFetches.has(cacheId)) return;
    this.inFlightFetches.add(cacheId);
    try {
      const generated = await generateAndCacheTtsForCue(cue);
      const decoded = await ctx.decodeAudioData(generated.wavBuffer.slice(0));
      this.decodedVoiceCache.set(cacheId, decoded);
      if (!this.muted && this.playbackEpoch === epochAtTrigger) {
        this.playAudioBuffer(decoded, vol);
      }
    } catch {
      // Neural TTS unavailable (e.g. missing key): never play robotic computer speech
    } finally {
      this.inFlightFetches.delete(cacheId);
    }
  }

  private playAudioBuffer(buffer: AudioBuffer, vol: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(gain);
    gain.connect(ctx.destination);
    this.activeVoiceSources.add(src);
    src.onended = () => {
      this.activeVoiceSources.delete(src);
    };
    src.start();
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.002, gainVal), now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playSweep(
    startFreq: number,
    endFreq: number,
    duration: number,
    gainVal: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(Math.max(0.002, gainVal), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(duration: number, filterFreq: number, gainVal: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = gainVal;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  public dispose(): void {
    this.resetPlaybackTriggers();
    this.decodedVoiceCache.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
