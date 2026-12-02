import { useState } from 'react';
import {
  Download,
  FolderKanban,
  Menu,
  MonitorPlay,
  Pause,
  Play,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  WifiOff,
  X,
} from 'lucide-react';
import { PWAInstallButton } from '@/src/components/pwa/PWAInstallButton';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { useStudioStore } from '@/src/state/useStudioStore';

interface TopToolbarProps {
  onSaveNow: () => void;
  onOpenProjects: () => void;
  onOpenAiDirector: () => void;
  onOpenExport: () => void;
}

export function TopToolbar({
  onSaveNow,
  onOpenProjects,
  onOpenAiDirector,
  onOpenExport,
}: TopToolbarProps) {
  const isOnline = useOnlineStatus();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const title = useStudioStore((s) => s.project.title);
  const resolution = useStudioStore((s) => s.project.resolution);
  const saveStatus = useStudioStore((s) => s.saveStatus);
  const saveError = useStudioStore((s) => s.saveError);
  const canUndo = useStudioStore((s) => s.past.length > 0);
  const canRedo = useStudioStore((s) => s.future.length > 0);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const theaterMode = useStudioStore((s) => s.theaterMode);

  const updateProjectMeta = useStudioStore((s) => s.updateProjectMeta);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const setIsPlaying = useStudioStore((s) => s.setIsPlaying);
  const setCameraDirectorEnabled = useStudioStore((s) => s.setCameraDirectorEnabled);
  const toggleTheaterMode = useStudioStore((s) => s.toggleTheaterMode);

  const isVertical = resolution === '1080x1920' || resolution === '720x1280';

  const saveLabel =
    saveStatus === 'saving'
      ? 'Saving…'
      : saveStatus === 'saved'
        ? 'Saved'
        : saveStatus === 'error'
          ? 'Save error'
          : 'Unsaved';

  const saveColor =
    saveStatus === 'error'
      ? 'text-red-400'
      : saveStatus === 'saved'
        ? 'text-[#9CA3AF]'
        : 'text-[#F59E0B]';

  const handleTogglePlay = () => {
    if (!isPlaying) {
      setCameraDirectorEnabled(true);
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  };

  return (
    <header className="relative h-12 md:h-11 shrink-0 bg-[#14161A] border-b border-[#262A32] px-2.5 md:px-3 flex items-center justify-between gap-2 select-none z-30">
      {/* Left: Brand + Desktop Project Controls */}
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-sm font-semibold tracking-tight text-[#F3F4F6] font-[var(--font-display)] whitespace-nowrap shrink-0">
          StoryForge<span className="hidden sm:inline"> Studio</span>
        </span>

        <span className="hidden md:inline-block h-4 w-px bg-[#2A2D34] shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={onOpenProjects}
          className="hidden md:inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-[#D1D5DB] hover:text-white bg-[#1D2026] hover:bg-[#262A32] border border-[#2D313A] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Open Project Manager"
        >
          <FolderKanban className="w-3.5 h-3.5 text-[#9CA3AF]" />
          Projects
        </button>

        <input
          type="text"
          value={title}
          onChange={(e) => updateProjectMeta({ title: e.target.value })}
          aria-label="Project title"
          className="hidden lg:block w-36 xl:w-48 bg-transparent hover:bg-[#1B1E24] focus:bg-[#111214] border border-transparent focus:border-[#3B82F6] rounded px-2 py-1 text-xs font-medium text-[#F3F4F6] focus:outline-none truncate"
        />

        <button
          type="button"
          onClick={() =>
            updateProjectMeta({
              resolution: isVertical ? '1280x720' : '1080x1920',
            })
          }
          className="hidden md:inline-flex px-2 py-1 text-[11px] font-[var(--font-mono)] font-medium bg-[#1D2026] hover:bg-[#262A32] border border-[#2D313A] text-[#D1D5DB] rounded cursor-pointer whitespace-nowrap shrink-0"
          title="Toggle between 9:16 YouTube Shorts and 16:9 Widescreen"
        >
          {isVertical ? '9:16 Shorts' : '16:9 Wide'}
        </button>

        <button
          type="button"
          onClick={onSaveNow}
          className="hidden xl:inline-flex items-center gap-1 px-2 py-1 text-xs text-[#D1D5DB] hover:text-white hover:bg-[#22262E] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title={saveError || 'Save project to IndexedDB (Ctrl+S)'}
        >
          <Save className="w-3.5 h-3.5 text-[#9CA3AF]" />
          <span className={saveColor}>{saveLabel}</span>
        </button>
      </div>

      {/* Center: Desktop History & AI Story Director */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={!canUndo}
          onClick={undo}
          className="hidden md:inline-flex p-1.5 rounded text-[#D1D5DB] hover:text-white hover:bg-[#22262E] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={redo}
          className="hidden md:inline-flex p-1.5 rounded text-[#D1D5DB] hover:text-white hover:bg-[#22262E] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <span className="hidden md:inline-block h-4 w-px bg-[#2A2D34] mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onOpenAiDirector}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 text-xs font-medium text-[#E6E8EC] bg-[#1E222B] hover:bg-[#282E3A] border border-[#323846] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#60A5FA]" />
          <span className="hidden sm:inline">AI Story Director</span>
          <span className="sm:hidden">AI Story</span>
        </button>
      </div>

      {/* Right: Playback, Export & Mobile Menu */}
      <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
        {!isOnline && (
          <span
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#45240B] border border-[#92400E] text-[#FCD34D] rounded whitespace-nowrap shrink-0"
            title="Offline mode active — local projects, cached TTS voices, and WebM export stay available"
          >
            <WifiOff className="w-3 h-3" />
            Offline
          </span>
        )}

        <div className="hidden lg:block">
          <PWAInstallButton />
        </div>

        <button
          type="button"
          onClick={handleTogglePlay}
          className={`inline-flex items-center gap-1 px-2.5 md:px-3 py-1.5 md:py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            isPlaying
              ? 'bg-[#D97706] hover:bg-[#B45309] border-[#F59E0B]/40 text-white'
              : 'bg-[#1F242D] hover:bg-[#2A303C] border-[#323846] text-[#F3F4F6]'
          }`}
          title="Play or pause full story preview with camera cuts and voices (Space)"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isPlaying ? 'Pause' : 'Preview'}</span>
        </button>

        <button
          type="button"
          onClick={toggleTheaterMode}
          className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            theaterMode
              ? 'bg-[#2563EB]/20 border-[#3B82F6] text-[#93C5FD]'
              : 'bg-[#1F242D] hover:bg-[#2A303C] border-[#323846] text-[#D1D5DB]'
          }`}
          title={theaterMode ? 'Exit Theater View (Esc)' : 'Watch clean framed Shorts/Widescreen Theater Preview'}
        >
          <MonitorPlay className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">{theaterMode ? 'Exit Theater' : 'Theater'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1 px-2.5 md:px-3 py-1.5 md:py-1 text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="md:hidden p-1.5 rounded bg-[#1D2026] border border-[#2D313A] text-[#D1D5DB] hover:text-white cursor-pointer"
          aria-label="Open menu"
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </div>

      {/* Mobile / Tablet Compact Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden absolute top-12 right-2 left-2 bg-[#181A1E] border border-[#2D313A] rounded-lg shadow-2xl p-3 space-y-2.5 z-40">
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Project Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => updateProjectMeta({ title: e.target.value })}
              className="w-full bg-[#111214] border border-[#2D313A] rounded px-2.5 py-2 text-xs text-[#F3F4F6] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenProjects();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#22262E] border border-[#323640] text-[#E6E8EC] rounded cursor-pointer"
            >
              <FolderKanban className="w-3.5 h-3.5 text-[#9CA3AF]" />
              Projects
            </button>

            <button
              type="button"
              onClick={() =>
                updateProjectMeta({
                  resolution: isVertical ? '1280x720' : '1080x1920',
                })
              }
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#22262E] border border-[#323640] text-[#E6E8EC] rounded cursor-pointer"
            >
              {isVertical ? 'Format: 9:16 Shorts' : 'Format: 16:9 Wide'}
            </button>

            <button
              type="button"
              onClick={() => {
                onSaveNow();
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#22262E] border border-[#323640] text-[#E6E8EC] rounded cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#9CA3AF]" />
              <span className={saveColor}>{saveLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                toggleTheaterMode();
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#22262E] border border-[#323640] text-[#E6E8EC] rounded cursor-pointer"
            >
              <MonitorPlay className="w-3.5 h-3.5 text-[#93C5FD]" />
              {theaterMode ? 'Exit Theater' : 'Theater View'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#262A32]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canUndo}
                onClick={undo}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-[#1D2026] border border-[#2D313A] rounded text-[#D1D5DB] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={redo}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-[#1D2026] border border-[#2D313A] rounded text-[#D1D5DB] disabled:opacity-35 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
                Redo
              </button>
            </div>
            <PWAInstallButton />
          </div>
        </div>
      )}
    </header>
  );
}
