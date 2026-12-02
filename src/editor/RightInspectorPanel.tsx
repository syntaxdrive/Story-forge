import { useState } from 'react';
import { Loader2, Mic, Play, Plus, Trash2 } from 'lucide-react';
import {
  ENVIRONMENT_PRESETS,
  LIGHTING_MOODS,
} from '@/src/assets/environments/environmentPresets';
import { CAMERA_PRESET_LABELS } from '@/src/engines/camera/CameraDirector';
import { AudioEngine } from '@/src/engines/audio/AudioEngine';
import { generateAndCacheTtsForCue } from '@/src/engines/audio/ttsService';
import {
  pickDefaultVoiceForSpeaker,
  VOICE_STYLE_PRESETS,
  YOUTUBE_VOICE_PRESETS,
} from '@/src/engines/audio/voiceCatalog';
import { useStudioStore } from '@/src/state/useStudioStore';
import type {
  AudioCueType,
  CameraPresetType,
  CharacterAccessory,
  CharacterActionType,
  CharacterBodyBuild,
  EnvironmentPresetId,
  FaceExpression,
  HairStyle,
  LightingMoodId,
  MaterialFinish,
  Vec3,
} from '@/src/types/studio';

const previewAudioEngine = new AudioEngine();

function NumberTupleInput({
  label,
  value,
  step = 0.2,
  onChange,
}: {
  label: string;
  value: Vec3;
  step?: number;
  onChange: (next: Vec3) => void;
}) {
  const axes = ['X', 'Y', 'Z'] as const;
  return (
    <div>
      <div className="text-[11px] font-medium text-[#9CA3AF] mb-1">{label}</div>
      <div className="grid grid-cols-3 gap-1.5">
        {axes.map((axis, idx) => (
          <label key={axis} className="block">
            <span className="sr-only">{label} {axis}</span>
            <div className="flex items-center bg-[#111214] border border-[#2D313A] rounded px-1.5 py-1">
              <span className="text-[10px] font-semibold text-[#6B7280] mr-1">
                {axis}
              </span>
              <input
                type="number"
                step={step}
                value={Number(value[idx].toFixed(2))}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  if (!Number.isFinite(num)) return;
                  const copy: Vec3 = [...value] as Vec3;
                  copy[idx] = num;
                  onChange(copy);
                }}
                className="w-full bg-transparent text-xs font-[var(--font-mono)] tabular-nums text-[#E6E8EC] focus:outline-none"
              />
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}

export function RightInspectorPanel({ className = '' }: { className?: string }) {
  const [ttsGenerating, setTtsGenerating] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);

  const project = useStudioStore((s) => s.project);
  const selection = useStudioStore((s) => s.selection);
  const activeSceneId = useStudioStore((s) => s.activeSceneId);

  const updateScene = useStudioStore((s) => s.updateScene);
  const updateCharacterInstanceTransform = useStudioStore(
    (s) => s.updateCharacterInstanceTransform,
  );
  const updateCharacterInstanceMeta = useStudioStore(
    (s) => s.updateCharacterInstanceMeta,
  );
  const updateCharacterAppearance = useStudioStore((s) => s.updateCharacterAppearance);
  const removeCharacterFromScene = useStudioStore((s) => s.removeCharacterFromScene);
  const updatePropInstance = useStudioStore((s) => s.updatePropInstance);
  const removePropFromScene = useStudioStore((s) => s.removePropFromScene);
  const addAnimationEvent = useStudioStore((s) => s.addAnimationEvent);
  const updateAnimationEvent = useStudioStore((s) => s.updateAnimationEvent);
  const deleteAnimationEvent = useStudioStore((s) => s.deleteAnimationEvent);
  const addCameraEvent = useStudioStore((s) => s.addCameraEvent);
  const updateCameraEvent = useStudioStore((s) => s.updateCameraEvent);
  const deleteCameraEvent = useStudioStore((s) => s.deleteCameraEvent);
  const addAudioEvent = useStudioStore((s) => s.addAudioEvent);
  const updateAudioEvent = useStudioStore((s) => s.updateAudioEvent);
  const deleteAudioEvent = useStudioStore((s) => s.deleteAudioEvent);

  const targetScene =
    project.scenes.find((s) =>
      selection && 'sceneId' in selection
        ? s.id === selection.sceneId
        : selection?.kind === 'scene'
          ? s.id === selection.id
          : s.id === activeSceneId,
    ) ?? project.scenes[0];

  if (!targetScene) {
    return (
      <aside
        className={`w-full lg:w-76 shrink-0 bg-[#181A1E] border-t lg:border-t-0 lg:border-l border-[#262A32] p-4 text-xs text-[#9CA3AF] ${className}`}
      >
        No active scene selected.
      </aside>
    );
  }

  // Resolve selected entity
  const selectedChar =
    selection?.kind === 'character'
      ? targetScene.characters.find((c) => c.id === selection.id)
      : undefined;
  const selectedCharDef = selectedChar
    ? project.characterLibrary.find((d) => d.id === selectedChar.characterId)
    : undefined;
  const selectedProp =
    selection?.kind === 'prop'
      ? targetScene.props.find((p) => p.id === selection.id)
      : undefined;
  const selectedAnim =
    selection?.kind === 'animation_event'
      ? targetScene.animationEvents.find((a) => a.id === selection.id)
      : undefined;
  const selectedCam =
    selection?.kind === 'camera_event'
      ? targetScene.cameraEvents.find((c) => c.id === selection.id)
      : undefined;
  const selectedAudio =
    selection?.kind === 'audio_event'
      ? targetScene.audioEvents.find((a) => a.id === selection.id)
      : undefined;

  return (
    <aside
      className={`w-full lg:w-76 h-full shrink-0 bg-[#181A1E] border-t lg:border-t-0 lg:border-l border-[#262A32] flex-col min-h-0 select-none ${className || 'flex'}`}
    >
      <div className="px-3.5 py-2.5 border-b border-[#262A32] bg-[#14161A] shrink-0">
        <div className="text-xs font-semibold text-[#F3F4F6]">
          {selectedChar
            ? `Character · ${selectedChar.name}`
            : selectedProp
              ? `Prop · ${selectedProp.name}`
              : selectedAnim
                ? 'Animation Action'
                : selectedCam
                  ? 'Camera Shot'
                  : selectedAudio
                    ? 'Audio / Dialogue Cue'
                    : `Scene · ${targetScene.title}`}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* CHARACTER INSPECTOR */}
        {selectedChar && selectedCharDef && (
          <>
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Character Name
                </label>
                <input
                  type="text"
                  value={selectedChar.name}
                  onChange={(e) =>
                    updateCharacterInstanceMeta(targetScene.id, selectedChar.id, {
                      name: e.target.value,
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC] focus:outline-none focus:border-[#3B82F6]"
                />
              </div>

              <NumberTupleInput
                label="Position (X / Y / Z)"
                value={selectedChar.transform.position}
                onChange={(pos) =>
                  updateCharacterInstanceTransform(targetScene.id, selectedChar.id, {
                    ...selectedChar.transform,
                    position: pos,
                  })
                }
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                    Facing Yaw (deg)
                  </label>
                  <input
                    type="number"
                    step={5}
                    value={Math.round((selectedChar.transform.rotation[1] * 180) / Math.PI)}
                    onChange={(e) => {
                      const deg = Number(e.target.value);
                      if (!Number.isFinite(deg)) return;
                      updateCharacterInstanceTransform(targetScene.id, selectedChar.id, {
                        ...selectedChar.transform,
                        rotation: [
                          selectedChar.transform.rotation[0],
                          (deg * Math.PI) / 180,
                          selectedChar.transform.rotation[2],
                        ],
                      });
                    }}
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs font-[var(--font-mono)] tabular-nums text-[#E6E8EC]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                    Uniform Scale
                  </label>
                  <input
                    type="number"
                    step={0.05}
                    min={0.4}
                    max={2.5}
                    value={Number(selectedChar.transform.scale[0].toFixed(2))}
                    onChange={(e) => {
                      const s = Math.max(0.4, Math.min(2.5, Number(e.target.value) || 1));
                      updateCharacterInstanceTransform(targetScene.id, selectedChar.id, {
                        ...selectedChar.transform,
                        scale: [s, s, s],
                      });
                    }}
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs font-[var(--font-mono)] tabular-nums text-[#E6E8EC]"
                  />
                </div>
              </div>
            </div>

            {/* Character Creator Styling */}
            <div className="pt-3 border-t border-[#262A32] space-y-2.5">
              <div className="text-xs font-semibold text-[#D1D5DB]">
                Appearance & Materials
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {(
                  [
                    { key: 'skinColor', label: 'Skin' },
                    { key: 'shirtColor', label: 'Shirt' },
                    { key: 'pantsColor', label: 'Pants' },
                    { key: 'hairColor', label: 'Hair' },
                    { key: 'shoeColor', label: 'Shoes' },
                  ] as const
                ).map((item) => (
                  <label key={item.key} className="block text-center">
                    <span className="block text-[10px] text-[#9CA3AF] mb-1">
                      {item.label}
                    </span>
                    <input
                      type="color"
                      value={selectedCharDef.appearance[item.key]}
                      onChange={(e) =>
                        updateCharacterAppearance(selectedCharDef.id, {
                          [item.key]: e.target.value,
                        })
                      }
                      className="w-full h-7 rounded bg-[#111214] border border-[#2D313A] cursor-pointer p-0.5"
                    />
                  </label>
                ))}
                <label className="block text-center">
                  <span className="block text-[10px] text-[#9CA3AF] mb-1">Trim</span>
                  <input
                    type="color"
                    value={selectedCharDef.appearance.accentColor ?? '#f59e0b'}
                    onChange={(e) =>
                      updateCharacterAppearance(selectedCharDef.id, {
                        accentColor: e.target.value,
                      })
                    }
                    className="w-full h-7 rounded bg-[#111214] border border-[#2D313A] cursor-pointer p-0.5"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                    Hair Style
                  </label>
                  <select
                    value={selectedCharDef.appearance.hairStyle}
                    onChange={(e) =>
                      updateCharacterAppearance(selectedCharDef.id, {
                        hairStyle: e.target.value as HairStyle,
                      })
                    }
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs text-[#E6E8EC]"
                  >
                    <option value="block_short">Block Short</option>
                    <option value="side_part">Side Part</option>
                    <option value="bob_cut">Bob Cut</option>
                    <option value="ponytail">High Ponytail</option>
                    <option value="cap">Studio Cap</option>
                    <option value="beanie">Knit Beanie</option>
                    <option value="spiky">Spiky</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                    Expression
                  </label>
                  <select
                    value={selectedCharDef.appearance.faceExpression}
                    onChange={(e) =>
                      updateCharacterAppearance(selectedCharDef.id, {
                        faceExpression: e.target.value as FaceExpression,
                      })
                    }
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs text-[#E6E8EC]"
                  >
                    <option value="neutral">Neutral</option>
                    <option value="happy">Happy</option>
                    <option value="excited">Excited</option>
                    <option value="determined">Determined</option>
                    <option value="surprised">Surprised</option>
                    <option value="worried">Worried</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                    Accessory
                  </label>
                  <select
                    value={selectedCharDef.appearance.accessory ?? 'none'}
                    onChange={(e) =>
                      updateCharacterAppearance(selectedCharDef.id, {
                        accessory: e.target.value as CharacterAccessory,
                      })
                    }
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs text-[#E6E8EC]"
                  >
                    <option value="none">None</option>
                    <option value="backpack">Courier Backpack</option>
                    <option value="glasses">Eyeglasses</option>
                    <option value="vest">Utility Vest</option>
                    <option value="apron">Cafe Apron</option>
                    <option value="scarf">Cozy Scarf</option>
                    <option value="headphones">Headphones</option>
                    <option value="satchel">Crossbody Satchel</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                    Body Build
                  </label>
                  <select
                    value={selectedCharDef.appearance.bodyBuild ?? 'standard'}
                    onChange={(e) =>
                      updateCharacterAppearance(selectedCharDef.id, {
                        bodyBuild: e.target.value as CharacterBodyBuild,
                      })
                    }
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs text-[#E6E8EC]"
                  >
                    <option value="standard">Standard</option>
                    <option value="tall">Tall</option>
                    <option value="athletic">Athletic</option>
                    <option value="compact">Compact</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Clothing Material Finish
                </label>
                <select
                  value={selectedCharDef.appearance.materialFinish}
                  onChange={(e) =>
                    updateCharacterAppearance(selectedCharDef.id, {
                      materialFinish: e.target.value as MaterialFinish,
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs text-[#E6E8EC]"
                >
                  <option value="plastic">Block Plastic (Glossy)</option>
                  <option value="fabric">Matte Fabric</option>
                  <option value="matte">Flat Matte</option>
                  <option value="metallic">Metallic Armor</option>
                </select>
              </div>
            </div>

            {/* Quick Animation Actions */}
            <div className="pt-3 border-t border-[#262A32] space-y-2">
              <div className="text-xs font-semibold text-[#D1D5DB]">
                Add Character Action
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['walk', 'run', 'talk', 'point', 'react', 'celebrate'] as const).map((action) => (
                  <button
                    key={action}
                    type="button"
                    onClick={() =>
                      addAnimationEvent(targetScene.id, {
                        targetInstanceId: selectedChar.id,
                        action,
                        startTime: 0.1,
                        duration: 2.0,
                        moveTo:
                          action === 'walk' || action === 'run'
                            ? [
                                selectedChar.transform.position[0] + 2.2,
                                selectedChar.transform.position[1],
                                selectedChar.transform.position[2],
                              ]
                            : undefined,
                        speed: action === 'run' ? 2.8 : 1.9,
                        label: `${selectedChar.name} ${action}`,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs bg-[#22262E] hover:bg-[#2C313B] border border-[#323640] text-[#E6E8EC] rounded cursor-pointer capitalize"
                  >
                    <Plus className="w-3 h-3" />
                    {action}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => removeCharacterFromScene(targetScene.id, selectedChar.id)}
                className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs text-red-300 bg-red-950/40 hover:bg-red-950/70 border border-red-900/60 rounded cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove Character from Scene
              </button>
            </div>
          </>
        )}

        {/* PROP INSPECTOR */}
        {selectedProp && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Prop Name
              </label>
              <input
                type="text"
                value={selectedProp.name}
                onChange={(e) =>
                  updatePropInstance(targetScene.id, selectedProp.id, {
                    name: e.target.value,
                  })
                }
                className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Primary Color
              </label>
              <input
                type="color"
                value={selectedProp.color}
                onChange={(e) =>
                  updatePropInstance(targetScene.id, selectedProp.id, {
                    color: e.target.value,
                  })
                }
                className="w-full h-8 rounded bg-[#111214] border border-[#2D313A] p-0.5 cursor-pointer"
              />
            </div>

            <NumberTupleInput
              label="Position (X / Y / Z)"
              value={selectedProp.transform.position}
              onChange={(position) =>
                updatePropInstance(targetScene.id, selectedProp.id, {
                  transform: { ...selectedProp.transform, position },
                })
              }
            />
            <NumberTupleInput
              label="Rotation (rad)"
              step={0.1}
              value={selectedProp.transform.rotation}
              onChange={(rotation) =>
                updatePropInstance(targetScene.id, selectedProp.id, {
                  transform: { ...selectedProp.transform, rotation },
                })
              }
            />
            <NumberTupleInput
              label="Scale"
              step={0.1}
              value={selectedProp.transform.scale}
              onChange={(scale) =>
                updatePropInstance(targetScene.id, selectedProp.id, {
                  transform: { ...selectedProp.transform, scale },
                })
              }
            />

            <button
              type="button"
              onClick={() => removePropFromScene(targetScene.id, selectedProp.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs text-red-300 bg-red-950/40 hover:bg-red-950/70 border border-red-900/60 rounded cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove Prop
            </button>
          </div>
        )}

        {/* ANIMATION EVENT INSPECTOR */}
        {selectedAnim && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Action Preset
              </label>
              <select
                value={selectedAnim.action}
                onChange={(e) =>
                  updateAnimationEvent(targetScene.id, selectedAnim.id, {
                    action: e.target.value as CharacterActionType,
                  })
                }
                className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1.5 text-xs text-[#E6E8EC]"
              >
                <option value="idle">Idle</option>
                <option value="walk">Walk (Move To)</option>
                <option value="run">Run (Sprint To)</option>
                <option value="talk">Talk (Gestures + Mouth)</option>
                <option value="point">Point</option>
                <option value="react">React (Surprised)</option>
                <option value="celebrate">Celebrate</option>
                <option value="inspect">Inspect Clue / Prop</option>
                <option value="wave">Wave</option>
                <option value="turn">Turn Facing</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Target Character
              </label>
              <select
                value={selectedAnim.targetInstanceId}
                onChange={(e) =>
                  updateAnimationEvent(targetScene.id, selectedAnim.id, {
                    targetInstanceId: e.target.value,
                  })
                }
                className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1.5 text-xs text-[#E6E8EC]"
              >
                {targetScene.characters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Start (s)
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={targetScene.duration}
                  value={selectedAnim.startTime}
                  onChange={(e) =>
                    updateAnimationEvent(targetScene.id, selectedAnim.id, {
                      startTime: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs font-[var(--font-mono)] tabular-nums text-[#E6E8EC]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Duration (s)
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={0.2}
                  max={30}
                  value={selectedAnim.duration}
                  onChange={(e) =>
                    updateAnimationEvent(targetScene.id, selectedAnim.id, {
                      duration: Math.max(0.2, Number(e.target.value) || 1),
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs font-[var(--font-mono)] tabular-nums text-[#E6E8EC]"
                />
              </div>
            </div>

            {(selectedAnim.action === 'walk' || selectedAnim.action === 'run') && (
              <NumberTupleInput
                label="Destination (X / Y / Z)"
                value={selectedAnim.moveTo ?? [0, 0.12, -5]}
                onChange={(moveTo) =>
                  updateAnimationEvent(targetScene.id, selectedAnim.id, { moveTo })
                }
              />
            )}

            <button
              type="button"
              onClick={() => deleteAnimationEvent(targetScene.id, selectedAnim.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs text-red-300 bg-red-950/40 hover:bg-red-950/70 border border-red-900/60 rounded cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Action
            </button>
          </div>
        )}

        {/* CAMERA EVENT INSPECTOR */}
        {selectedCam && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Camera Director Preset
              </label>
              <select
                value={selectedCam.preset}
                onChange={(e) =>
                  updateCameraEvent(targetScene.id, selectedCam.id, {
                    preset: e.target.value as CameraPresetType,
                  })
                }
                className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1.5 text-xs text-[#E6E8EC]"
              >
                {Object.entries(CAMERA_PRESET_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Target Subject
              </label>
              <select
                value={selectedCam.targetInstanceId ?? ''}
                onChange={(e) =>
                  updateCameraEvent(targetScene.id, selectedCam.id, {
                    targetInstanceId: e.target.value || undefined,
                  })
                }
                className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1.5 text-xs text-[#E6E8EC]"
              >
                <option value="">Scene Default Focus</option>
                {targetScene.characters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    Character: {ch.name}
                  </option>
                ))}
                {targetScene.props.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    Prop: {pr.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Start (s)
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  value={selectedCam.startTime}
                  onChange={(e) =>
                    updateCameraEvent(targetScene.id, selectedCam.id, {
                      startTime: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs font-[var(--font-mono)] tabular-nums text-[#E6E8EC]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Duration (s)
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={0.2}
                  value={selectedCam.duration}
                  onChange={(e) =>
                    updateCameraEvent(targetScene.id, selectedCam.id, {
                      duration: Math.max(0.2, Number(e.target.value) || 1),
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs font-[var(--font-mono)] tabular-nums text-[#E6E8EC]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Intensity ({selectedCam.intensity.toFixed(1)})
                </label>
                <input
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.1}
                  value={selectedCam.intensity}
                  onChange={(e) =>
                    updateCameraEvent(targetScene.id, selectedCam.id, {
                      intensity: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#3B82F6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Lens FOV ({selectedCam.fov}°)
                </label>
                <input
                  type="range"
                  min={22}
                  max={85}
                  step={1}
                  value={selectedCam.fov}
                  onChange={(e) =>
                    updateCameraEvent(targetScene.id, selectedCam.id, {
                      fov: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#3B82F6]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => deleteCameraEvent(targetScene.id, selectedCam.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs text-red-300 bg-red-950/40 hover:bg-red-950/70 border border-red-900/60 rounded cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Camera Shot
            </button>
          </div>
        )}

        {/* AUDIO EVENT INSPECTOR */}
        {selectedAudio && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Cue Type
              </label>
              <select
                value={selectedAudio.type}
                onChange={(e) =>
                  updateAudioEvent(targetScene.id, selectedAudio.id, {
                    type: e.target.value as AudioCueType,
                  })
                }
                className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1.5 text-xs text-[#E6E8EC]"
              >
                <option value="dialogue">Dialogue Line (Speech)</option>
                <option value="sfx_chime">SFX: Scene Chime</option>
                <option value="sfx_whoosh">SFX: Whip Whoosh</option>
                <option value="sfx_footstep">SFX: Footstep</option>
                <option value="ambience_town">Ambience Pulse</option>
              </select>
            </div>

            {selectedAudio.type === 'dialogue' && (
              <>
                <div>
                  <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                    Speaker Name
                  </label>
                  <input
                    type="text"
                    value={selectedAudio.speakerName ?? ''}
                    onChange={(e) =>
                      updateAudioEvent(targetScene.id, selectedAudio.id, {
                        speakerName: e.target.value,
                        ttsCacheKey: undefined,
                      })
                    }
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                    Dialogue Text
                  </label>
                  <textarea
                    rows={3}
                    value={selectedAudio.text ?? ''}
                    onChange={(e) =>
                      updateAudioEvent(targetScene.id, selectedAudio.id, {
                        text: e.target.value,
                        ttsCacheKey: undefined,
                      })
                    }
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                    YouTube AI Voice Preset
                  </label>
                  <select
                    value={
                      selectedAudio.voiceName ??
                      pickDefaultVoiceForSpeaker(selectedAudio.speakerName)
                    }
                    onChange={(e) =>
                      updateAudioEvent(targetScene.id, selectedAudio.id, {
                        voiceName: e.target.value,
                        ttsCacheKey: undefined,
                      })
                    }
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1.5 text-xs text-[#E6E8EC]"
                  >
                    {YOUTUBE_VOICE_PRESETS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                    Delivery Style
                  </label>
                  <select
                    value={selectedAudio.voiceStyle ?? VOICE_STYLE_PRESETS[0]}
                    onChange={(e) =>
                      updateAudioEvent(targetScene.id, selectedAudio.id, {
                        voiceStyle: e.target.value,
                        ttsCacheKey: undefined,
                      })
                    }
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1.5 text-xs text-[#E6E8EC]"
                  >
                    {VOICE_STYLE_PRESETS.map((style) => (
                      <option key={style} value={style}>
                        {style}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-2 rounded bg-[#14161A] border border-[#262A32] space-y-2">
                  <div className="text-[11px] text-[#9CA3AF]">
                    {selectedAudio.ttsCacheKey ? (
                      <span className="text-emerald-400">
                        Neural AI voice cached offline (
                        {(selectedAudio.ttsDuration ?? selectedAudio.duration).toFixed(1)}s)
                      </span>
                    ) : (
                      <span>Not synthesized yet (click below for natural voice)</span>
                    )}
                  </div>
                  {ttsError && (
                    <div className="text-[11px] text-red-300">{ttsError}</div>
                  )}
                  <button
                    type="button"
                    disabled={ttsGenerating || !(selectedAudio.text ?? '').trim()}
                    onClick={async () => {
                      setTtsGenerating(true);
                      setTtsError(null);
                      try {
                        const res = await generateAndCacheTtsForCue(selectedAudio);
                        const fittedDur = Number((res.durationSeconds + 0.04).toFixed(2));
                        updateAudioEvent(targetScene.id, selectedAudio.id, {
                          voiceName: res.voiceName,
                          voiceStyle: res.voiceStyle,
                          ttsCacheKey: res.cacheKey,
                          ttsDuration: res.durationSeconds,
                          duration: fittedDur,
                        });
                        previewAudioEngine.previewCue({
                          ...selectedAudio,
                          voiceName: res.voiceName,
                          voiceStyle: res.voiceStyle,
                          ttsCacheKey: res.cacheKey,
                          ttsDuration: res.durationSeconds,
                          duration: fittedDur,
                        });
                      } catch (err: unknown) {
                        setTtsError(
                          err instanceof Error ? err.message : 'Failed to generate AI voice.',
                        );
                      } finally {
                        setTtsGenerating(false);
                      }
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#065F46] hover:bg-[#047857] disabled:opacity-50 text-white rounded cursor-pointer"
                  >
                    {ttsGenerating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                    {ttsGenerating
                      ? 'Synthesizing Voice…'
                      : selectedAudio.ttsCacheKey
                        ? 'Regenerate & Hear Voice'
                        : 'Generate Natural AI Voice'}
                  </button>
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Start (s)
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  value={selectedAudio.startTime}
                  onChange={(e) =>
                    updateAudioEvent(targetScene.id, selectedAudio.id, {
                      startTime: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs font-[var(--font-mono)] tabular-nums text-[#E6E8EC]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Duration (s)
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={0.3}
                  value={selectedAudio.duration}
                  onChange={(e) =>
                    updateAudioEvent(targetScene.id, selectedAudio.id, {
                      duration: Math.max(0.3, Number(e.target.value) || 1),
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-xs font-[var(--font-mono)] tabular-nums text-[#E6E8EC]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                Volume ({Math.round(selectedAudio.volume * 100)}%)
              </label>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={selectedAudio.volume}
                onChange={(e) =>
                  updateAudioEvent(targetScene.id, selectedAudio.id, {
                    volume: Number(e.target.value),
                  })
                }
                className="w-full accent-[#3B82F6]"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => previewAudioEngine.previewCue(selectedAudio)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs bg-[#22262E] hover:bg-[#2C313B] border border-[#323640] text-[#E6E8EC] rounded cursor-pointer"
              >
                <Play className="w-3 h-3" />
                Audition
              </button>
              <button
                type="button"
                onClick={() => deleteAudioEvent(targetScene.id, selectedAudio.id)}
                className="px-2.5 py-1.5 text-xs text-red-300 bg-red-950/40 hover:bg-red-950/70 border border-red-900/60 rounded cursor-pointer"
                title="Delete audio cue"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* SCENE ENVIRONMENT INSPECTOR (default when scene selected) */}
        {!selectedChar &&
          !selectedProp &&
          !selectedAnim &&
          !selectedCam &&
          !selectedAudio && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Scene Title
                </label>
                <input
                  type="text"
                  value={targetScene.title}
                  onChange={(e) =>
                    updateScene(targetScene.id, { title: e.target.value })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Scene Duration (seconds)
                </label>
                <input
                  type="number"
                  step={0.5}
                  min={2}
                  max={60}
                  value={targetScene.duration}
                  onChange={(e) =>
                    updateScene(targetScene.id, {
                      duration: Math.max(2, Math.min(60, Number(e.target.value) || 5)),
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs font-[var(--font-mono)] tabular-nums text-[#E6E8EC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Environment Preset
                </label>
                <select
                  value={targetScene.environmentPreset}
                  onChange={(e) =>
                    updateScene(targetScene.id, {
                      environmentPreset: e.target.value as EnvironmentPresetId,
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC]"
                >
                  {Object.values(ENVIRONMENT_PRESETS).map((env) => (
                    <option key={env.id} value={env.id}>
                      {env.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#8E95A2] mt-1">
                  {ENVIRONMENT_PRESETS[targetScene.environmentPreset]?.description}
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                  Lighting & Atmosphere
                </label>
                <select
                  value={targetScene.lightingMood}
                  onChange={(e) =>
                    updateScene(targetScene.id, {
                      lightingMood: e.target.value as LightingMoodId,
                    })
                  }
                  className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC]"
                >
                  {Object.values(LIGHTING_MOODS).map((mood) => (
                    <option key={mood.id} value={mood.id}>
                      {mood.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 border-t border-[#262A32] space-y-2">
                <div className="text-xs font-semibold text-[#D1D5DB]">
                  Quick Timeline Inserts
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      addCameraEvent(targetScene.id, {
                        preset: 'dolly_in',
                        startTime: 0,
                        duration: Math.min(3, targetScene.duration),
                        targetInstanceId: targetScene.characters[0]?.id,
                        intensity: 1,
                        fov: 45,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs bg-[#22262E] hover:bg-[#2C313B] border border-[#323640] text-[#E6E8EC] rounded cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Camera Shot
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const speaker = targetScene.characters[0]?.name ?? 'Narrator';
                      addAudioEvent(targetScene.id, {
                        type: 'dialogue',
                        startTime: 0.5,
                        duration: 3.0,
                        speakerName: speaker,
                        text: 'New dialogue cue in the town.',
                        voiceName: pickDefaultVoiceForSpeaker(speaker),
                        voiceStyle: VOICE_STYLE_PRESETS[0],
                        volume: 0.9,
                      });
                    }}
                    className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs bg-[#22262E] hover:bg-[#2C313B] border border-[#323640] text-[#E6E8EC] rounded cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Dialogue Cue
                  </button>
                </div>
              </div>
            </div>
          )}
      </div>
    </aside>
  );
}
