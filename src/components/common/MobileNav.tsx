import React from "react";
import { motion } from "framer-motion";
import {
  Activity,
  CalendarClock,
  Home,
  TrendingUp,
  User,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useMobileKeyboardOpen } from "@/lib/useMobileKeyboardOpen";
import { NavTab } from "@/types/domain";

const MOBILE_TABS: Array<{
  id: NavTab;
  label: string;
  matchTabs?: NavTab[];
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Home", icon: Home },
  { id: "workout", label: "Workout", icon: Activity },
  { id: "history", label: "History", icon: CalendarClock },
  { id: "progress", label: "Progress", icon: TrendingUp },
  { id: "settings", label: "Profile", matchTabs: ["settings", "plan"], icon: User },
];

export const MobileNav: React.FC = () => {
  const { activeTab, setActiveTab, activeSession } = useApp();
  const isKeyboardOpen = useMobileKeyboardOpen();

  // Hide fixed bottom navigation while mobile soft keyboard is active so
  // weight inputs and primary workout buttons stay unobstructed.
  if (isKeyboardOpen) {
    return null;
  }

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-0 inset-x-0 z-40 lg:hidden border-t border-[#252A38] bg-[#090B12]/95 backdrop-blur-xl pb-safe"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 px-1 pt-1">
        {MOBILE_TABS.map((item) => {
          const Icon = item.icon;
          const isActive = item.matchTabs
            ? item.matchTabs.includes(activeTab)
            : activeTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className="relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-medium transition active:scale-95"
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-nav-indicator"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-x-2 top-1 bottom-1 rounded-xl bg-brand-gradient-soft border border-[#818CF8]/30"
                />
              )}
              <div className="relative z-10">
                <Icon
                  className={`h-5 w-5 transition-colors ${
                    isActive ? "text-[#818CF8]" : "text-[#94A3B8]"
                  }`}
                />
                {item.id === "workout" && activeSession && (
                  <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#34D399]" />
                )}
              </div>
              <span
                className={`relative z-10 ${
                  isActive ? "text-[#F1F5F9] font-semibold" : "text-[#94A3B8]"
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
