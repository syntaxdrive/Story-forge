import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CAMERA_PRESET_LABELS } from '@/src/engines/camera/CameraDirector';
import { generateMissingProjectVoices } from '@/src/engines/audio/ttsService';
import { pickDefaultVoiceForSpeaker, VOICE_STYLE_PRESETS } from '@/src/engines/audio/voiceCatalog';
import {
  computeSceneSpans,
  getTotalProjectDuration,
  resolveTimelineAtTime,
} from '@/src/engines/timeline/TimelineEngine';
import { useStudioStore } from '@/src/state/useStudioStore';
import { formatTimecode } from '@/src/utils/timecode';

export function BottomTimelinePanel({ className = '' }: { className?: string }) {
  const [pxPerSec, setPxPerSec] = useState(64);
  const [synthBusy, setSynthBusy] = useState(false);
  const [synthStatus, setSynthStatus] = useState<string | null>(null);
  const rulerRef = useRef<HTMLDivElement>(null);

  const project = useStudioStore((s) => s.project);
  const currentTime = useStudioStore((s) => s.currentTime);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const playbackRate = useStudioStore((s) => s.playbackRate);
  const loopPlayback = useStudioStore((s) => s.loopPlayback);
  const audioMuted = useStudioStore((s) => s.audioMuted);
  const selection = useStudioStore((s) => s.selection);

  const setCurrentTime = useStudioStore((s) => s.setCurrentTime);
  const setIsPlaying = useStudioStore((s) => s.setIsPlaying);
  const togglePlay = useStudioStore((s) => s.togglePlay);
  const setPlaybackRate = useStudioStore((s) => s.setPlaybackRate);
  const setLoopPlayback = useStudioStore((s) => s.setLoopPlayback);
  const setAudioMuted = useStudioStore((s) => s.setAudioMuted);
  const setSelection = useStudioStore((s) => s.setSelection);
  const addCameraEvent = useStudioStore((s) => s.addCameraEvent);
  const addAnimationEvent = useStudioStore((s) => s.addAnimationEvent);
  const addAudioEvent = useStudioStore((s) => s.addAudioEvent);
  const updateCameraEvent = useStudioStore((s) => s.updateCameraEvent);
  const updateAnimationEvent = useStudioStore((s) => s.updateAnimationEvent);
  const updateAudioEvent = useStudioStore((s) => s.updateAudioEvent);
  const applyProjectScenesUpdate = useStudioStore((s) => s.applyProjectScenesUpdate);

  const handleSynthesizeAllVoices = async () => {
    setSynthBusy(true);
    setSynthStatus(null);
    try {
      const res = await generateMissingProjectVoices(project);
      applyProjectScenesUpdate(res.updatedProject);
      setSynthStatus(
        res.generatedCount > 0
          ? `Generated ${res.generatedCount} AI voice${res.generatedCount > 1 ? 's' : ''}`
          : 'All voices cached',
      );
    } catch (err: unknown) {
      setSynthStatus(err instanceof Error ? err.message : 'TTS failed');
    } finally {
      setSynthBusy(false);
    }
  };

  const spans = computeSceneSpans(project.scenes);
  const totalDuration = getTotalProjectDuration(project);
  const resolved = resolveTimelineAtTime(project, currentTime);
  const trackWidth = Math.max(760, Math.ceil((totalDuration + 1) * pxPerSec));

  const scrubFromClientX = (clientX: number) => {
    const el = rulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    setCurrentTime(Math.min(totalDuration, x / pxPerSec));
  };

  const handleRulerPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPlaying(false);
    scrubFromClientX(e.clientX);
  };

  const handleRulerPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    scrubFromClientX(e.clientX);
  };

  const startDragClip = (
    e: ReactPointerEvent<HTMLButtonElement>,
    initialStart: number,
    maxEnd: number,
    clipDuration: number,
    onUpdate: (nextStart: number) => void,
  ) => {
    e.stopPropagation();
    const startX = e.clientX;
    let moved = false;

    const onMove = (moveEv: PointerEvent) => {
      const dx = moveEv.clientX - startX;
      if (Math.abs(dx) > 3) moved = true;
      if (!moved) return;
      const deltaSec = dx / pxPerSec;
      const next = Math.max(
        0,
        Math.min(Math.max(0, maxEnd - clipDuration), Number((initialStart + deltaSec).toFixed(2))),
      );
      onUpdate(next);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Ruler tick marks
  const tickStep = pxPerSec >= 70 ? 1 : 2;
  const ticks: number[] = [];
  for (let t = 0; t <= Math.ceil(totalDuration); t += tickStep) {
    ticks.push(t);
  }

  const activeScene = resolved.scene;

  return (
    <section
      className={`shrink-0 bg-[#15171B] border-t border-[#262A32] flex-col select-none ${
        className || 'flex h-60'
      }`}
    >
      {/* Transport & Quick Insert Bar */}
      <div className="min-h-10 shrink-0 px-2.5 sm:px-3 py-1.5 sm:py-0 bg-[#14161A] border-b border-[#262A32] flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setCurrentTime(0);
            }}
            className="p-1.5 rounded text-[#9CA3AF] hover:text-white hover:bg-[#22262E] cursor-pointer"
            title="Jump to start"
            aria-label="Jump to start"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentTime(currentTime - 0.25)}
            className="p-1.5 rounded text-[#9CA3AF] hover:text-white hover:bg-[#22262E] cursor-pointer"
            title="Step back 0.25s"
            aria-label="Step back"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
              isPlaying
                ? 'bg-[#D97706] hover:bg-[#B45309] text-white'
                : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
            }`}
            title="Play / Pause (Space)"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => setCurrentTime(currentTime + 0.25)}
            className="p-1.5 rounded text-[#9CA3AF] hover:text-white hover:bg-[#22262E] cursor-pointer"
            title="Step forward 0.25s"
            aria-label="Step forward"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setCurrentTime(totalDuration);
            }}
            className="p-1.5 rounded text-[#9CA3AF] hover:text-white hover:bg-[#22262E] cursor-pointer"
            title="Jump to end"
            aria-label="Jump to end"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-[#2A2D34] mx-1" aria-hidden="true" />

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

          <span className="ml-2 text-xs font-[var(--font-mono)] tabular-nums text-[#F3F4F6]">
            {formatTimecode(currentTime, project.fps)}{' '}
            <span className="text-[#6B7280]">/ {formatTimecode(totalDuration, project.fps)}</span>
          </span>
        </div>

        {/* Right: Quick Add Clips & Zoom */}
        <div className="flex items-center gap-2 shrink-0">
          {activeScene && (
            <>
              <button
                type="button"
                onClick={() =>
                  addCameraEvent(activeScene.id, {
                    preset: 'punch_in',
                    startTime: Number(resolved.localTime.toFixed(1)),
                    duration: Math.min(2.2, Math.max(0.8, activeScene.duration - resolved.localTime)),
                    targetInstanceId: activeScene.characters[0]?.id,
                    intensity: 1,
                    fov: 40,
                  })
                }
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#1F232B] hover:bg-[#2A2F3A] border border-[#303540] text-[#E6E8EC] rounded cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3 h-3 text-[#F59E0B]" />
                + Camera
              </button>
              {activeScene.characters[0] && (
                <button
                  type="button"
                  onClick={() =>
                    addAnimationEvent(activeScene.id, {
                      targetInstanceId: activeScene.characters[0].id,
                      action: 'walk',
                      startTime: Number(resolved.localTime.toFixed(1)),
                      duration: Math.min(2.4, Math.max(0.8, activeScene.duration - resolved.localTime)),
                      moveTo: [
                        activeScene.characters[0].transform.position[0] + 2.2,
                        activeScene.characters[0].transform.position[1],
                        activeScene.characters[0].transform.position[2],
                      ],
                      speed: 1.7,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#1F232B] hover:bg-[#2A2F3A] border border-[#303540] text-[#E6E8EC] rounded cursor-pointer whitespace-nowrap"
                >
                  <UserCheck className="w-3 h-3 text-[#60A5FA]" />
                  + Action
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const speaker = activeScene.characters[0]?.name ?? 'Narrator';
                  addAudioEvent(activeScene.id, {
                    type: 'dialogue',
                    startTime: Number(resolved.localTime.toFixed(1)),
                    duration: Math.min(3.5, Math.max(1.2, activeScene.duration - resolved.localTime)),
                    speakerName: speaker,
                    text: 'Wait until you see what happened next!',
                    voiceName: pickDefaultVoiceForSpeaker(speaker),
                    voiceStyle: VOICE_STYLE_PRESETS[0],
                    volume: 0.9,
                  });
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#1F232B] hover:bg-[#2A2F3A] border border-[#303540] text-[#E6E8EC] rounded cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3 text-emerald-400" />
                + Audio
              </button>
              <button
                type="button"
                disabled={synthBusy}
                onClick={() => {
                  void handleSynthesizeAllVoices();
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#064E3B] hover:bg-[#047857] border border-[#10B981]/50 text-[#ECFDF5] rounded cursor-pointer whitespace-nowrap disabled:opacity-60"
                title={synthStatus || 'Generate natural YouTube-style AI voices for all dialogue lines and cache offline'}
              >
                {synthBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Mic className="w-3 h-3 text-[#34D399]" />
                )}
                {synthBusy ? 'Generating…' : synthStatus || 'AI Voices'}
              </button>
            </>
          )}

          <span className="h-4 w-px bg-[#2A2D34] mx-1" aria-hidden="true" />

          <label className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF]">
            <span>Zoom</span>
            <input
              type="range"
              min={36}
              max={120}
              step={4}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="w-20 accent-[#3B82F6]"
            />
          </label>
        </div>
      </div>

      {/* Multitrack Timeline Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Track Header Column */}
        <div className="w-24 sm:w-36 shrink-0 bg-[#14161A] border-r border-[#262A32] flex flex-col">
          <div className="h-7 border-b border-[#262A32] px-2 sm:px-2.5 flex items-center text-[10px] sm:text-[11px] font-medium text-[#6B7280]">
            Tracks
          </div>
          <div className="h-10 border-b border-[#22252C] px-2 sm:px-2.5 flex items-center text-[11px] sm:text-xs font-medium text-[#D1D5DB]">
            Scenes
          </div>
          <div className="h-10 border-b border-[#22252C] px-2 sm:px-2.5 flex items-center text-[11px] sm:text-xs font-medium text-[#F59E0B]">
            Camera
          </div>
          <div className="h-10 border-b border-[#22252C] px-2 sm:px-2.5 flex items-center text-[11px] sm:text-xs font-medium text-[#60A5FA]">
            Animation
          </div>
          <div className="h-10 px-2 sm:px-2.5 flex items-center text-[11px] sm:text-xs font-medium text-emerald-400">
            Audio
          </div>
        </div>

        {/* Scrollable Tracks Area */}
        <div className="flex-1 overflow-x-auto overflow-y-hidden relative bg-[#111214]">
          <div style={{ width: `${trackWidth}px` }} className="relative h-full">
            {/* Time Ruler (Scrubbable) */}
            <div
              ref={rulerRef}
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              className="h-7 border-b border-[#262A32] bg-[#16181D] relative cursor-ew-resize touch-none"
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  style={{ left: `${t * pxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-[#2D313A] pl-1 flex items-center"
                >
                  <span className="text-[10px] font-[var(--font-mono)] tabular-nums text-[#8E95A2]">
                    {t}s
                  </span>
                </div>
              ))}
            </div>

            {/* Track 1: Scenes */}
            <div className="h-10 border-b border-[#22252C] relative">
              {spans.map((sp) => {
                const isSelected =
                  selection?.kind === 'scene' && selection.id === sp.scene.id;
                return (
                  <button
                    key={sp.scene.id}
                    type="button"
                    onClick={() => {
                      setSelection({ kind: 'scene', id: sp.scene.id });
                      setCurrentTime(sp.startTime + 0.01);
                    }}
                    style={{
                      left: `${sp.startTime * pxPerSec + 1}px`,
                      width: `${Math.max(24, sp.scene.duration * pxPerSec - 2)}px`,
                    }}
                    className={`absolute top-1 bottom-1 rounded px-2 text-left text-[11px] font-medium truncate border cursor-pointer ${
                      isSelected
                        ? 'bg-[#263147] border-[#3B82F6] text-white'
                        : 'bg-[#1D2027] border-[#2E333E] text-[#D1D5DB] hover:border-[#474F5E]'
                    }`}
                  >
                    {sp.scene.title} ({sp.scene.duration}s)
                  </button>
                );
              })}
            </div>

            {/* Track 2: Camera Director */}
            <div className="h-10 border-b border-[#22252C] relative">
              {spans.map((sp) =>
                sp.scene.cameraEvents.map((cam) => {
                  const left = (sp.startTime + cam.startTime) * pxPerSec + 1;
                  const width = Math.max(20, cam.duration * pxPerSec - 2);
                  const isSelected =
                    selection?.kind === 'camera_event' && selection.id === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() =>
                        setSelection({
                          kind: 'camera_event',
                          sceneId: sp.scene.id,
                          id: cam.id,
                        })
                      }
                      onPointerDown={(e) =>
                        startDragClip(
                          e,
                          cam.startTime,
                          sp.scene.duration,
                          cam.duration,
                          (nextStart) =>
                            updateCameraEvent(sp.scene.id, cam.id, { startTime: nextStart }),
                        )
                      }
                      style={{ left: `${left}px`, width: `${width}px` }}
                      className={`absolute top-1.5 bottom-1.5 rounded px-1.5 text-left text-[10px] font-medium truncate border cursor-grab active:cursor-grabbing touch-none ${
                        isSelected
                          ? 'bg-[#92400E] border-[#F59E0B] text-white'
                          : 'bg-[#45240B] border-[#92400E]/80 text-[#FDE68A] hover:border-[#F59E0B]'
                      }`}
                    >
                      {CAMERA_PRESET_LABELS[cam.preset] ?? cam.preset}
                    </button>
                  );
                }),
              )}
            </div>

            {/* Track 3: Character Animation */}
            <div className="h-10 border-b border-[#22252C] relative">
              {spans.map((sp) =>
                sp.scene.animationEvents.map((anim) => {
                  const left = (sp.startTime + anim.startTime) * pxPerSec + 1;
                  const width = Math.max(20, anim.duration * pxPerSec - 2);
                  const charName =
                    sp.scene.characters.find((c) => c.id === anim.targetInstanceId)?.name ??
                    'Actor';
                  const isSelected =
                    selection?.kind === 'animation_event' && selection.id === anim.id;
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      onClick={() =>
                        setSelection({
                          kind: 'animation_event',
                          sceneId: sp.scene.id,
                          id: anim.id,
                        })
                      }
                      onPointerDown={(e) =>
                        startDragClip(
                          e,
                          anim.startTime,
                          sp.scene.duration,
                          anim.duration,
                          (nextStart) =>
                            updateAnimationEvent(sp.scene.id, anim.id, {
                              startTime: nextStart,
                            }),
                        )
                      }
                      style={{ left: `${left}px`, width: `${width}px` }}
                      className={`absolute top-1.5 bottom-1.5 rounded px-1.5 text-left text-[10px] font-medium truncate border cursor-grab active:cursor-grabbing touch-none ${
                        isSelected
                          ? 'bg-[#1D4ED8] border-[#60A5FA] text-white'
                          : 'bg-[#172554] border-[#1E40AF] text-[#BFDBFE] hover:border-[#3B82F6]'
                      }`}
                    >
                      {charName}: {anim.action}
                    </button>
                  );
                }),
              )}
            </div>

            {/* Track 4: Audio & Dialogue */}
            <div className="h-10 relative">
              {spans.map((sp) =>
                sp.scene.audioEvents.map((aud) => {
                  const left = (sp.startTime + aud.startTime) * pxPerSec + 1;
                  const width = Math.max(20, aud.duration * pxPerSec - 2);
                  const isSelected =
                    selection?.kind === 'audio_event' && selection.id === aud.id;
                  return (
                    <button
                      key={aud.id}
                      type="button"
                      onClick={() =>
                        setSelection({
                          kind: 'audio_event',
                          sceneId: sp.scene.id,
                          id: aud.id,
                        })
                      }
                      onPointerDown={(e) =>
                        startDragClip(
                          e,
                          aud.startTime,
                          sp.scene.duration,
                          aud.duration,
                          (nextStart) =>
                            updateAudioEvent(sp.scene.id, aud.id, { startTime: nextStart }),
                        )
                      }
                      style={{ left: `${left}px`, width: `${width}px` }}
                      className={`absolute top-1.5 bottom-1.5 rounded px-1.5 text-left text-[10px] font-medium truncate border cursor-grab active:cursor-grabbing touch-none ${
                        isSelected
                          ? 'bg-[#047857] border-[#34D399] text-white'
                          : 'bg-[#064E3B] border-[#065F46] text-[#A7F3D0] hover:border-[#10B981]'
                      }`}
                    >
                      {aud.type === 'dialogue'
                        ? `${aud.speakerName || 'Voice'}: ${aud.text || ''}`
                        : aud.type.replace('sfx_', 'SFX ')}
                    </button>
                  );
                }),
              )}
            </div>

            {/* Global Playhead Indicator */}
            <div
              style={{ left: `${currentTime * pxPerSec}px` }}
              className="absolute top-0 bottom-0 w-px bg-[#F59E0B] pointer-events-none z-20"
            >
              <div className="w-2.5 h-2.5 -translate-x-1/2 bg-[#F59E0B] rotate-45 -mt-0.5" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
