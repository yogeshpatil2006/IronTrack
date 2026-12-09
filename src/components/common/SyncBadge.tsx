import React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export const SyncBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const {
    badgeState,
    pendingSyncCount,
    supabaseConfigured,
    authInfo,
    triggerManualSync,
    syncError,
  } = useApp();

  if (!supabaseConfigured || !authInfo?.emailVerified) {
    return (
      <div
        title="Cloud sync requires Supabase configuration and verified authentication."
        className="inline-flex items-center gap-1.5 rounded-full border border-[#252A38] bg-[#141824] px-2.5 py-1 text-xs font-medium text-[#94A3B8]"
      >
        <CloudOff className="h-3.5 w-3.5 text-amber-400" />
        <span>{compact ? "Unconfigured" : "Cloud Unconfigured"}</span>
      </div>
    );
  }

  let label = "Synced";
  let icon = <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />;
  let classes = "border-[#252A38] bg-[#141824] text-[#F1F5F9]";

  if (badgeState === "saving") {
    label = "Saving";
    icon = <Loader2 className="h-3.5 w-3.5 animate-spin text-[#818CF8]" />;
  } else if (badgeState === "saved") {
    label = "Saved";
    icon = <CheckCircle2 className="h-3.5 w-3.5 text-[#818CF8]" />;
  } else if (badgeState === "offline") {
    label = pendingSyncCount > 0 ? `Offline (${pendingSyncCount})` : "Offline";
    icon = <CloudOff className="h-3.5 w-3.5 text-amber-400" />;
    classes = "border-amber-500/30 bg-amber-500/10 text-amber-200";
  } else if (badgeState === "sync_pending") {
    label = pendingSyncCount > 0 ? `Sync pending (${pendingSyncCount})` : "Sync pending";
    icon = <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#A78BFA]" />;
    classes = "border-[#818CF8]/40 bg-[#818CF8]/10 text-[#F1F5F9]";
  } else if (badgeState === "sync_failed") {
    label = "Sync failed";
    icon = <AlertCircle className="h-3.5 w-3.5 text-red-400" />;
    classes = "border-red-500/35 bg-red-500/10 text-red-200";
  } else {
    label = "Synced";
    icon = <Cloud className="h-3.5 w-3.5 text-[#34D399]" />;
  }

  return (
    <button
      type="button"
      onClick={() => triggerManualSync()}
      title={syncError || "Click to synchronize with Supabase"}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-[#3B4258] ${classes}`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
};
