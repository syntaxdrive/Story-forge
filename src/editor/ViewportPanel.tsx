import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Maximize2,
  Minimize2,
  Move,
  Orbit,
  Pause,
  Play,
  RectangleVertical,
  Repeat,
  RotateCw,
  SkipBack,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SceneEngine } from '@/src/engines/scene/SceneEngine';
import { AudioEngine } from '@/src/engines/audio/AudioEngine';
import { CAMERA_PRESET_LABELS, evaluateCameraAtTime } from '@/src/engines/camera/CameraDirector';
import {
  getTotalProjectDuration,
  resolveTimelineAtTime,
} from '@/src/engines/timeline/TimelineEngine';
import { useStudioStore } from '@/src/state/useStudioStore';
import { formatTimecode } from '@/src/utils/timecode';

interface ViewportPanelProps {
  onEngineReady: (engine: SceneEngine | null) => void;
  className?: string;
}

export function ViewportPanel({ onEngineReady, className = '' }: ViewportPanelProps) {
  const stageBoundsRef = useRef<HTMLElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SceneEngine | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [boundsSize, setBoundsSize] = useState({ width: 0, height: 0 });

  const project = useStudioStore((s) => s.project);
  const currentTime = useStudioStore((s) => s.currentTime);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const playbackRate = useStudioStore((s) => s.playbackRate);
  const loopPlayback = useStudioStore((s) => s.loopPlayback);
  const cameraDirectorEnabled = useStudioStore((s) => s.cameraDirectorEnabled);
  const theaterMode = useStudioStore((s) => s.theaterMode);
  const viewportAspectLocked = useStudioStore((s) => s.viewportAspectLocked);
  const transformMode = useStudioStore((s) => s.transformMode);
  const selection = useStudioStore((s) => s.selection);
  const audioMuted = useStudioStore((s) => s.audioMuted);

  const setCurrentTime = useStudioStore((s) => s.setCurrentTime);
  const setIsPlaying = useStudioStore((s) => s.setIsPlaying);
  const togglePlay = useStudioStore((s) => s.togglePlay);
  const setPlaybackRate = useStudioStore((s) => s.setPlaybackRate);
  const setLoopPlayback = useStudioStore((s) => s.setLoopPlayback);
  const setAudioMuted = useStudioStore((s) => s.setAudioMuted);
  const setCameraDirectorEnabled = useStudioStore((s) => s.setCameraDirectorEnabled);
  const setTheaterMode = useStudioStore((s) => s.setTheaterMode);
  const setViewportAspectLocked = useStudioStore((s) => s.setViewportAspectLocked);
  const setTransformMode = useStudioStore((s) => s.setTransformMode);

  // Initialize Three.js SceneEngine and AudioEngine once on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new AudioEngine();
    audioRef.current = audio;

    const engine = new SceneEngine(container, {
      onSelectEntity: (sel) => {
        useStudioStore.getState().setSelection(sel);
      },
      onCommitTransform: (kind, sceneId, instanceId, transform) => {
        const store = useStudioStore.getState();
        if (kind === 'character') {
          store.updateCharacterInstanceTransform(sceneId, instanceId, transform);
        } else {
          store.updatePropInstance(sceneId, instanceId, { transform });
        }
      },
      onContextLost: (lost) => setContextLost(lost),
    });

    engineRef.current = engine;
    onEngineReady(engine);

    return () => {
      onEngineReady(null);
      engine.dispose();
      engineRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
  }, [onEngineReady]);

  // Measure available stage container bounds so 9:16 / 16:9 aspect frame fits every phone and desktop
  useEffect(() => {
    const el = stageBoundsRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 1 && el.clientHeight > 1) {
        setBoundsSize({ width: el.clientWidth, height: el.clientHeight });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sync Audio mute state
  useEffect(() => {
    audioRef.current?.setMuted(audioMuted);
  }, [audioMuted]);

  // Preload cached Neural TTS voices for active & upcoming scenes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const allCues = project.scenes.flatMap((sc) => sc.audioEvents);
    void audio.preloadSceneVoices(allCues);
  }, [project.scenes]);

  // Sync camera mode & transform gizmo mode
  useEffect(() => {
    engineRef.current?.setCameraDirectorEnabled(cameraDirectorEnabled);
  }, [cameraDirectorEnabled]);

  useEffect(() => {
    engineRef.current?.setTransformMode(transformMode);
  }, [transformMode]);

  // Sync scene state & deterministic timestamp evaluation whenever store changes.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const resolved = resolveTimelineAtTime(project, currentTime);
    if (useStudioStore.getState().activeSceneId !== resolved.scene.id) {
      useStudioStore.getState().setActiveSceneId(resolved.scene.id);
    }
    engine.syncSceneAndEvaluate(
      resolved.scene,
      project.characterLibrary,
      resolved.localTime,
      isPlaying || theaterMode ? null : selection,
    );
  }, [project, currentTime, selection, isPlaying, theaterMode]);

  // Deterministic playback loop using requestAnimationFrame (no setInterval)
  useEffect(() => {
    if (!isPlaying) {
      audioRef.current?.resetPlaybackTriggers();
      return;
    }

    let rafId = 0;
    let lastNow = performance.now();

    const step = (now: number) => {
      const state = useStudioStore.getState();
      if (!state.isPlaying) return;

      const dt = Math.min(0.1, (now - lastNow) / 1000) * state.playbackRate;
      lastNow = now;

      const total = getTotalProjectDuration(state.project);
      let nextTime = state.currentTime + dt;

      if (nextTime >= total) {
        if (state.loopPlayback) {
          nextTime = 0;
          audioRef.current?.resetPlaybackTriggers();
        } else {
          state.setCurrentTime(total);
          state.setIsPlaying(false);
          return;
        }
      }

      const resolved = resolveTimelineAtTime(state.project, nextTime);
      audioRef.current?.processSceneCuesAtTime(
        resolved.scene.id,
        resolved.scene.audioEvents,
        resolved.localTime,
      );

      state.setCurrentTime(nextTime);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackRate, loopPlayback]);

  // Resolve HUD metadata & active dialogue subtitle cleanly
  const totalDuration = getTotalProjectDuration(project);
  const resolved = resolveTimelineAtTime(project, currentTime);
  const camEval = evaluateCameraAtTime(resolved.scene, resolved.localTime);
  const activeDialogue = resolved.scene.audioEvents.find(
    (a) =>
      a.type === 'dialogue' &&
      a.text &&
      resolved.localTime >= a.startTime &&
      resolved.localTime <= a.startTime + a.duration,
  );
  const isVerticalFrame =
    project.resolution === '1080x1920' || project.resolution === '720x1280';

  const frameLocked = theaterMode || viewportAspectLocked;
  let stageStyle: { width: string; height: string } | undefined;
  if (frameLocked && boundsSize.width > 0 && boundsSize.height > 0) {
    const ratio = isVerticalFrame ? 9 / 16 : 16 / 9;
    const padX = boundsSize.width < 520 ? 16 : 28;
    const padY = theaterMode ? (boundsSize.width < 520 ? 116 : 92) : 64;
    const availW = Math.max(140, boundsSize.width - padX);
    const availH = Math.max(180, boundsSize.height - padY);
    let fittedW = availW;
    let fittedH = availW / ratio;
    if (fittedH > availH) {
      fittedH = availH;
      fittedW = availH * ratio;
    }
    stageStyle = {
      width: `${Math.floor(fittedW)}px`,
      height: `${Math.floor(fittedH)}px`,
    };
  }

  const stageClass = frameLocked
    ? 'relative rounded border border-[#2A2D34] overflow-hidden shadow-2xl bg-[#0E1013]'
    : 'relative w-full h-full';

  return (
    <main
      ref={stageBoundsRef}
      className={`${className || 'flex'} relative flex-1 min-w-0 min-h-0 overflow-hidden ${
        theaterMode
          ? 'bg-[#08090B] flex-col items-center justify-center p-2 sm:p-4 pb-20 sm:pb-16'
          : viewportAspectLocked
            ? 'bg-[#0B0C0F] items-center justify-center p-2 sm:p-3 pt-12'
            : 'bg-[#0E1013]'
      }`}
    >
      {/* Framed Stage Wrapper (never unmounts WebGL container across edit/theater modes) */}
      <div className={stageClass} style={stageStyle}>
        <div ref={mountRef} className="w-full h-full" />

        {/* Active Dialogue Subtitle Overlay (positioned in Shorts safe zone for 9:16) */}
        {activeDialogue && (
          <div
            className={`absolute left-1/2 -translate-x-1/2 z-10 pointer-events-none px-3 py-1.5 sm:px-3.5 sm:py-2 rounded bg-[#111214]/92 border border-[#F59E0B]/40 text-center ${
              isVerticalFrame ? 'bottom-[13%] w-[90%]' : 'bottom-4 max-w-xl w-[92%] sm:w-auto'
            }`}
          >
            {activeDialogue.speakerName && (
              <span className="text-[11px] sm:text-xs font-semibold text-[#F59E0B] mr-1.5">
                {activeDialogue.speakerName}:
              </span>
            )}
            <span
              className={
                isVerticalFrame
                  ? 'text-xs sm:text-sm font-semibold text-[#F9FAFB]'
                  : 'text-xs sm:text-sm text-[#F9FAFB]'
              }
            >
              {activeDialogue.text}
            </span>
          </div>
        )}
      </div>

      {/* Top-Left Compact Viewport Controls (Edit mode only) */}
      {!theaterMode && (
        <div className="absolute top-2.5 left-2.5 right-2.5 sm:right-auto z-10 flex items-center gap-1.5 overflow-x-auto pointer-events-auto no-scrollbar">
          <div className="flex items-center bg-[#14161A]/90 border border-[#2A2D34] rounded p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setTransformMode('translate')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                transformMode === 'translate'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
              title="Move Gizmo (G)"
            >
              <Move className="w-3 h-3" />
              <span className="hidden sm:inline">Move</span>
            </button>
            <button
              type="button"
              onClick={() => setTransformMode('rotate')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                transformMode === 'rotate'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
              title="Rotate Gizmo (R)"
            >
              <RotateCw className="w-3 h-3" />
              <span className="hidden sm:inline">Rotate</span>
            </button>
            <button
              type="button"
              onClick={() => setTransformMode('scale')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                transformMode === 'scale'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
              title="Scale Gizmo (S)"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="hidden sm:inline">Scale</span>
            </button>
          </div>

          <div className="flex items-center bg-[#14161A]/90 border border-[#2A2D34] rounded p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setCameraDirectorEnabled(true)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                cameraDirectorEnabled
                  ? 'bg-[#D97706] text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Camera className="w-3 h-3" />
              Director
            </button>
            <button
              type="button"
              onClick={() => setCameraDirectorEnabled(false)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                !cameraDirectorEnabled
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Orbit className="w-3 h-3" />
              Orbit
            </button>
          </div>

          <button
            type="button"
            onClick={() => setViewportAspectLocked(!viewportAspectLocked)}
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded border cursor-pointer whitespace-nowrap shrink-0 ${
              viewportAspectLocked
                ? 'bg-[#1D2432] border-[#3B82F6] text-[#93C5FD]'
                : 'bg-[#14161A]/90 border-[#2A2D34] text-[#9CA3AF] hover:text-white'
            }`}
            title="Toggle exact 9:16 / 16:9 export frame vs full viewport"
          >
            <RectangleVertical className="w-3 h-3" />
            {viewportAspectLocked ? (isVerticalFrame ? '9:16' : '16:9') : 'Fill'}
          </button>
        </div>
      )}

      {/* Top-Right Scene & Timecode HUD */}
      <div
        className={`absolute top-2.5 right-2.5 z-10 pointer-events-none bg-[#14161A]/90 border border-[#2A2D34] rounded px-2.5 py-1.5 text-right ${
          theaterMode ? 'block' : 'hidden md:block'
        }`}
      >
        <div className="text-xs font-medium text-[#F3F4F6]">{resolved.scene.title}</div>
        <div className="text-[11px] text-[#9CA3AF] font-[var(--font-mono)] tabular-nums mt-0.5">
          {CAMERA_PRESET_LABELS[camEval.activePreset]} · {formatTimecode(currentTime, project.fps)}
        </div>
      </div>

      {/* Bottom Theater Transport Bar (Theater Preview mode only) */}
      {theaterMode && (
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 w-[calc(100%-1rem)] max-w-3xl z-10 bg-[#14161A]/95 border border-[#2A2D34] rounded px-2.5 sm:px-3 py-2 flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setCurrentTime(0);
            }}
            className="p-1.5 rounded text-[#9CA3AF] hover:text-white hover:bg-[#22262E] cursor-pointer"
            title="Restart from beginning"
            aria-label="Restart"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isPlaying) {
                setCameraDirectorEnabled(true);
              }
              togglePlay();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium cursor-pointer ${
              isPlaying
                ? 'bg-[#D97706] hover:bg-[#B45309] text-white'
                : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(0.1, totalDuration)}
            step={0.02}
            value={Math.min(currentTime, totalDuration)}
            onChange={(e) => {
              setIsPlaying(false);
              setCurrentTime(Number(e.target.value));
            }}
            aria-label="Scrub video preview"
            className="flex-1 accent-[#3B82F6] cursor-pointer"
          />

          <span className="text-[11px] font-[var(--font-mono)] tabular-nums text-[#E6E8EC] whitespace-nowrap">
            {formatTimecode(currentTime, project.fps)}{' '}
            <span className="text-[#6B7280]">/ {formatTimecode(totalDuration, project.fps)}</span>
          </span>

          <button
            type="button"
            onClick={() => setLoopPlayback(!loopPlayback)}
            className={`p-1.5 rounded cursor-pointer ${
              loopPlayback
                ? 'bg-[#22262E] text-[#60A5FA]'
                : 'text-[#9CA3AF] hover:text-white hover:bg-[#22262E]'
            }`}
            title="Loop playback"
            aria-label="Toggle loop"
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setAudioMuted(!audioMuted)}
            className={`p-1.5 rounded cursor-pointer ${
              audioMuted
                ? 'text-red-400 bg-[#22262E]'
                : 'text-[#9CA3AF] hover:text-white hover:bg-[#22262E]'
            }`}
            title={audioMuted ? 'Unmute audio' : 'Mute audio'}
            aria-label="Toggle mute"
          >
            {audioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <select
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            aria-label="Playback speed"
            className="bg-[#1C1F26] border border-[#2D313A] rounded px-1.5 py-0.5 text-[11px] font-[var(--font-mono)] text-[#D1D5DB]"
          >
            <option value={0.5}>0.5x</option>
            <option value={1}>1.0x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2.0x</option>
          </select>

          <button
            type="button"
            onClick={() => setTheaterMode(false)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#1F242D] hover:bg-[#2A303C] border border-[#323846] text-[#E6E8EC] rounded cursor-pointer whitespace-nowrap"
            title="Exit Theater Preview (Esc)"
          >
            <Minimize2 className="w-3 h-3" />
            Exit
          </button>
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#111214]/95 text-center p-6">
          <div>
            <p className="text-sm font-semibold text-[#F3F4F6]">
              WebGL context was interrupted
            </p>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Waiting for GPU context restoration…
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
