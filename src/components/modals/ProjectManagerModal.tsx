import { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, Plus, Trash2, Upload } from 'lucide-react';
import { Modal } from '@/src/components/ui/Modal';
import {
  deleteProjectFromIndexedDb,
  listSavedProjects,
  loadProjectFromIndexedDb,
  saveProjectToIndexedDb,
  type ProjectSummary,
} from '@/src/project/persistence/indexedDbStore';
import {
  downloadProjectJson,
  importProjectFromFile,
} from '@/src/project/persistence/jsonIo';
import { createStarterProject } from '@/src/story/orchestrator/sceneOrchestrator';
import { useStudioStore } from '@/src/state/useStudioStore';
import { createId } from '@/src/utils/id';

interface ProjectManagerModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProjectManagerModal({ open, onClose }: ProjectManagerModalProps) {
  const activeProject = useStudioStore((s) => s.project);
  const loadProjectIntoStore = useStudioStore((s) => s.loadProjectIntoStore);

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshList = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listSavedProjects();
      setProjects(list);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to list saved projects.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void refreshList();
    }
  }, [open]);

  const handleOpenProject = async (id: string) => {
    setErrorMsg(null);
    try {
      const loaded = await loadProjectFromIndexedDb(id);
      if (!loaded) {
        setErrorMsg('Project record was not found in IndexedDB.');
        return;
      }
      loadProjectIntoStore(loaded);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to open project.');
    }
  };

  const handleCreateNew = async () => {
    setErrorMsg(null);
    const starter = createStarterProject();
    starter.id = createId('proj');
    starter.title = `Untitled Story ${projects.length + 1}`;
    try {
      await saveProjectToIndexedDb(starter);
      loadProjectIntoStore(starter);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create project.');
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      await deleteProjectFromIndexedDb(id);
      await refreshList();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete project.');
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    const result = await importProjectFromFile(file);
    if (!result.ok) {
      setErrorMsg(result.error);
      return;
    }
    try {
      await saveProjectToIndexedDb(result.project);
      loadProjectIntoStore(result.project);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save imported project.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Project Manager"
      subtitle="Local IndexedDB workspace persistence and versioned JSON project exchange"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Project
          </button>
          <button
            type="button"
            onClick={() => downloadProjectJson(activeProject)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#22262E] hover:bg-[#2C313B] text-[#E6E8EC] border border-[#323640] rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Active JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#22262E] hover:bg-[#2C313B] text-[#E6E8EC] border border-[#323640] rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              void handleImportFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>

        {errorMsg && (
          <div className="p-3 rounded bg-red-950/60 border border-red-800/70 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        <div className="border border-[#2A2D34] rounded overflow-hidden">
          <div className="px-3 py-2 bg-[#14161A] border-b border-[#2A2D34] flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Saved Projects in IndexedDB</span>
            <span className="tabular-nums">{projects.length} total</span>
          </div>

          {loading ? (
            <div className="p-6 text-center text-xs text-[#9CA3AF]">Loading projects…</div>
          ) : projects.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#9CA3AF]">
              No saved projects found yet. Click Save or New Project to store one.
            </div>
          ) : (
            <div className="divide-y divide-[#252830]">
              {projects.map((p) => {
                const isActive = p.id === activeProject.id;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-4 px-3 py-2.5 bg-[#181A1E] hover:bg-[#1E2127] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#F3F4F6] truncate">
                          {p.title}
                        </span>
                        {isActive && (
                          <span className="text-[11px] font-medium text-[#60A5FA]">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[#8E95A2] mt-0.5 tabular-nums">
                        <span>{p.sceneCount} scenes</span>
                        <span aria-hidden="true">·</span>
                        <span>Schema v{p.schemaVersion}</span>
                        <span aria-hidden="true">·</span>
                        <span>{new Date(p.updatedAt).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenProject(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#22262E] hover:bg-[#2F3540] text-[#E6E8EC] border border-[#323640] rounded cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        Open
                      </button>
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => handleDelete(p.id)}
                          className="p-1.5 text-[#9CA3AF] hover:text-red-400 hover:bg-[#262A32] rounded cursor-pointer"
                          title="Delete project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
