import { useEffect, useState } from 'react';
import { Clapperboard, Cpu, FileText, Loader2, Mic, Sparkles } from 'lucide-react';
import { Modal } from '@/src/components/ui/Modal';
import { generateMissingProjectVoices } from '@/src/engines/audio/ttsService';
import type { AiScriptMode, AiStoryBreakdown } from '@/src/services/apiClient';
import { generateAiDirectorProposal } from '@/src/story/director/aiDirectorClient';
import { parseStoryLocally } from '@/src/story/parser/storyParser';
import {
  buildProjectFromAiBreakdown,
  buildScenesFromLocalBeats,
} from '@/src/story/orchestrator/sceneOrchestrator';
import { useStudioStore } from '@/src/state/useStudioStore';
import {
  AI_PROVIDER_PRESETS,
  type AiProviderKind,
} from '@/src/types/ai';
import type { LightingMoodId } from '@/src/types/studio';

interface AiDirectorModalProps {
  open: boolean;
  onClose: () => void;
}

export function AiDirectorModal({ open, onClose }: AiDirectorModalProps) {
  const project = useStudioStore((s) => s.project);
  const aiProviderConfig = useStudioStore((s) => s.aiProviderConfig);
  const setAiProviderConfig = useStudioStore((s) => s.setAiProviderConfig);
  const loadProjectIntoStore = useStudioStore((s) => s.loadProjectIntoStore);
  const replaceAllScenes = useStudioStore((s) => s.replaceAllScenes);
  const updateProjectMeta = useStudioStore((s) => s.updateProjectMeta);

  const [storyText, setStoryText] = useState(project.storyText);
  const [scriptMode, setScriptMode] = useState<AiScriptMode>('auto');
  const [sceneCount, setSceneCount] = useState(0); // 0 = AI decides dynamically
  const [targetDurationSeconds, setTargetDurationSeconds] = useState(45);
  const [aspectRatio, setAspectRatio] = useState<'9:16' | '16:9'>(
    project.resolution === '1080x1920' || project.resolution === '720x1280'
      ? '9:16'
      : '16:9',
  );
  const [visualMood, setVisualMood] = useState<LightingMoodId>('daylight');
  const [loading, setLoading] = useState(false);
  const [applyingVoices, setApplyingVoices] = useState(false);
  const [voiceProgressText, setVoiceProgressText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [proposal, setProposal] = useState<AiStoryBreakdown | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      if (!proposal) {
        setStoryText(project.storyText);
      }
    }
  }, [open, project.storyText, proposal]);

  const activePreset = AI_PROVIDER_PRESETS[aiProviderConfig.provider];

  const handleProviderChange = (nextProvider: AiProviderKind) => {
    const preset = AI_PROVIDER_PRESETS[nextProvider];
    setAiProviderConfig({
      provider: nextProvider,
      baseUrl: preset.defaultBaseUrl,
      model: preset.defaultModel,
    });
    setErrorMsg(null);
  };

  const handleRunAiDirector = async () => {
    setLoading(true);
    setErrorMsg(null);
    setProposal(null);
    try {
      const breakdown = await generateAiDirectorProposal({
        storyText,
        targetSceneCount: sceneCount,
        targetDurationSeconds,
        aspectRatio,
        visualMood,
        scriptMode,
        providerConfig: aiProviderConfig,
      });
      setProposal(breakdown);
      if (breakdown.fullScript?.trim()) {
        setStoryText(breakdown.fullScript.trim());
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'AI Story Director request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyProposal = async (withNeuralVoices: boolean) => {
    if (!proposal) return;
    const targetRes = aspectRatio === '9:16' ? '1080x1920' : '1280x720';
    const generatedProject = buildProjectFromAiBreakdown(proposal, storyText, targetRes);
    generatedProject.id = project.id;

    if (!withNeuralVoices) {
      loadProjectIntoStore(generatedProject);
      onClose();
      return;
    }

    setApplyingVoices(true);
    setErrorMsg(null);
    try {
      const voiced = await generateMissingProjectVoices(
        generatedProject,
        (done, total, label) => {
          setVoiceProgressText(`Synthesizing Neural Voice ${done + 1}/${total}: ${label}`);
        },
      );
      loadProjectIntoStore(voiced.updatedProject);
      onClose();
    } catch (err: unknown) {
      loadProjectIntoStore(generatedProject);
      setErrorMsg(
        err instanceof Error
          ? `Scenes applied, but Neural AI voice generation failed: ${err.message}`
          : 'Scenes applied without Neural AI voices.',
      );
    } finally {
      setApplyingVoices(false);
      setVoiceProgressText(null);
    }
  };

  const handleApplyLocalParser = () => {
    const beats = parseStoryLocally(storyText, targetDurationSeconds);
    const scenes = buildScenesFromLocalBeats(beats, project.characterLibrary);
    updateProjectMeta({
      storyText,
      resolution: aspectRatio === '9:16' ? '1080x1920' : '1280x720',
    });
    replaceAllScenes(scenes);
    onClose();
  };

  const proposedTotalDuration =
    proposal?.scenes.reduce((acc, s) => acc + (Number(s.duration) || 0), 0) ?? 0;

  return (
    <Modal
      open={open}
      onClose={applyingVoices ? () => {} : onClose}
      title="AI Story Director (Script Writer & 3D Blocking)"
      subtitle="Write scripts from ideas, design cast appearances, and synchronize Neural AI voices"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        {/* AI Provider Configuration */}
        <div className="p-3 rounded bg-[#14161A] border border-[#2A2D34] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E6E8EC]">
              <Cpu className="w-3.5 h-3.5 text-[#60A5FA]" />
              AI Provider Engine
            </div>
            <span className="text-[11px] text-[#8E95A2]">{activePreset.description}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Provider</label>
              <select
                value={aiProviderConfig.provider}
                onChange={(e) => handleProviderChange(e.target.value as AiProviderKind)}
                className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1.5 text-xs text-[#E6E8EC]"
              >
                {Object.values(AI_PROVIDER_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {aiProviderConfig.provider !== 'gemini' && (
              <>
                <div>
                  <label className="block text-[11px] text-[#9CA3AF] mb-1">Model Name</label>
                  <input
                    type="text"
                    value={aiProviderConfig.model}
                    onChange={(e) => setAiProviderConfig({ model: e.target.value })}
                    list="ai-model-suggestions"
                    placeholder={activePreset.defaultModel}
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1.5 text-xs font-[var(--font-mono)] text-[#E6E8EC]"
                  />
                  <datalist id="ai-model-suggestions">
                    {activePreset.suggestedModels.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] text-[#9CA3AF] mb-1">
                    {activePreset.isLocalOffline ? 'Local Endpoint URL' : 'API Endpoint URL'}
                  </label>
                  <input
                    type="url"
                    value={aiProviderConfig.baseUrl}
                    onChange={(e) => setAiProviderConfig({ baseUrl: e.target.value })}
                    placeholder={activePreset.defaultBaseUrl}
                    className="w-full bg-[#111214] border border-[#2D313A] rounded px-2 py-1.5 text-xs font-[var(--font-mono)] text-[#E6E8EC]"
                  />
                </div>
              </>
            )}
          </div>

          {activePreset.requiresApiKey && (
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">
                {activePreset.label} Key (session memory only)
              </label>
              <input
                type="password"
                autoComplete="off"
                value={aiProviderConfig.apiKey}
                onChange={(e) => setAiProviderConfig({ apiKey: e.target.value })}
                placeholder={`Paste ${aiProviderConfig.provider.toUpperCase()} API key (or leave blank if configured on server)`}
                className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs font-[var(--font-mono)] text-[#E6E8EC]"
              />
            </div>
          )}
        </div>

        {/* Script Mode & Story Idea / Script Input */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-medium text-[#D1D5DB]">
              Story Idea or Script Input
            </label>
            <select
              value={scriptMode}
              onChange={(e) => setScriptMode(e.target.value as AiScriptMode)}
              className="bg-[#111214] border border-[#2D313A] rounded px-2 py-1 text-[11px] text-[#E6E8EC]"
            >
              <option value="auto">Auto (Expand Idea or Direct Script)</option>
              <option value="idea_to_script">AI Writes Full Script From My Idea</option>
              <option value="strict_script">Direct My Exact Script</option>
            </select>
          </div>
          <textarea
            value={storyText}
            onChange={(e) => setStoryText(e.target.value)}
            rows={5}
            placeholder="Write a 1-sentence Shorts idea (e.g. A courier finds a glowing parcel outside the bakery that rewinds Brickwood Town by 60 seconds) OR paste your full dialogue script."
            className="w-full bg-[#111214] border border-[#2D313A] rounded px-3 py-2 text-xs text-[#E6E8EC] focus:outline-none focus:border-[#3B82F6] leading-relaxed"
          />
        </div>

        {/* Shorts Duration, Aspect, Scene Count (Auto default), Mood */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-[#9CA3AF] mb-1">
              Target Format
            </label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as '9:16' | '16:9')}
              className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC]"
            >
              <option value="9:16">9:16 YouTube Shorts</option>
              <option value="16:9">16:9 Widescreen</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9CA3AF] mb-1">
              Video Length
            </label>
            <select
              value={targetDurationSeconds}
              onChange={(e) => setTargetDurationSeconds(Number(e.target.value))}
              className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC]"
            >
              <option value={30}>30s (Fast Short)</option>
              <option value={45}>45s (Shorts Ideal)</option>
              <option value={50}>50s (Shorts Standard)</option>
              <option value={60}>60s (Max Short)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9CA3AF] mb-1">
              Scene Count
            </label>
            <select
              value={sceneCount}
              onChange={(e) => setSceneCount(Number(e.target.value))}
              className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC]"
            >
              <option value={0}>Auto (AI Decides)</option>
              {[4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  {n} Scenes
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9CA3AF] mb-1">
              Lighting Mood
            </label>
            <select
              value={visualMood}
              onChange={(e) => setVisualMood(e.target.value as LightingMoodId)}
              className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-1.5 text-xs text-[#E6E8EC]"
            >
              <option value="daylight">Crisp Daylight</option>
              <option value="golden_hour">Golden Hour</option>
              <option value="night_plaza">Night Plaza</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loading || applyingVoices || storyText.trim().length < 2}
            onClick={handleRunAiDirector}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white rounded transition-colors cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {loading
              ? 'Writing Script & Directing…'
              : `Direct with ${activePreset.label.split(' ')[0]}`}
          </button>

          <button
            type="button"
            disabled={applyingVoices || storyText.trim().length < 4}
            onClick={handleApplyLocalParser}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#22262E] hover:bg-[#2C313B] disabled:opacity-50 text-[#E6E8EC] border border-[#323640] rounded transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            Quick Local Beat Split (Offline)
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded bg-red-950/60 border border-red-800/70 text-xs text-red-200 flex items-start justify-between gap-3">
            <span>{errorMsg}</span>
            {!loading && !applyingVoices && storyText.trim().length >= 2 && (
              <button
                type="button"
                onClick={handleRunAiDirector}
                className="px-2.5 py-1 rounded bg-red-900/70 hover:bg-red-800 text-white text-[11px] font-medium shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {proposal && (
          <div className="border border-[#2A2D34] rounded bg-[#14161A] p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#F3F4F6]">
                  {proposal.projectTitle}{' '}
                  <span className="text-xs font-normal text-[#9CA3AF] font-[var(--font-mono)]">
                    ({proposal.scenes.length} scenes · ~{proposedTotalDuration.toFixed(0)}s ·{' '}
                    {aspectRatio})
                  </span>
                </h3>
                <p className="text-xs text-[#9CA3AF] mt-0.5">{proposal.logline}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={applyingVoices}
                  onClick={() => {
                    void handleApplyProposal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded cursor-pointer"
                >
                  {applyingVoices ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  {applyingVoices ? 'Syncing AI Voices…' : 'Apply & Sync Neural Voices'}
                </button>
                <button
                  type="button"
                  disabled={applyingVoices}
                  onClick={() => {
                    void handleApplyProposal(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#22262E] hover:bg-[#2C313B] text-[#E6E8EC] border border-[#323640] rounded cursor-pointer"
                >
                  <Clapperboard className="w-3.5 h-3.5" />
                  Apply Visuals Only
                </button>
              </div>
            </div>

            {voiceProgressText && (
              <div className="text-xs text-emerald-300 font-[var(--font-mono)]">
                {voiceProgressText}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5 text-[11px] text-[#D1D5DB]">
              {proposal.characters.map((c) => (
                <span
                  key={c.key}
                  className="px-2 py-0.5 rounded bg-[#1B1E24] border border-[#2A2E38]"
                >
                  {c.name} ({c.bodyBuild || 'standard'}
                  {c.accessory && c.accessory !== 'none' ? ` · ${c.accessory}` : ''})
                  {c.voiceName ? ` · ${c.voiceName}` : ''}
                </span>
              ))}
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {proposal.scenes.map((sc, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded bg-[#181A1E] border border-[#262930] text-xs"
                >
                  <div className="flex items-center justify-between font-medium text-[#E6E8EC]">
                    <span>{sc.title}</span>
                    <span className="text-[#9CA3AF] tabular-nums">
                      {sc.environmentPreset} · {sc.duration}s
                    </span>
                  </div>
                  <p className="text-[#9CA3AF] mt-1">{sc.summary}</p>
                  <div className="text-[11px] text-[#60A5FA] mt-1">
                    Cameras: {sc.cameraShots.map((c) => c.preset).join(', ') || 'establishing'}
                    {sc.props && sc.props.length > 0
                      ? ` · Props: ${sc.props.map((p) => p.name || p.kind).join(', ')}`
                      : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
