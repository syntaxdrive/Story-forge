import { useEffect } from 'react';
import { useStudioStore } from '@/src/state/useStudioStore';

export function useKeyboardShortcuts(onSaveNow: () => void) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        onSaveNow();
        return;
      }

      if (isInput) return;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          useStudioStore.getState().redo();
        } else {
          useStudioStore.getState().undo();
        }
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        useStudioStore.getState().redo();
        return;
      }

      if (event.code === 'Escape' && useStudioStore.getState().theaterMode) {
        event.preventDefault();
        useStudioStore.getState().setTheaterMode(false);
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        useStudioStore.getState().togglePlay();
        return;
      }

      if (event.key.toLowerCase() === 'g') {
        useStudioStore.getState().setTransformMode('translate');
      } else if (event.key.toLowerCase() === 'r') {
        useStudioStore.getState().setTransformMode('rotate');
      } else if (event.key.toLowerCase() === 's') {
        useStudioStore.getState().setTransformMode('scale');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSaveNow]);
}
