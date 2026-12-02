import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: ReactNode;
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  maxWidthClass = 'max-w-2xl',
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[94dvh] sm:max-h-[88vh] flex flex-col bg-[#181A1E] border border-[#2A2D34] rounded-lg shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-[#2A2D34] bg-[#14161A]">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-[#F3F4F6] font-[var(--font-display)] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#9CA3AF] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 sm:p-1.5 rounded text-[#9CA3AF] hover:text-white hover:bg-[#262A32] transition-colors cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3.5 sm:p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}
