import { create } from 'zustand';
import type {
  AnimationClipEvent,
  AudioCueEvent,
  CameraEvent,
  CharacterAppearance,
  CharacterDefinition,
  PropKind,
  SaveStatus,
  SceneCharacterInstance,
  SceneDefinition,
  ScenePropInstance,
  SelectionTarget,
  StoryForgeProject,
  TransformData,
  TransformGizmoMode,
} from '@/src/types/studio';
import { createStarterProject } from '@/src/story/orchestrator/sceneOrchestrator';
import { getTotalProjectDuration } from '@/src/engines/timeline/TimelineEngine';
import type { AiProviderConfig } from '@/src/types/ai';
import { createId } from '@/src/utils/id';

const MAX_HISTORY = 40;

interface StudioState {
  project: StoryForgeProject;
  past: StoryForgeProject[];
  future: StoryForgeProject[];

  currentTime: number;
  isPlaying: boolean;
  playbackRate: number;
  loopPlayback: boolean;
  cameraDirectorEnabled: boolean;
  theaterMode: boolean;
  viewportAspectLocked: boolean;
  transformMode: TransformGizmoMode;
  selection: SelectionTarget;
  activeSceneId: string;

  saveStatus: SaveStatus;
  lastSavedAt: string | null;
  saveError: string | null;
  audioMuted: boolean;
  aiProviderConfig: AiProviderConfig;

  // Project lifecycle
  loadProjectIntoStore: (project: StoryForgeProject) => void;
  applyProjectScenesUpdate: (project: StoryForgeProject) => void;
  updateProjectMeta: (patch: Partial<Pick<StoryForgeProject, 'title' | 'logline' | 'storyText' | 'fps' | 'resolution'>>) => void;

  // Undo / Redo
  undo: () => void;
  redo: () => void;

  // Playback & Viewport state
  setCurrentTime: (time: number) => void;
  setIsPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  setPlaybackRate: (rate: number) => void;
  setLoopPlayback: (loop: boolean) => void;
  setCameraDirectorEnabled: (enabled: boolean) => void;
  setTheaterMode: (enabled: boolean) => void;
  toggleTheaterMode: () => void;
  setViewportAspectLocked: (locked: boolean) => void;
  setTransformMode: (mode: TransformGizmoMode) => void;
  setSelection: (selection: SelectionTarget) => void;
  setActiveSceneId: (sceneId: string) => void;
  setAudioMuted: (muted: boolean) => void;
  setAiProviderConfig: (patch: Partial<AiProviderConfig>) => void;
  setSaveStatus: (status: SaveStatus, error?: string | null) => void;

  // Scene operations
  addScene: () => void;
  duplicateScene: (sceneId: string) => void;
  deleteScene: (sceneId: string) => void;
  moveSceneOrder: (sceneId: string, direction: -1 | 1) => void;
  updateScene: (sceneId: string, patch: Partial<Pick<SceneDefinition, 'title' | 'summary' | 'duration' | 'environmentPreset' | 'lightingMood'>>) => void;
  replaceAllScenes: (scenes: SceneDefinition[]) => void;

  // Characters & Library
  addCharacterDefinition: (def: CharacterDefinition) => void;
  updateCharacterAppearance: (characterId: string, patch: Partial<CharacterAppearance>) => void;
  addCharacterToScene: (sceneId: string, characterId: string) => void;
  removeCharacterFromScene: (sceneId: string, instanceId: string) => void;
  updateCharacterInstanceTransform: (sceneId: string, instanceId: string, transform: TransformData) => void;
  updateCharacterInstanceMeta: (sceneId: string, instanceId: string, patch: Partial<Pick<SceneCharacterInstance, 'name' | 'visible'>>) => void;

  // Props
  addPropToScene: (sceneId: string, kind: PropKind, name: string, color: string) => void;
  removePropFromScene: (sceneId: string, instanceId: string) => void;
  updatePropInstance: (sceneId: string, instanceId: string, patch: Partial<Pick<ScenePropInstance, 'name' | 'color' | 'transform'>>) => void;

  // Timeline Events (Animation, Camera, Audio)
  addAnimationEvent: (sceneId: string, ev: Omit<AnimationClipEvent, 'id' | 'sceneId'>) => void;
  updateAnimationEvent: (sceneId: string, eventId: string, patch: Partial<AnimationClipEvent>) => void;
  deleteAnimationEvent: (sceneId: string, eventId: string) => void;

  addCameraEvent: (sceneId: string, ev: Omit<CameraEvent, 'id' | 'sceneId'>) => void;
  updateCameraEvent: (sceneId: string, eventId: string, patch: Partial<CameraEvent>) => void;
  deleteCameraEvent: (sceneId: string, eventId: string) => void;

  addAudioEvent: (sceneId: string, ev: Omit<AudioCueEvent, 'id' | 'sceneId'>) => void;
  updateAudioEvent: (sceneId: string, eventId: string, patch: Partial<AudioCueEvent>) => void;
  deleteAudioEvent: (sceneId: string, eventId: string) => void;
}

const initialProject = createStarterProject();

function commitProjectChange(
  state: StudioState,
  updater: (prev: StoryForgeProject) => StoryForgeProject,
): Partial<StudioState> {
  const next = updater(state.project);
  const stamped: StoryForgeProject = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  const nextPast = [...state.past.slice(-(MAX_HISTORY - 1)), state.project];
  return {
    project: stamped,
    past: nextPast,
    future: [],
    saveStatus: 'unsaved',
    saveError: null,
  };
}

export const useStudioStore = create<StudioState>((set, get) => ({
  project: initialProject,
  past: [],
  future: [],

  currentTime: 0,
  isPlaying: false,
  playbackRate: 1,
  loopPlayback: true,
  cameraDirectorEnabled: true,
  theaterMode: false,
  viewportAspectLocked: true,
  transformMode: 'translate',
  selection: {
    kind: 'character',
    sceneId: initialProject.scenes[0].id,
    id: initialProject.scenes[0].characters[0].id,
  },
  activeSceneId: initialProject.scenes[0].id,

  saveStatus: 'unsaved',
  lastSavedAt: null,
  saveError: null,
  audioMuted: false,
  aiProviderConfig: {
    provider: 'gemini',
    baseUrl: '',
    model: 'gemini-4-hydrogen',
    apiKey: '',
  },

  loadProjectIntoStore: (project) => {
    const firstScene = project.scenes[0];
    set({
      project,
      past: [],
      future: [],
      currentTime: 0,
      isPlaying: false,
      activeSceneId: firstScene?.id ?? '',
      selection: firstScene ? { kind: 'scene', id: firstScene.id } : null,
      saveStatus: 'saved',
      lastSavedAt: new Date().toISOString(),
      saveError: null,
    });
  },

  applyProjectScenesUpdate: (nextProject) =>
    set((state) =>
      commitProjectChange(state, () => nextProject),
    ),

  updateProjectMeta: (patch) =>
    set((state) =>
      commitProjectChange(state, (p) => ({
        ...p,
        ...patch,
      })),
    ),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        project: previous,
        past: state.past.slice(0, -1),
        future: [state.project, ...state.future.slice(0, MAX_HISTORY - 1)],
        saveStatus: 'unsaved',
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        project: next,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), state.project],
        future: state.future.slice(1),
        saveStatus: 'unsaved',
      };
    }),

  setCurrentTime: (time) => {
    const total = getTotalProjectDuration(get().project);
    const clamped = Math.max(0, Math.min(time, total));
    set({ currentTime: clamped });
  },

  setIsPlaying: (isPlaying) => set({ isPlaying }),
  togglePlay: () => set((s) => ({ isPlaying: !s.isPlaying })),
  setPlaybackRate: (playbackRate) => set({ playbackRate }),
  setLoopPlayback: (loopPlayback) => set({ loopPlayback }),
  setCameraDirectorEnabled: (cameraDirectorEnabled) => set({ cameraDirectorEnabled }),
  setTheaterMode: (theaterMode) =>
    set((s) => ({
      theaterMode,
      cameraDirectorEnabled: theaterMode ? true : s.cameraDirectorEnabled,
    })),
  toggleTheaterMode: () =>
    set((s) => {
      const next = !s.theaterMode;
      return {
        theaterMode: next,
        cameraDirectorEnabled: next ? true : s.cameraDirectorEnabled,
      };
    }),
  setTransformMode: (transformMode) => set({ transformMode }),
  setViewportAspectLocked: (viewportAspectLocked) => set({ viewportAspectLocked }),
  setSelection: (selection) => set({ selection }),
  setActiveSceneId: (activeSceneId) => set({ activeSceneId }),
  setAudioMuted: (audioMuted) => set({ audioMuted }),
  setAiProviderConfig: (patch) =>
    set((s) => ({
      aiProviderConfig: { ...s.aiProviderConfig, ...patch },
    })),
  setSaveStatus: (saveStatus, saveError = null) =>
    set((s) => ({
      saveStatus,
      saveError,
      lastSavedAt: saveStatus === 'saved' ? new Date().toISOString() : s.lastSavedAt,
    })),

  addScene: () =>
    set((state) => {
      const idx = state.project.scenes.length;
      const newSceneId = createId('scene');
      const firstChar = state.project.characterLibrary[0];
      const newInstId = createId('inst');
      const newScene: SceneDefinition = {
        id: newSceneId,
        title: `${String(idx + 1).padStart(2, '0')}. New Scene`,
        summary: 'Describe what happens in this scene.',
        order: idx,
        duration: 6,
        environmentPreset: idx % 2 === 0 ? 'town_plaza' : 'main_street',
        lightingMood: 'daylight',
        characters: firstChar
          ? [
              {
                id: newInstId,
                characterId: firstChar.id,
                name: firstChar.name,
                transform: { position: [0, 0.12, -5], rotation: [0, 0, 0], scale: [1, 1, 1] },
                visible: true,
              },
            ]
          : [],
        props: [],
        animationEvents: [],
        cameraEvents: [
          {
            id: createId('cam'),
            sceneId: newSceneId,
            preset: 'establishing',
            startTime: 0,
            duration: 4,
            targetInstanceId: firstChar ? newInstId : undefined,
            intensity: 1,
            fov: 45,
          },
        ],
        audioEvents: [],
      };
      return {
        ...commitProjectChange(state, (p) => ({
          ...p,
          scenes: [...p.scenes, newScene],
        })),
        activeSceneId: newSceneId,
        selection: { kind: 'scene', id: newSceneId },
      };
    }),

  duplicateScene: (sceneId) =>
    set((state) => {
      const source = state.project.scenes.find((s) => s.id === sceneId);
      if (!source) return state;
      const copyId = createId('scene');
      const idMap = new Map<string, string>();
      const characters = source.characters.map((c) => {
        const nid = createId('inst');
        idMap.set(c.id, nid);
        return { ...c, id: nid, transform: { ...c.transform } };
      });
      const props = source.props.map((pr) => {
        const nid = createId('prop');
        idMap.set(pr.id, nid);
        return { ...pr, id: nid, transform: { ...pr.transform } };
      });
      const copy: SceneDefinition = {
        ...source,
        id: copyId,
        title: `${source.title} (Copy)`,
        order: state.project.scenes.length,
        characters,
        props,
        animationEvents: source.animationEvents.map((a) => ({
          ...a,
          id: createId('anim'),
          sceneId: copyId,
          targetInstanceId: idMap.get(a.targetInstanceId) ?? a.targetInstanceId,
        })),
        cameraEvents: source.cameraEvents.map((c) => ({
          ...c,
          id: createId('cam'),
          sceneId: copyId,
          targetInstanceId: c.targetInstanceId
            ? idMap.get(c.targetInstanceId) ?? c.targetInstanceId
            : undefined,
        })),
        audioEvents: source.audioEvents.map((au) => ({
          ...au,
          id: createId('aud'),
          sceneId: copyId,
        })),
      };
      return {
        ...commitProjectChange(state, (p) => ({
          ...p,
          scenes: [...p.scenes, copy],
        })),
        activeSceneId: copyId,
        selection: { kind: 'scene', id: copyId },
      };
    }),

  deleteScene: (sceneId) =>
    set((state) => {
      if (state.project.scenes.length <= 1) return state;
      const remaining = state.project.scenes
        .filter((s) => s.id !== sceneId)
        .map((s, idx) => ({ ...s, order: idx }));
      const nextActive = remaining[0]?.id ?? '';
      return {
        ...commitProjectChange(state, (p) => ({
          ...p,
          scenes: remaining,
        })),
        activeSceneId: nextActive,
        selection: nextActive ? { kind: 'scene', id: nextActive } : null,
      };
    }),

  moveSceneOrder: (sceneId, direction) =>
    set((state) => {
      const idx = state.project.scenes.findIndex((s) => s.id === sceneId);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= state.project.scenes.length) {
        return state;
      }
      const nextScenes = state.project.scenes.slice();
      const [item] = nextScenes.splice(idx, 1);
      nextScenes.splice(targetIdx, 0, item);
      return commitProjectChange(state, (p) => ({
        ...p,
        scenes: nextScenes.map((s, i) => ({ ...s, order: i })),
      }));
    }),

  updateScene: (sceneId, patch) =>
    set((state) =>
      commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
      })),
    ),

  replaceAllScenes: (scenes) =>
    set((state) => ({
      ...commitProjectChange(state, (p) => ({
        ...p,
        scenes,
      })),
      activeSceneId: scenes[0]?.id ?? '',
      currentTime: 0,
      selection: scenes[0] ? { kind: 'scene', id: scenes[0].id } : null,
    })),

  addCharacterDefinition: (def) =>
    set((state) =>
      commitProjectChange(state, (p) => ({
        ...p,
        characterLibrary: [...p.characterLibrary, def],
      })),
    ),

  updateCharacterAppearance: (characterId, patch) =>
    set((state) =>
      commitProjectChange(state, (p) => ({
        ...p,
        characterLibrary: p.characterLibrary.map((c) =>
          c.id === characterId
            ? { ...c, appearance: { ...c.appearance, ...patch } }
            : c,
        ),
      })),
    ),

  addCharacterToScene: (sceneId, characterId) =>
    set((state) => {
      const def = state.project.characterLibrary.find((c) => c.id === characterId);
      if (!def) return state;
      const targetScene = state.project.scenes.find((s) => s.id === sceneId);
      const count = targetScene?.characters.length ?? 0;
      const instId = createId('inst');
      const instance: SceneCharacterInstance = {
        id: instId,
        characterId: def.id,
        name: def.name,
        transform: {
          position: [(count - 1) * 1.8, 0.12, -5.2 + (count % 2) * 1.4],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        },
        visible: true,
      };
      return {
        ...commitProjectChange(state, (p) => ({
          ...p,
          scenes: p.scenes.map((s) =>
            s.id === sceneId ? { ...s, characters: [...s.characters, instance] } : s,
          ),
        })),
        selection: { kind: 'character', sceneId, id: instId },
      };
    }),

  removeCharacterFromScene: (sceneId, instanceId) =>
    set((state) => ({
      ...commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                characters: s.characters.filter((c) => c.id !== instanceId),
                animationEvents: s.animationEvents.filter((a) => a.targetInstanceId !== instanceId),
                cameraEvents: s.cameraEvents.map((cam) =>
                  cam.targetInstanceId === instanceId ? { ...cam, targetInstanceId: undefined } : cam,
                ),
              }
            : s,
        ),
      })),
      selection: { kind: 'scene', id: sceneId },
    })),

  updateCharacterInstanceTransform: (sceneId, instanceId, transform) =>
    set((state) =>
      commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                characters: s.characters.map((c) =>
                  c.id === instanceId ? { ...c, transform } : c,
                ),
              }
            : s,
        ),
      })),
    ),

  updateCharacterInstanceMeta: (sceneId, instanceId, patch) =>
    set((state) =>
      commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                characters: s.characters.map((c) =>
                  c.id === instanceId ? { ...c, ...patch } : c,
                ),
              }
            : s,
        ),
      })),
    ),

  addPropToScene: (sceneId, kind, name, color) =>
    set((state) => {
      const propId = createId('prop');
      const targetScene = state.project.scenes.find((s) => s.id === sceneId);
      const count = targetScene?.props.length ?? 0;
      const newProp: ScenePropInstance = {
        id: propId,
        kind,
        name,
        color,
        transform: {
          position: [count * 1.4 - 1, 0.12, -3.5],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        },
      };
      return {
        ...commitProjectChange(state, (p) => ({
          ...p,
          scenes: p.scenes.map((s) =>
            s.id === sceneId ? { ...s, props: [...s.props, newProp] } : s,
          ),
        })),
        selection: { kind: 'prop', sceneId, id: propId },
      };
    }),

  removePropFromScene: (sceneId, instanceId) =>
    set((state) => ({
      ...commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? { ...s, props: s.props.filter((pr) => pr.id !== instanceId) }
            : s,
        ),
      })),
      selection: { kind: 'scene', id: sceneId },
    })),

  updatePropInstance: (sceneId, instanceId, patch) =>
    set((state) =>
      commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                props: s.props.map((pr) =>
                  pr.id === instanceId ? { ...pr, ...patch } : pr,
                ),
              }
            : s,
        ),
      })),
    ),

  addAnimationEvent: (sceneId, ev) =>
    set((state) => {
      const id = createId('anim');
      return {
        ...commitProjectChange(state, (p) => ({
          ...p,
          scenes: p.scenes.map((s) =>
            s.id === sceneId
              ? { ...s, animationEvents: [...s.animationEvents, { ...ev, id, sceneId }] }
              : s,
          ),
        })),
        selection: { kind: 'animation_event', sceneId, id },
      };
    }),

  updateAnimationEvent: (sceneId, eventId, patch) =>
    set((state) =>
      commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                animationEvents: s.animationEvents.map((a) =>
                  a.id === eventId ? { ...a, ...patch } : a,
                ),
              }
            : s,
        ),
      })),
    ),

  deleteAnimationEvent: (sceneId, eventId) =>
    set((state) => ({
      ...commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                animationEvents: s.animationEvents.filter((a) => a.id !== eventId),
              }
            : s,
        ),
      })),
      selection: { kind: 'scene', id: sceneId },
    })),

  addCameraEvent: (sceneId, ev) =>
    set((state) => {
      const id = createId('cam');
      return {
        ...commitProjectChange(state, (p) => ({
          ...p,
          scenes: p.scenes.map((s) =>
            s.id === sceneId
              ? { ...s, cameraEvents: [...s.cameraEvents, { ...ev, id, sceneId }] }
              : s,
          ),
        })),
        selection: { kind: 'camera_event', sceneId, id },
      };
    }),

  updateCameraEvent: (sceneId, eventId, patch) =>
    set((state) =>
      commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                cameraEvents: s.cameraEvents.map((c) =>
                  c.id === eventId ? { ...c, ...patch } : c,
                ),
              }
            : s,
        ),
      })),
    ),

  deleteCameraEvent: (sceneId, eventId) =>
    set((state) => ({
      ...commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? { ...s, cameraEvents: s.cameraEvents.filter((c) => c.id !== eventId) }
            : s,
        ),
      })),
      selection: { kind: 'scene', id: sceneId },
    })),

  addAudioEvent: (sceneId, ev) =>
    set((state) => {
      const id = createId('aud');
      return {
        ...commitProjectChange(state, (p) => ({
          ...p,
          scenes: p.scenes.map((s) =>
            s.id === sceneId
              ? { ...s, audioEvents: [...s.audioEvents, { ...ev, id, sceneId }] }
              : s,
          ),
        })),
        selection: { kind: 'audio_event', sceneId, id },
      };
    }),

  updateAudioEvent: (sceneId, eventId, patch) =>
    set((state) =>
      commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                audioEvents: s.audioEvents.map((a) =>
                  a.id === eventId ? { ...a, ...patch } : a,
                ),
              }
            : s,
        ),
      })),
    ),

  deleteAudioEvent: (sceneId, eventId) =>
    set((state) => ({
      ...commitProjectChange(state, (p) => ({
        ...p,
        scenes: p.scenes.map((s) =>
          s.id === sceneId
            ? { ...s, audioEvents: s.audioEvents.filter((a) => a.id !== eventId) }
            : s,
        ),
      })),
      selection: { kind: 'scene', id: sceneId },
    })),
}));
