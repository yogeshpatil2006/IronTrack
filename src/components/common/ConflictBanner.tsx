import React from "react";
import { AlertTriangle } from "lucide-react";
import { useApp } from "@/context/AppContext";

export const ConflictBanner: React.FC = () => {
  const { conflicts, resolveConflict } = useApp();

  if (conflicts.length === 0) return null;

  return (
    <div className="space-y-2 mb-6">
      {conflicts.map((conflict) => (
        <div
          key={conflict.id}
          className="flex flex-col gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-amber-200">Sync Conflict Detected</p>
              <p className="text-xs text-amber-100/80">{conflict.message}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => resolveConflict(conflict.id, "keep_local")}
              className="min-h-[38px] rounded-xl bg-amber-400 px-3.5 text-xs font-semibold text-[#090B12] hover:bg-amber-300"
            >
              Keep This Device
            </button>
            <button
              type="button"
              onClick={() => resolveConflict(conflict.id, "use_remote")}
              className="min-h-[38px] rounded-xl border border-amber-400/40 bg-black/30 px-3.5 text-xs font-medium text-amber-100 hover:bg-black/50"
            >
              Use Cloud Version
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
