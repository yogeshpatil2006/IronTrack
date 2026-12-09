import React from "react";
import { motion } from "framer-motion";
import {
  Activity,
  CalendarClock,
  Dumbbell,
  LayoutDashboard,
  Layers,
  Settings,
  TrendingUp,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { NavTab } from "@/types/domain";
import { SyncBadge } from "./SyncBadge";

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "workout", label: "Workout", icon: Activity },
  { id: "plan", label: "My Plan", icon: Layers },
  { id: "history", label: "History", icon: CalendarClock },
  { id: "progress", label: "Progress", icon: TrendingUp },
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC = () => {
  const { activeTab, setActiveTab, activeSession, profile, authInfo } = useApp();

  return (
    <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 border-r border-[#252A38] bg-[#090B12]/95 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-6 border-b border-[#252A38]">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-gradient text-[#090B12] shadow-accent-glow">
          <Dumbbell className="h-5 w-5" />
        </div>
        <div>
          <span className="text-base font-bold tracking-tight text-[#F1F5F9]">
            IronTrack
          </span>
          <p className="text-[11px] font-medium text-[#94A3B8]">Strength System</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1.5 px-3 py-5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "text-[#F1F5F9]"
                  : "text-[#94A3B8] hover:bg-[#141824]/70 hover:text-[#F1F5F9]"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-xl border border-[#818CF8]/35 bg-brand-gradient-soft"
                />
              )}
              <Icon
                className={`relative z-10 h-4 w-4 ${
                  isActive ? "text-[#818CF8]" : "text-[#94A3B8]"
                }`}
              />
              <span className="relative z-10 flex-1 text-left">{item.label}</span>
              {item.id === "workout" && activeSession && (
                <span className="relative z-10 h-2 w-2 rounded-full bg-[#34D399] shadow-emerald-glow" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[#252A38] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#94A3B8]">Status</span>
          <SyncBadge />
        </div>
        <div className="rounded-xl border border-[#252A38] bg-[#141824] px-3 py-2.5">
          <p className="truncate text-sm font-semibold text-[#F1F5F9]">
            {profile?.displayName || authInfo?.displayName || "Athlete"}
          </p>
          <p className="truncate text-xs text-[#94A3B8]">
            {authInfo?.email || "Authenticated Athlete"}
          </p>
        </div>
      </div>
    </aside>
  );
};
