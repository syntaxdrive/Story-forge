import { useState } from 'react';
import { MonitorDown } from 'lucide-react';
import { usePWAInstall } from '@/src/hooks/usePWAInstall';
import { Modal } from '@/src/components/ui/Modal';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#93C5FD] bg-[#1E293B] hover:bg-[#283548] border border-[#3B82F6]/50 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
        title="Install StoryForge Studio for offline desktop/mobile use"
      >
        <MonitorDown className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#D1D5DB] bg-[#1D2026] hover:bg-[#262A32] border border-[#2D313A] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <MonitorDown className="w-3.5 h-3.5" />
          Install Offline
        </button>

        <Modal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install StoryForge Studio"
          subtitle="Save to your Home Screen for full offline editing"
          maxWidthClass="max-w-sm"
        >
          <div className="space-y-3 text-xs text-[#D1D5DB]">
            <p>1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</p>
            <p>2. Scroll down and select <strong>Add to Home Screen</strong>.</p>
            <p>3. Launch StoryForge Studio from your home screen anytime, even offline.</p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2 text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded cursor-pointer"
            >
              Got it
            </button>
          </div>
        </Modal>
      </>
    );
  }

  return null;
}
