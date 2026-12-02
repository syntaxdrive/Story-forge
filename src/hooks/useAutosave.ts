import { useCallback, useEffect, useRef } from 'react';
import {
  loadLastActiveProject,
  saveProjectToIndexedDb,
} from '@/src/project/persistence/indexedDbStore';
import { useStudioStore } from '@/src/state/useStudioStore';

export function useAutosave() {
  const project = useStudioStore((s) => s.project);
  const loadProjectIntoStore = useStudioStore((s) => s.loadProjectIntoStore);
  const setSaveStatus = useStudioStore((s) => s.setSaveStatus);

  const hydratedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const saveNow = useCallback(async () => {
    const current = useStudioStore.getState().project;
    setSaveStatus('saving');
    try {
      await saveProjectToIndexedDb(current);
      setSaveStatus('saved');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save project to IndexedDB.';
      setSaveStatus('error', msg);
    }
  }, [setSaveStatus]);

  // Hydrate last active project from IndexedDB on initial mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await loadLastActiveProject();
        if (cancelled) return;
        if (stored) {
          loadProjectIntoStore(stored);
        } else {
          // Persist starter project on first visit
          const initial = useStudioStore.getState().project;
          await saveProjectToIndexedDb(initial);
          if (!cancelled) {
            setSaveStatus('saved');
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setSaveStatus(
            'error',
            err instanceof Error ? err.message : 'IndexedDB initialization failed.',
          );
        }
      } finally {
        hydratedRef.current = true;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadProjectIntoStore, setSaveStatus]);

  // Debounced autosave whenever project changes after hydration
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      void saveNow();
    }, 900);

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [project, saveNow]);

  return { saveNow };
}
