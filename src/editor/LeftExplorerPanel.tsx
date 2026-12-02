import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Copy,
  Eye,
  EyeOff,
  Film,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { PROP_CATALOG } from '@/src/assets/props/PropBuilder';
import { ENVIRONMENT_PRESETS } from '@/src/assets/environments/environmentPresets';
import { computeSceneSpans } from '@/src/engines/timeline/TimelineEngine';
import { useStudioStore } from '@/src/state/useStudioStore';
import { buildScenesFromLocalBeats } from '@/src/story/orchestrator/sceneOrchestrator';
import { parseStoryLocally } from '@/src/story/parser/storyParser';
import { createId } from '@/src/utils/id';

type LeftTab = 'scenes' | 'assets' | 'story';

interface LeftExplorerPanelProps {
  onOpenAiDirector: () => void;
  className?: string;
}

export function LeftExplorerPanel({
  onOpenAiDirector,
  className = '',
}: LeftExplorerPanelProps) {
  const [tab, setTab] = useState<LeftTab>('scenes');

  const project = useStudioStore((s) => s.project);
  const activeSceneId = useStudioStore((s) => s.activeSceneId);
  const selection = useStudioStore((s) => s.selection);

  const setActiveSceneId = useStudioStore((s) => s.setActiveSceneId);
  const setCurrentTime = useStudioStore((s) => s.setCurrentTime);
  const setSelection = useStudioStore((s) => s.setSelection);
  const addScene = useStudioStore((s) => s.addScene);
  const duplicateScene = useStudioStore((s) => s.duplicateScene);
  const deleteScene = useStudioStore((s) => s.deleteScene);
  const moveSceneOrder = useStudioStore((s) => s.moveSceneOrder);
  const addCharacterToScene = useStudioStore((s) => s.addCharacterToScene);
  const removeCharacterFromScene = useStudioStore((s) => s.removeCharacterFromScene);
  const updateCharacterInstanceMeta = useStudioStore((s) => s.updateCharacterInstanceMeta);
  const addCharacterDefinition = useStudioStore((s) => s.addCharacterDefinition);
  const addPropToScene = useStudioStore((s) => s.addPropToScene);
  const removePropFromScene = useStudioStore((s) => s.removePropFromScene);
  const updateProjectMeta = useStudioStore((s) => s.updateProjectMeta);
  const replaceAllScenes = useStudioStore((s) => s.replaceAllScenes);

  const spans = computeSceneSpans(project.scenes);
  const activeScene =
    project.scenes.find((s) => s.id === activeSceneId) ?? project.scenes[0];

  const handleSelectScene = (sceneId: string, startTime: number) => {
    setActiveSceneId(sceneId);
    setCurrentTime(startTime + 0.01);
    setSelection({ kind: 'scene', id: sceneId });
  };

  const handleCreateCustomCharacter = () => {
    const idx = project.characterLibrary.length + 1;
    const colors = ['#16a34a', '#9333ea', '#0284c7', '#e11d48'];
    const id = createId('char');
    addCharacterDefinition({
      id,
      name: `Actor ${idx}`,
      role: 'Supporting',
      appearance: {
        skinColor: '#eab88f',
        shirtColor: colors[idx % colors.length],
        pantsColor: '#1e293b',
        hairColor: '#27272a',
        shoeColor: '#111827',
        materialFinish: 'plastic',
        hairStyle: 'side_part',
        faceExpression: 'neutral',
      },
    });
    if (activeScene) {
      addCharacterToScene(activeScene.id, id);
    }
  };

  const handleLocalBreakdown = () => {
    const beats = parseStoryLocally(project.storyText);
    const nextScenes = buildScenesFromLocalBeats(beats, project.characterLibrary);
    replaceAllScenes(nextScenes);
    setTab('scenes');
  };

  return (
    <aside
      className={`w-full lg:w-72 h-full shrink-0 bg-[#181A1E] border-b lg:border-b-0 lg:border-r border-[#262A32] flex-col min-h-0 select-none ${className || 'flex'}`}
    >
      {/* Tab Bar */}
      <div className="grid grid-cols-3 border-b border-[#262A32] bg-[#14161A] p-1 gap-1 shrink-0">
        {(
          [
            { id: 'scenes', label: 'Scenes' },
            { id: 'assets', label: 'Assets' },
            { id: 'story', label: 'Story' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              tab === t.id
                ? 'bg-[#252932] text-[#F3F4F6]'
                : 'text-[#9CA3AF] hover:text-[#E6E8EC]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {tab === 'scenes' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#D1D5DB]">
                Storyboard Sequence
              </span>
              <button
                type="button"
                onClick={addScene}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Scene
              </button>
            </div>

            <div className="space-y-1.5">
              {spans.map((span, idx) => {
                const sc = span.scene;
                const isActive = sc.id === activeScene?.id;
                const envLabel = ENVIRONMENT_PRESETS[sc.environmentPreset]?.label ?? sc.environmentPreset;
                return (
                  <div
                    key={sc.id}
                    onClick={() => handleSelectScene(sc.id, span.startTime)}
                    className={`p-2.5 rounded border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#202530] border-[#3B82F6]'
                        : 'bg-[#14161A] border-[#262A32] hover:border-[#363B46]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F3F4F6] truncate">
                        {sc.title}
                      </span>
                      <span className="text-[11px] font-[var(--font-mono)] text-[#9CA3AF] tabular-nums shrink-0">
                        {sc.duration.toFixed(1)}s
                      </span>
                    </div>

                    <div className="text-[11px] text-[#8E95A2] mt-1 truncate">
                      {envLabel} · {sc.characters.length} chars · {sc.cameraEvents.length} cams
                    </div>

                    <div
                      className="flex items-center justify-end gap-1 mt-2 pt-1.5 border-t border-[#252830]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSceneOrder(sc.id, -1)}
                        className="p-1 rounded text-[#9CA3AF] hover:text-white hover:bg-[#2A2F3A] disabled:opacity-30 cursor-pointer"
                        title="Move scene earlier"
                        aria-label="Move scene earlier"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === spans.length - 1}
                        onClick={() => moveSceneOrder(sc.id, 1)}
                        className="p-1 rounded text-[#9CA3AF] hover:text-white hover:bg-[#2A2F3A] disabled:opacity-30 cursor-pointer"
                        title="Move scene later"
                        aria-label="Move scene later"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateScene(sc.id)}
                        className="p-1 rounded text-[#9CA3AF] hover:text-white hover:bg-[#2A2F3A] cursor-pointer"
                        title="Duplicate scene"
                        aria-label="Duplicate scene"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={spans.length <= 1}
                        onClick={() => deleteScene(sc.id)}
                        className="p-1 rounded text-[#9CA3AF] hover:text-red-400 hover:bg-[#2A2F3A] disabled:opacity-30 cursor-pointer"
                        title="Delete scene"
                        aria-label="Delete scene"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'assets' && activeScene && (
          <div className="space-y-4">
            {/* Active Scene Hierarchy */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#D1D5DB] truncate">
                  Hierarchy: {activeScene.title}
                </span>
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelection({ kind: 'scene', id: activeScene.id })}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-left border cursor-pointer ${
                    selection?.kind === 'scene' && selection.id === activeScene.id
                      ? 'bg-[#202530] border-[#3B82F6] text-white'
                      : 'bg-[#14161A] border-[#262A32] text-[#D1D5DB] hover:border-[#363B46]'
                  }`}
                >
                  <Film className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                  <span className="truncate">Environment & Lighting</span>
                </button>

                {activeScene.characters.map((ch) => {
                  const isSelected =
                    selection?.kind === 'character' && selection.id === ch.id;
                  return (
                    <div
                      key={ch.id}
                      onClick={() =>
                        setSelection({
                          kind: 'character',
                          sceneId: activeScene.id,
                          id: ch.id,
                        })
                      }
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs border cursor-pointer ${
                        isSelected
                          ? 'bg-[#202530] border-[#3B82F6] text-white'
                          : 'bg-[#14161A] border-[#262A32] text-[#D1D5DB] hover:border-[#363B46]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Users className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                        <span className="truncate">{ch.name}</span>
                      </div>
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateCharacterInstanceMeta(activeScene.id, ch.id, {
                              visible: !ch.visible,
                            })
                          }
                          className="p-1 text-[#9CA3AF] hover:text-white rounded cursor-pointer"
                          title={ch.visible ? 'Hide character' : 'Show character'}
                        >
                          {ch.visible ? (
                            <Eye className="w-3 h-3" />
                          ) : (
                            <EyeOff className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeCharacterFromScene(activeScene.id, ch.id)}
                          className="p-1 text-[#9CA3AF] hover:text-red-400 rounded cursor-pointer"
                          title="Remove from scene"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {activeScene.props.map((pr) => {
                  const isSelected = selection?.kind === 'prop' && selection.id === pr.id;
                  return (
                    <div
                      key={pr.id}
                      onClick={() =>
                        setSelection({
                          kind: 'prop',
                          sceneId: activeScene.id,
                          id: pr.id,
                        })
                      }
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs border cursor-pointer ${
                        isSelected
                          ? 'bg-[#202530] border-[#3B82F6] text-white'
                          : 'bg-[#14161A] border-[#262A32] text-[#D1D5DB] hover:border-[#363B46]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Box className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">{pr.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removePropFromScene(activeScene.id, pr.id);
                        }}
                        className="p-1 text-[#9CA3AF] hover:text-red-400 rounded cursor-pointer"
                        title="Remove prop"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Reusable Character Library */}
            <div className="pt-3 border-t border-[#262A32]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#D1D5DB]">
                  Character Library
                </span>
                <button
                  type="button"
                  onClick={handleCreateCustomCharacter}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#22262E] hover:bg-[#2C313B] text-[#E6E8EC] border border-[#323640] rounded cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" />
                  New Preset
                </button>
              </div>
              <div className="space-y-1.5">
                {project.characterLibrary.map((def) => (
                  <div
                    key={def.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-[#14161A] border border-[#262A32]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-white/15"
                        style={{ backgroundColor: def.appearance.shirtColor }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F3F4F6] truncate">
                          {def.name}
                        </div>
                        <div className="text-[11px] text-[#8E95A2] truncate">
                          {def.role}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addCharacterToScene(activeScene.id, def.id)}
                      className="px-2 py-1 text-[11px] font-medium bg-[#22262E] hover:bg-[#2563EB] text-[#E6E8EC] hover:text-white border border-[#323640] rounded transition-colors cursor-pointer shrink-0"
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Reusable Town Props */}
            <div className="pt-3 border-t border-[#262A32]">
              <div className="text-xs font-semibold text-[#D1D5DB] mb-2">
                Town Props
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PROP_CATALOG.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() =>
                      addPropToScene(
                        activeScene.id,
                        item.kind,
                        item.label,
                        item.defaultColor,
                      )
                    }
                    className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-[#14161A] hover:bg-[#20242D] border border-[#262A32] hover:border-[#3B82F6]/60 text-xs text-[#D1D5DB] text-left transition-colors cursor-pointer truncate"
                  >
                    <Plus className="w-3 h-3 text-[#9CA3AF] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'story' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#9CA3AF] mb-1">
                Logline
              </label>
              <input
                type="text"
                value={project.logline}
                onChange={(e) => updateProjectMeta({ logline: e.target.value })}
                className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC] focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#9CA3AF] mb-1">
                Story Script
              </label>
              <textarea
                value={project.storyText}
                onChange={(e) => updateProjectMeta({ storyText: e.target.value })}
                rows={11}
                className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-2 text-xs text-[#E6E8EC] focus:outline-none focus:border-[#3B82F6] leading-relaxed"
              />
            </div>

            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={onOpenAiDirector}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Write / Direct Story with AI
              </button>
              <button
                type="button"
                onClick={handleLocalBreakdown}
                className="w-full px-3 py-1.5 text-xs font-medium bg-[#22262E] hover:bg-[#2C313B] text-[#E6E8EC] border border-[#323640] rounded cursor-pointer"
              >
                Build Scenes from Script (Local)
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
