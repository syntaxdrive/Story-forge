import type { SceneDefinition, SceneTimeSpan, StoryForgeProject } from '@/src/types/studio';

export function computeSceneSpans(scenes: SceneDefinition[]): SceneTimeSpan[] {
  let cursor = 0;
  return scenes.map((scene, index) => {
    const startTime = cursor;
    const dur = Math.max(1, scene.duration);
    const endTime = startTime + dur;
    cursor = endTime;
    return {
      scene,
      index,
      startTime,
      endTime,
    };
  });
}

export function getTotalProjectDuration(project: StoryForgeProject): number {
  return project.scenes.reduce((acc, s) => acc + Math.max(1, s.duration), 0);
}

export interface ResolvedTimelinePoint {
  globalTime: number;
  localTime: number;
  scene: SceneDefinition;
  sceneIndex: number;
  sceneStartTime: number;
  sceneEndTime: number;
}

export function resolveTimelineAtTime(
  project: StoryForgeProject,
  globalTime: number,
): ResolvedTimelinePoint {
  const spans = computeSceneSpans(project.scenes);
  const total = spans.length > 0 ? spans[spans.length - 1].endTime : 0;
  const clamped = Math.max(0, Math.min(globalTime, Math.max(0, total - 0.0001)));

  for (const span of spans) {
    if (clamped >= span.startTime && clamped < span.endTime) {
      return {
        globalTime: clamped,
        localTime: clamped - span.startTime,
        scene: span.scene,
        sceneIndex: span.index,
        sceneStartTime: span.startTime,
        sceneEndTime: span.endTime,
      };
    }
  }

  const last = spans[spans.length - 1];
  return {
    globalTime: total,
    localTime: last ? last.scene.duration : 0,
    scene: last.scene,
    sceneIndex: last.index,
    sceneStartTime: last.startTime,
    sceneEndTime: last.endTime,
  };
}

export function getSceneStartOffset(project: StoryForgeProject, sceneId: string): number {
  const spans = computeSceneSpans(project.scenes);
  const found = spans.find((s) => s.scene.id === sceneId);
  return found ? found.startTime : 0;
}
