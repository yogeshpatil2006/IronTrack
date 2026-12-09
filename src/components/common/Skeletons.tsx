import React from "react";

export const DashboardSkeleton: React.FC = () => {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-40 rounded-2xl border border-[#252A38] bg-[#141824]/80" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-24 rounded-2xl border border-[#252A38] bg-[#141824]/70"
          />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-72 rounded-2xl border border-[#252A38] bg-[#141824]/70" />
        <div className="h-72 rounded-2xl border border-[#252A38] bg-[#141824]/70" />
      </div>
    </div>
  );
};
