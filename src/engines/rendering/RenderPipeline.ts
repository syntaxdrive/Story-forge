import type { SelectionTarget, StoryForgeProject } from '@/src/types/studio';
import {
  computeSceneSpans,
  getTotalProjectDuration,
  resolveTimelineAtTime,
} from '@/src/engines/timeline/TimelineEngine';
import type { SceneEngine } from '@/src/engines/scene/SceneEngine';
import {
  renderProjectAudioBuffer,
  renderProjectAudioWav,
} from '@/src/engines/audio/OfflineAudioRenderer';

export interface RenderJobSpec {
  jobId: string;
  targetPipeline: 'remotion-ffmpeg-worker';
  schemaVersion: number;
  projectId: string;
  projectTitle: string;
  fps: 24 | 30 | 60;
  resolution: {
    width: number;
    height: number;
    label: '1080x1920' | '720x1280' | '1280x720' | '1920x1080';
  };
  totalDurationSeconds: number;
  totalFrames: number;
  compositionProps: {
    project: StoryForgeProject;
    sceneFrameRanges: Array<{
      sceneId: string;
      title: string;
      fromFrame: number;
      durationInFrames: number;
    }>;
  };
  generatedAt: string;
}

export interface RenderProgress {
  phase: 'initializing' | 'rendering_frames' | 'synthesizing_audio' | 'encoding_video' | 'completed';
  currentFrame: number;
  totalFrames: number;
  percent: number;
  message: string;
}

export interface RenderedVideoResult {
  jobId: string;
  format: 'mp4' | 'webm';
  sizeBytes: number;
  videoUrl: string;
  downloadUrl: string;
  fileName: string;
  renderedOffline?: boolean;
}

export function buildRemotionRenderManifest(project: StoryForgeProject): RenderJobSpec {
  const [wStr, hStr] = project.resolution.split('x');
  const width = Number(wStr) || 1080;
  const height = Number(hStr) || 1920;
  const fps = project.fps;
  const totalDuration = getTotalProjectDuration(project);
  const spans = computeSceneSpans(project.scenes);

  return {
    jobId: `render_${project.id}_${Date.now()}`,
    targetPipeline: 'remotion-ffmpeg-worker',
    schemaVersion: project.schemaVersion,
    projectId: project.id,
    projectTitle: project.title,
    fps,
    resolution: {
      width,
      height,
      label: project.resolution,
    },
    totalDurationSeconds: totalDuration,
    totalFrames: Math.max(1, Math.round(totalDuration * fps)),
    compositionProps: {
      project,
      sceneFrameRanges: spans.map((s) => ({
        sceneId: s.scene.id,
        title: s.scene.title,
        fromFrame: Math.round(s.startTime * fps),
        durationInFrames: Math.max(1, Math.round(s.scene.duration * fps)),
      })),
    },
    generatedAt: new Date().toISOString(),
  };
}

export function downloadRemotionManifest(project: StoryForgeProject): void {
  const manifest = buildRemotionRenderManifest(project);
  const json = JSON.stringify(manifest, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeName =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'storyforge';
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName}.remotion-manifest.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function drawSubtitleOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  speaker: string | undefined,
  text: string,
): void {
  const isVertical = height > width;
  const fontSize = isVertical
    ? Math.max(26, Math.round(width * 0.044))
    : Math.max(18, Math.round(height * 0.032));
  ctx.save();
  ctx.font = `700 ${fontSize}px "Public Sans", system-ui, sans-serif`;
  ctx.textBaseline = 'middle';

  const prefix = speaker ? `${speaker}: ` : '';
  const fullLine = `${prefix}${text}`;
  const maxBoxW = isVertical ? width * 0.88 : width * 0.82;

  const words = fullLine.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxBoxW - 44 && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  const visibleLines = lines.slice(0, isVertical ? 3 : 2);

  const lineH = fontSize * 1.32;
  const padX = 24;
  const padY = 14;
  const textMaxW = Math.max(...visibleLines.map((l) => ctx.measureText(l).width), 80);
  const boxW = Math.min(maxBoxW, textMaxW + padX * 2);
  const boxH = visibleLines.length * lineH + padY * 2;
  const boxX = (width - boxW) / 2;
  // For 9:16 YouTube Shorts, keep captions above the bottom-right UI buttons (~17% from bottom)
  const bottomMargin = isVertical ? height * 0.16 : Math.max(24, height * 0.045);
  const boxY = height - boxH - bottomMargin;

  ctx.fillStyle = 'rgba(12, 14, 18, 0.88)';
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = isVertical ? 2.5 : 1.5;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  visibleLines.forEach((line, idx) => {
    const ly = boxY + padY + lineH * (idx + 0.5);
    ctx.fillStyle = '#F9FAFB';
    ctx.fillText(line, width / 2, ly);
  });

  ctx.restore();
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.88): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode frame canvas to JPEG.'));
      },
      'image/jpeg',
      quality,
    );
  });
}

function drawFrameWithSubtitles(
  compCtx: CanvasRenderingContext2D,
  sceneEngine: SceneEngine,
  project: StoryForgeProject,
  timeSec: number,
  width: number,
  height: number,
  includeSubtitles: boolean,
): string {
  const resolved = resolveTimelineAtTime(project, timeSec);
  const webglCanvas = sceneEngine.renderExportFrame(
    resolved.scene,
    project.characterLibrary,
    resolved.localTime,
  );

  compCtx.clearRect(0, 0, width, height);
  compCtx.drawImage(webglCanvas, 0, 0, width, height);

  if (includeSubtitles) {
    const activeDialogue = resolved.scene.audioEvents.find(
      (a) =>
        a.type === 'dialogue' &&
        a.text &&
        resolved.localTime >= a.startTime &&
        resolved.localTime <= a.startTime + a.duration,
    );
    if (activeDialogue?.text) {
      drawSubtitleOverlay(
        compCtx,
        width,
        height,
        activeDialogue.speakerName,
        activeDialogue.text,
      );
    }
  }

  return resolved.scene.title;
}

export async function renderAndEncodeProjectVideo(params: {
  project: StoryForgeProject;
  sceneEngine: SceneEngine;
  restoreSelection: SelectionTarget;
  format: 'mp4' | 'webm';
  includeSubtitles: boolean;
  includeAudio: boolean;
  onProgress: (p: RenderProgress) => void;
  signal: AbortSignal;
}): Promise<RenderedVideoResult> {
  const {
    project,
    sceneEngine,
    restoreSelection,
    format,
    includeSubtitles,
    includeAudio,
    onProgress,
    signal,
  } = params;

  const [wStr, hStr] = project.resolution.split('x');
  const width = Number(wStr) || 1080;
  const height = Number(hStr) || 1920;
  const fps = project.fps;
  const totalDuration = getTotalProjectDuration(project);
  const totalFrames = Math.max(1, Math.round(totalDuration * fps));

  onProgress({
    phase: 'initializing',
    currentFrame: 0,
    totalFrames,
    percent: 2,
    message: `Initializing ${width}x${height} @ ${fps}fps render job…`,
  });

  const initRes = await fetch('/api/render/jobs/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      projectTitle: project.title,
      width,
      height,
      fps,
      totalFrames,
      format,
    }),
    signal,
  });

  const initData = (await initRes.json()) as { jobId?: string; error?: string };
  if (!initRes.ok || !initData.jobId) {
    throw new Error(initData.error || 'Failed to initialize render job.');
  }

  const jobId = initData.jobId;
  const compCanvas = document.createElement('canvas');
  compCanvas.width = width;
  compCanvas.height = height;
  const compCtx = compCanvas.getContext('2d');
  if (!compCtx) {
    throw new Error('Unable to create 2D compositing context.');
  }

  try {
    sceneEngine.beginExportSession(width, height);
    const pendingUploads = new Set<Promise<void>>();
    const MAX_CONCURRENT_UPLOADS = 4;

    try {
      for (let frame = 0; frame < totalFrames; frame++) {
        if (signal.aborted) {
          throw new DOMException('Render aborted by user.', 'AbortError');
        }

        const t = frame / fps;
        const sceneTitle = drawFrameWithSubtitles(
          compCtx,
          sceneEngine,
          project,
          t,
          width,
          height,
          includeSubtitles,
        );

        const frameBlob = await canvasToJpegBlob(compCanvas, 0.88);

        if (pendingUploads.size >= MAX_CONCURRENT_UPLOADS) {
          await Promise.race(pendingUploads);
        }

        const uploadPromise = fetch(`/api/render/jobs/${jobId}/frames/${frame}`, {
          method: 'POST',
          headers: { 'Content-Type': 'image/jpeg' },
          body: frameBlob,
          signal,
        }).then(async (uploadRes) => {
          if (!uploadRes.ok) {
            const errJson = (await uploadRes.json().catch(() => ({}))) as { error?: string };
            throw new Error(errJson.error || `Failed to upload frame ${frame}.`);
          }
        });

        pendingUploads.add(uploadPromise);
        void uploadPromise.finally(() => {
          pendingUploads.delete(uploadPromise);
        });

        const pct = 4 + ((frame + 1) / totalFrames) * 76;
        onProgress({
          phase: 'rendering_frames',
          currentFrame: frame + 1,
          totalFrames,
          percent: Math.round(pct),
          message: `Rendering frame ${frame + 1} of ${totalFrames} (${sceneTitle})…`,
        });

        if (frame % 3 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      await Promise.all(pendingUploads);
    } finally {
      sceneEngine.endExportSession(restoreSelection);
    }

    if (includeAudio) {
      if (signal.aborted) {
        throw new DOMException('Render aborted by user.', 'AbortError');
      }
      onProgress({
        phase: 'synthesizing_audio',
        currentFrame: totalFrames,
        totalFrames,
        percent: 84,
        message: 'Mixing Neural TTS voices and timeline SFX…',
      });
      const wavBuffer = await renderProjectAudioWav(project, false);
      const audioRes = await fetch(`/api/render/jobs/${jobId}/audio`, {
        method: 'POST',
        headers: { 'Content-Type': 'audio/wav' },
        body: wavBuffer,
        signal,
      });
      if (!audioRes.ok) {
        const errJson = (await audioRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || 'Failed to upload synthesized audio track.');
      }
    }

    if (signal.aborted) {
      throw new DOMException('Render aborted by user.', 'AbortError');
    }

    onProgress({
      phase: 'encoding_video',
      currentFrame: totalFrames,
      totalFrames,
      percent: 92,
      message: `Encoding ${format.toUpperCase()} video with FFmpeg…`,
    });

    const finRes = await fetch(`/api/render/jobs/${jobId}/finalize`, {
      method: 'POST',
      signal,
    });
    const finData = (await finRes.json()) as {
      ok?: boolean;
      error?: string;
      format?: 'mp4' | 'webm';
      sizeBytes?: number;
      videoUrl?: string;
      downloadUrl?: string;
      fileName?: string;
    };

    if (!finRes.ok || !finData.ok || !finData.videoUrl || !finData.downloadUrl) {
      throw new Error(finData.error || 'FFmpeg video encoding failed.');
    }

    onProgress({
      phase: 'completed',
      currentFrame: totalFrames,
      totalFrames,
      percent: 100,
      message: 'Video ready for preview and download.',
    });

    return {
      jobId,
      format: finData.format ?? format,
      sizeBytes: finData.sizeBytes ?? 0,
      videoUrl: finData.videoUrl,
      downloadUrl: finData.downloadUrl,
      fileName: finData.fileName ?? `storyforge.${format}`,
    };
  } catch (err) {
    void fetch(`/api/render/jobs/${jobId}`, { method: 'DELETE' }).catch(() => {});
    throw err;
  }
}

/**
 * 100% Offline Browser WebM Export (works without server/internet using MediaRecorder + WebAudio)
 */
export async function renderOfflineWebmVideo(params: {
  project: StoryForgeProject;
  sceneEngine: SceneEngine;
  restoreSelection: SelectionTarget;
  includeSubtitles: boolean;
  includeAudio: boolean;
  onProgress: (p: RenderProgress) => void;
  signal: AbortSignal;
}): Promise<RenderedVideoResult> {
  const {
    project,
    sceneEngine,
    restoreSelection,
    includeSubtitles,
    includeAudio,
    onProgress,
    signal,
  } = params;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Browser MediaRecorder is not supported in this browser.');
  }

  const [wStr, hStr] = project.resolution.split('x');
  const width = Number(wStr) || 1080;
  const height = Number(hStr) || 1920;
  const fps = project.fps;
  const totalDuration = getTotalProjectDuration(project);
  const totalFrames = Math.max(1, Math.round(totalDuration * fps));

  onProgress({
    phase: 'synthesizing_audio',
    currentFrame: 0,
    totalFrames,
    percent: 5,
    message: 'Preparing offline audio track & canvas stream…',
  });

  const audioBuffer = includeAudio ? await renderProjectAudioBuffer(project, false) : null;

  const compCanvas = document.createElement('canvas');
  compCanvas.width = width;
  compCanvas.height = height;
  const compCtx = compCanvas.getContext('2d');
  if (!compCtx) {
    throw new Error('Unable to create 2D compositing context.');
  }

  const videoStream = compCanvas.captureStream(fps);
  let audioCtx: AudioContext | null = null;
  let combinedStream = videoStream;

  if (audioBuffer) {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtor) {
      audioCtx = new AudioCtor();
      await audioCtx.resume();
      const dest = audioCtx.createMediaStreamDestination();
      const src = audioCtx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(dest);
      combinedStream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);
      src.start(audioCtx.currentTime + 0.05);
    }
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };
    recorder.onerror = () => {
      reject(new Error('Offline MediaRecorder failed during recording.'));
    };
  });

  sceneEngine.beginExportSession(width, height);
  recorder.start(250);

  try {
    const startMs = performance.now();
    await new Promise<void>((resolve, reject) => {
      const tick = () => {
        if (signal.aborted) {
          reject(new DOMException('Offline render aborted.', 'AbortError'));
          return;
        }
        const elapsedSec = (performance.now() - startMs) / 1000;
        const clampedSec = Math.min(totalDuration, elapsedSec);
        const frameNum = Math.min(totalFrames, Math.floor(clampedSec * fps) + 1);

        const sceneTitle = drawFrameWithSubtitles(
          compCtx,
          sceneEngine,
          project,
          clampedSec,
          width,
          height,
          includeSubtitles,
        );

        onProgress({
          phase: 'rendering_frames',
          currentFrame: frameNum,
          totalFrames,
          percent: Math.min(96, Math.round(8 + (clampedSec / totalDuration) * 88)),
          message: `Recording offline WebM (${clampedSec.toFixed(1)}s / ${totalDuration.toFixed(1)}s · ${sceneTitle})…`,
        });

        if (elapsedSec >= totalDuration) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    sceneEngine.endExportSession(restoreSelection);
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
    }
  }

  const webmBlob = await stoppedPromise;
  const objectUrl = URL.createObjectURL(webmBlob);
  const safeTitle =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'storyforge-short';

  onProgress({
    phase: 'completed',
    currentFrame: totalFrames,
    totalFrames,
    percent: 100,
    message: 'Offline WebM ready for preview and download.',
  });

  return {
    jobId: `offline_${Date.now()}`,
    format: 'webm',
    sizeBytes: webmBlob.size,
    videoUrl: objectUrl,
    downloadUrl: objectUrl,
    fileName: `${safeTitle}.webm`,
    renderedOffline: true,
  };
}
