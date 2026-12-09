import React, { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { registerSW } from "virtual:pwa-register";

export const PwaUpdateToast: React.FC = () => {
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [updateFn, setUpdateFn] = useState<((reloadPage?: boolean) => Promise<void>) | null>(
    null
  );

  useEffect(() => {
    try {
      const updateSW = registerSW({
        onNeedRefresh() {
          setNeedsRefresh(true);
        },
        onOfflineReady() {
          // Offline shell cached cleanly
        },
      });
      setUpdateFn(() => updateSW);
    } catch {
      // SW registration may be disabled in unsupported environments
    }
  }, []);

  if (!needsRefresh) return null;

  return (
    <div className="fixed bottom-20 right-4 z-50 lg:bottom-6 max-w-sm rounded-2xl border border-[#818CF8]/40 bg-[#141824]/95 p-4 shadow-glass backdrop-blur-lg">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#818CF8]/15 text-[#818CF8]">
          <RefreshCw className="h-4 w-4" />
        </div>
        <div className="flex-1 space-y-1">
          <p className="text-sm font-semibold text-[#F1F5F9]">Update available</p>
          <p className="text-xs text-[#94A3B8]">
            Your IndexedDB workouts stay preserved. Reload to apply the latest IronTrack update.
          </p>
          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateFn?.(true)}
              className="rounded-lg bg-brand-gradient px-3 py-1.5 text-xs font-semibold text-[#090B12] transition hover:opacity-95"
            >
              Update now
            </button>
            <button
              type="button"
              onClick={() => setNeedsRefresh(false)}
              className="rounded-lg border border-[#252A38] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
            >
              Later
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setNeedsRefresh(false)}
          aria-label="Dismiss update notification"
          className="text-[#94A3B8] hover:text-[#F1F5F9]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
