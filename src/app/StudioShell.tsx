import { useCallback, useRef, useState } from 'react';
import { Clock, Film, MonitorPlay, SlidersHorizontal } from 'lucide-react';
import { TopToolbar } from '@/src/editor/TopToolbar';
import { LeftExplorerPanel } from '@/src/editor/LeftExplorerPanel';
import { ViewportPanel } from '@/src/editor/ViewportPanel';
import { RightInspectorPanel } from '@/src/editor/RightInspectorPanel';
import { BottomTimelinePanel } from '@/src/editor/BottomTimelinePanel';
import { ProjectManagerModal } from '@/src/components/modals/ProjectManagerModal';
import { AiDirectorModal } from '@/src/components/modals/AiDirectorModal';
import { RenderExportModal } from '@/src/components/modals/RenderExportModal';
import type { SceneEngine } from '@/src/engines/scene/SceneEngine';
import { useAutosave } from '@/src/hooks/useAutosave';
import { useKeyboardShortcuts } from '@/src/hooks/useKeyboardShortcuts';
import { useStudioStore } from '@/src/state/useStudioStore';

type MobileTab = 'stage' | 'storyboard' | 'timeline' | 'inspector';

export function StudioShell() {
  const theaterMode = useStudioStore((s) => s.theaterMode);
  const { saveNow } = useAutosave();
  useKeyboardShortcuts(() => {
    void saveNow();
  });

  const engineRef = useRef<SceneEngine | null>(null);
  const handleEngineReady = useCallback((engine: SceneEngine | null) => {
    engineRef.current = engine;
  }, []);

  const [mobileTab, setMobileTab] = useState<MobileTab>('stage');
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [aiDirectorOpen, setAiDirectorOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#111214] text-[#E6E8EC] overflow-hidden">
      <TopToolbar
        onSaveNow={() => {
          void saveNow();
        }}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenAiDirector={() => setAiDirectorOpen(true)}
        onOpenExport={() => setExportOpen(true)}
      />

      {/* Middle Workspace: Keep ViewportPanel mounted across mobile tabs so WebGL never destroys */}
      <div
        className={
          theaterMode
            ? 'flex-1 flex min-h-0 overflow-hidden'
            : mobileTab === 'timeline'
              ? 'hidden lg:flex flex-1 min-h-0 overflow-hidden'
              : 'flex-1 flex min-h-0 overflow-hidden'
        }
      >
        {!theaterMode && (
          <LeftExplorerPanel
            onOpenAiDirector={() => setAiDirectorOpen(true)}
            className={mobileTab === 'storyboard' ? 'flex' : 'hidden lg:flex'}
          />
        )}
        <ViewportPanel
          onEngineReady={handleEngineReady}
          className={mobileTab === 'stage' || theaterMode ? 'flex' : 'hidden lg:flex'}
        />
        {!theaterMode && (
          <RightInspectorPanel
            className={mobileTab === 'inspector' ? 'flex' : 'hidden lg:flex'}
          />
        )}
      </div>

      {/* Multitrack Timeline: bottom dock on desktop, full main tab on mobile */}
      {!theaterMode && (
        <BottomTimelinePanel
          className={
            mobileTab === 'timeline'
              ? 'flex flex-1 min-h-0 lg:flex-none lg:h-60'
              : 'hidden lg:flex lg:h-60'
          }
        />
      )}

      {/* Mobile / Tablet Bottom Workspace Switcher */}
      {!theaterMode && (
        <nav
          aria-label="Mobile workspace panels"
          className="lg:hidden h-14 shrink-0 bg-[#14161A] border-t border-[#262A32] grid grid-cols-4 select-none"
        >
          {(
            [
              { id: 'stage', label: 'Stage', icon: MonitorPlay },
              { id: 'storyboard', label: 'Story', icon: Film },
              { id: 'timeline', label: 'Timeline', icon: Clock },
              { id: 'inspector', label: 'Inspect', icon: SlidersHorizontal },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mobileTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMobileTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                  active
                    ? 'text-[#60A5FA] bg-[#1B1E25]'
                    : 'text-[#9CA3AF] hover:text-[#E6E8EC]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <ProjectManagerModal
        open={projectsOpen}
        onClose={() => setProjectsOpen(false)}
      />
      <AiDirectorModal
        open={aiDirectorOpen}
        onClose={() => setAiDirectorOpen(false)}
      />
      <RenderExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        getSceneEngine={() => engineRef.current}
      />
    </div>
  );
}
