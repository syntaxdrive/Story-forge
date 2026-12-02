import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileJson,
  Film,
  Loader2,
  Mic,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { Modal } from '@/src/components/ui/Modal';
import { generateMissingProjectVoices } from '@/src/engines/audio/ttsService';
import {
  buildRemotionRenderManifest,
  downloadRemotionManifest,
  renderAndEncodeProjectVideo,
  renderOfflineWebmVideo,
  type RenderedVideoResult,
  type RenderProgress,
} from '@/src/engines/rendering/RenderPipeline';
import type { SceneEngine } from '@/src/engines/scene/SceneEngine';
import { getTotalProjectDuration } from '@/src/engines/timeline/TimelineEngine';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { downloadProjectJson } from '@/src/project/persistence/jsonIo';
import { useStudioStore } from '@/src/state/useStudioStore';
import type { ProjectResolution } from '@/src/types/studio';

interface RenderExportModalProps {
  open: boolean;
  onClose: () => void;
  getSceneEngine: () => SceneEngine | null;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function RenderExportModal({
  open,
  onClose,
  getSceneEngine,
}: RenderExportModalProps) {
  const isOnline = useOnlineStatus();

  const project = useStudioStore((s) => s.project);
  const selection = useStudioStore((s) => s.selection);
  const setIsPlaying = useStudioStore((s) => s.setIsPlaying);
  const updateProjectMeta = useStudioStore((s) => s.updateProjectMeta);
  const applyProjectScenesUpdate = useStudioStore((s) => s.applyProjectScenesUpdate);

  const [format, setFormat] = useState<'mp4' | 'webm'>('mp4');
  const [offlineBrowserRender, setOfflineBrowserRender] = useState(false);
  const [includeSubtitles, setIncludeSubtitles] = useState(true);
  const [includeAudio, setIncludeAudio] = useState(true);

  const [rendering, setRendering] = useState(false);
  const [synthesizingVoices, setSynthesizingVoices] = useState(false);
  const [progress, setProgress] = useState<RenderProgress | null>(null);
  const [result, setResult] = useState<RenderedVideoResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, [open]);

  const totalDuration = getTotalProjectDuration(project);
  const manifest = buildRemotionRenderManifest(project);

  const dialogueCues = project.scenes.flatMap((sc) =>
    sc.audioEvents.filter((a) => a.type === 'dialogue' && a.text?.trim()),
  );
  const cachedDialogueCount = dialogueCues.filter((c) => Boolean(c.ttsCacheKey)).length;
  const useOfflineExporter = !isOnline || offlineBrowserRender;

  const handleGenerateMissingVoices = async () => {
    setSynthesizingVoices(true);
    setErrorMsg(null);
    try {
      const res = await generateMissingProjectVoices(project);
      applyProjectScenesUpdate(res.updatedProject);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate AI voices.');
    } finally {
      setSynthesizingVoices(false);
    }
  };

  const handleStartRender = async () => {
    const engine = getSceneEngine();
    if (!engine) {
      setErrorMsg('3D viewport engine is not initialized.');
      return;
    }

    setIsPlaying(false);
    setErrorMsg(null);
    setResult(null);
    setRendering(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const activeProject = useStudioStore.getState().project;
      const rendered = useOfflineExporter
        ? await renderOfflineWebmVideo({
            project: activeProject,
            sceneEngine: engine,
            restoreSelection: selection,
            includeSubtitles,
            includeAudio,
            onProgress: setProgress,
            signal: controller.signal,
          })
        : await renderAndEncodeProjectVideo({
            project: activeProject,
            sceneEngine: engine,
            restoreSelection: selection,
            format,
            includeSubtitles,
            includeAudio,
            onProgress: setProgress,
            signal: controller.signal,
          });
      setResult(rendered);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('Video export cancelled.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Video rendering failed.');
      }
      setProgress(null);
    } finally {
      abortRef.current = null;
      setRendering(false);
    }
  };

  const handleCancelRender = () => {
    abortRef.current?.abort();
  };

  return (
    <Modal
      open={open}
      onClose={rendering || synthesizingVoices ? () => {} : onClose}
      title="Render & Export Video"
      subtitle="Export 9:16 YouTube Shorts or 16:9 video with Neural TTS audio, captions, and offline WebM fallback"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Render Settings Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#14161A] border border-[#2A2D34] rounded p-3 text-xs">
          <div>
            <label className="block text-[#8E95A2] mb-1">Resolution</label>
            <select
              disabled={rendering}
              value={project.resolution}
              onChange={(e) =>
                updateProjectMeta({
                  resolution: e.target.value as ProjectResolution,
                })
              }
              className="w-full bg-[#1C1F25] border border-[#2D313A] rounded px-2 py-1 text-xs text-[#E6E8EC] disabled:opacity-60"
            >
              <option value="1080x1920">1080x1920 (Shorts 9:16)</option>
              <option value="720x1280">720x1280 (Shorts Fast)</option>
              <option value="1280x720">1280x720 (HD 16:9)</option>
              <option value="1920x1080">1920x1080 (FHD 16:9)</option>
            </select>
          </div>

          <div>
            <label className="block text-[#8E95A2] mb-1">Frame Rate</label>
            <select
              disabled={rendering}
              value={project.fps}
              onChange={(e) =>
                updateProjectMeta({ fps: Number(e.target.value) as 24 | 30 | 60 })
              }
              className="w-full bg-[#1C1F25] border border-[#2D313A] rounded px-2 py-1 text-xs text-[#E6E8EC] disabled:opacity-60"
            >
              <option value={24}>24 fps</option>
              <option value={30}>30 fps</option>
              <option value={60}>60 fps</option>
            </select>
          </div>

          <div>
            <label className="block text-[#8E95A2] mb-1">Video Format</label>
            <select
              disabled={rendering || useOfflineExporter}
              value={useOfflineExporter ? 'webm' : format}
              onChange={(e) => setFormat(e.target.value as 'mp4' | 'webm')}
              className="w-full bg-[#1C1F25] border border-[#2D313A] rounded px-2 py-1 text-xs text-[#E6E8EC] disabled:opacity-60"
            >
              <option value="mp4">MP4 (H.264 + AAC)</option>
              <option value="webm">WebM (VP8/VP9)</option>
            </select>
          </div>

          <div>
            <div className="text-[#8E95A2] mb-1">Duration</div>
            <div className="py-1 text-xs font-medium text-[#F3F4F6] font-[var(--font-mono)] tabular-nums">
              {totalDuration.toFixed(1)}s · {manifest.totalFrames}f
            </div>
          </div>
        </div>

        {/* Neural Voice Readiness Banner */}
        {dialogueCues.length > 0 && (
          <div className="p-3 rounded bg-[#14161A] border border-[#2A2D34] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#D1D5DB]">
              <span className="font-medium text-[#F3F4F6]">Neural TTS Voices:</span>{' '}
              <span
                className={
                  cachedDialogueCount === dialogueCues.length
                    ? 'text-emerald-400'
                    : 'text-[#F59E0B]'
                }
              >
                {cachedDialogueCount} / {dialogueCues.length} dialogue lines cached
              </span>
            </div>
            {cachedDialogueCount < dialogueCues.length && isOnline && (
              <button
                type="button"
                disabled={rendering || synthesizingVoices}
                onClick={() => {
                  void handleGenerateMissingVoices();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#065F46] hover:bg-[#047857] disabled:opacity-50 text-white rounded cursor-pointer"
              >
                {synthesizingVoices ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Mic className="w-3 h-3" />
                )}
                {synthesizingVoices ? 'Generating Voices…' : 'Generate AI Voices'}
              </button>
            )}
          </div>
        )}

        {/* Options Row */}
        <div className="flex flex-wrap items-center gap-5 px-1 text-xs text-[#D1D5DB]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={rendering}
              checked={includeSubtitles}
              onChange={(e) => setIncludeSubtitles(e.target.checked)}
              className="accent-[#2563EB]"
            />
            Burn Shorts captions into video
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={rendering}
              checked={includeAudio}
              onChange={(e) => setIncludeAudio(e.target.checked)}
              className="accent-[#2563EB]"
            />
            Include voice & SFX audio track
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={rendering || !isOnline}
              checked={useOfflineExporter}
              onChange={(e) => setOfflineBrowserRender(e.target.checked)}
              className="accent-[#2563EB]"
            />
            <span className="inline-flex items-center gap-1">
              <WifiOff className="w-3 h-3 text-[#9CA3AF]" />
              Offline Browser WebM (No Server)
            </span>
          </label>
        </div>

        {errorMsg && (
          <div className="p-3 rounded bg-red-950/60 border border-red-800/70 text-xs text-red-200 flex items-center gap-2">
            <XCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Primary Render Action & Progress */}
        <div className="p-4 rounded bg-[#14161A] border border-[#2A2D34] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#F3F4F6]">
                Export {useOfflineExporter ? 'Offline WEBM' : format.toUpperCase()} ({project.resolution})
              </div>
              <p className="text-xs text-[#9CA3AF] mt-0.5">
                {useOfflineExporter
                  ? 'Captures canvas frames and cached Neural TTS voices directly in the browser offline.'
                  : 'Renders every frame deterministically using Director Cam and encodes via FFmpeg.'}
              </p>
            </div>

            {rendering ? (
              <button
                type="button"
                onClick={handleCancelRender}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-900/60 hover:bg-red-800 text-red-100 border border-red-700/70 rounded cursor-pointer shrink-0"
              >
                Cancel Render
              </button>
            ) : (
              <button
                type="button"
                disabled={synthesizingVoices}
                onClick={handleStartRender}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white rounded cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Film className="w-3.5 h-3.5" />
                Render & Export {useOfflineExporter ? 'WEBM' : format.toUpperCase()}
              </button>
            )}
          </div>

          {progress && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#D1D5DB] flex items-center gap-1.5 truncate">
                  {rendering && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#60A5FA] shrink-0" />}
                  {progress.message}
                </span>
                <span className="font-[var(--font-mono)] tabular-nums text-[#9CA3AF] shrink-0 ml-2">
                  {progress.percent}%
                </span>
              </div>
              <div className="h-2 w-full bg-[#22262E] rounded overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Completed Video Player & Download */}
        {result && (
          <div className="rounded bg-[#14161A] border border-emerald-700/60 overflow-hidden">
            <div className="px-3.5 py-2.5 bg-emerald-950/35 border-b border-emerald-800/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-emerald-200 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate font-medium">
                  {result.fileName} ({formatBytes(result.sizeBytes)})
                  {result.renderedOffline ? ' · Offline Render' : ''}
                </span>
              </div>
              <a
                href={result.downloadUrl}
                download={result.fileName}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded shrink-0 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download {result.format.toUpperCase()}
              </a>
            </div>
            <div className="p-3 bg-[#0E1013] flex justify-center">
              <video
                src={result.videoUrl}
                controls
                playsInline
                className="max-h-60 w-auto rounded border border-[#262A32]"
              />
            </div>
          </div>
        )}

        {/* Secondary Manifest & Project Exports */}
        <div className="p-3 rounded bg-[#14161A] border border-[#2A2D34] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#D1D5DB]">
            <FileJson className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <span>Project & Remotion Manifest Exports</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={rendering}
              onClick={() => downloadRemotionManifest(project)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#22262E] hover:bg-[#2C313B] text-[#E6E8EC] border border-[#323640] rounded cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3 h-3" />
              Remotion JSON
            </button>
            <button
              type="button"
              disabled={rendering}
              onClick={() => downloadProjectJson(project)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#22262E] hover:bg-[#2C313B] text-[#E6E8EC] border border-[#323640] rounded cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3 h-3" />
              Project JSON
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
