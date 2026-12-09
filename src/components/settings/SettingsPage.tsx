import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Dumbbell,
  Edit3,
  Layers,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { MUSCLE_CATEGORIES, MUSCLE_GROUP_NAMES, getCategoriesForMuscle } from "@/data/exerciseLibrary";
import { exportWorkoutsToCSV } from "@/services/analyticsService";
import { ExerciseRecord, MuscleGroupName } from "@/types/domain";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import { SyncBadge } from "@/components/common/SyncBadge";

export const SettingsPage: React.FC = () => {
  const {
    profile,
    authInfo,
    updateProfileName,
    customExercises,
    addCustomExercise,
    updateCustomExercise,
    deleteCustomExercise,
    sessions,
    supabaseConfigured,
    pendingSyncCount,
    lastSyncedAt,
    syncError,
    triggerManualSync,
    signOut,
    setActiveTab,
    activePlan,
  } = useApp();

  const [nameDraft, setNameDraft] = useState(
    profile?.displayName || authInfo?.displayName || "Athlete"
  );
  const [profileSavedToast, setProfileSavedToast] = useState(false);

  // Custom Exercise form state
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroupName>("Chest");
  const categories = useMemo(
    () => getCategoriesForMuscle(selectedMuscle),
    [selectedMuscle]
  );
  const [selectedCatId, setSelectedCatId] = useState(
    () => getCategoriesForMuscle("Chest")[0]?.id || ""
  );
  const effectiveCatId = categories.some((c) => c.id === selectedCatId)
    ? selectedCatId
    : categories[0]?.id || "";

  const [exName, setExName] = useState("");
  const [exBodyweight, setExBodyweight] = useState(false);
  const [editingExId, setEditingExId] = useState<string | null>(null);
  const [exToDelete, setExToDelete] = useState<ExerciseRecord | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfileName(nameDraft);
    setProfileSavedToast(true);
    window.setTimeout(() => setProfileSavedToast(false), 2000);
  };

  const handleSaveCustomExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exName.trim() || !effectiveCatId) return;

    if (editingExId) {
      await updateCustomExercise(editingExId, {
        name: exName.trim(),
        categoryId: effectiveCatId,
        isBodyweight: exBodyweight,
      });
      setEditingExId(null);
    } else {
      await addCustomExercise({
        name: exName.trim(),
        categoryId: effectiveCatId,
        isBodyweight: exBodyweight,
      });
    }
    setExName("");
    setExBodyweight(false);
  };

  const startEditingCustomExercise = (ex: ExerciseRecord) => {
    setEditingExId(ex.id);
    setSelectedMuscle(ex.muscleGroupName);
    setSelectedCatId(ex.categoryId);
    setExName(ex.name);
    setExBodyweight(ex.isBodyweight);
  };

  const handleExportCSV = () => {
    const csv = exportWorkoutsToCSV(sessions);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `irontrack-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#F1F5F9]">
          Profile & Settings
        </h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Manage your profile, workout plans, custom exercises, cloud sync, and data exports.
        </p>
      </div>

      {/* Mobile & Quick Plan Access Card */}
      <div className="glass-card rounded-2xl p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient-soft border border-[#818CF8]/35 text-[#818CF8]">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#F1F5F9]">Workout Plan Schedule</h2>
            <p className="text-xs text-[#94A3B8]">
              Active Plan: <strong className="text-[#F1F5F9]">{activePlan?.name}</strong>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab("plan")}
          className="min-h-[44px] rounded-xl bg-brand-gradient px-5 text-sm font-semibold text-[#090B12] hover:opacity-95"
        >
          Manage Workout Plans →
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* User Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="glass-card rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-[#818CF8]" />
            <h2 className="text-base font-bold text-[#F1F5F9]">Account & Profile</h2>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#94A3B8]">Display Name</label>
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#252A38] bg-[#090B12] px-3.5 text-sm text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-[#94A3B8]">Verified Account Email</p>
            <p className="rounded-xl border border-[#252A38] bg-[#090B12]/70 px-3.5 py-2.5 text-sm text-[#94A3B8]">
              {authInfo?.email || "Not signed in"}
            </p>
          </div>

          <div className="flex items-center justify-between pt-1">
            {profileSavedToast ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#34D399]">
                <CheckCircle2 className="h-4 w-4" />
                Profile saved
              </span>
            ) : (
              <span />
            )}

            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-brand-gradient px-5 text-sm font-semibold text-[#090B12] hover:opacity-95"
            >
              Save Profile
            </button>
          </div>
        </form>

        {/* Synchronization Status & Export */}
        <div className="glass-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#F1F5F9]">
                Cloud Synchronization & Export
              </h2>
              <SyncBadge />
            </div>

            <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Supabase PostgreSQL:</span>
                <span className="font-semibold text-[#F1F5F9]">
                  {supabaseConfigured ? "Configured" : "Not Configured (Local Only)"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Pending Queue Items:</span>
                <span className="font-mono font-semibold text-[#F1F5F9]">
                  {pendingSyncCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Last Synced:</span>
                <span className="text-[#F1F5F9]">
                  {lastSyncedAt
                    ? new Date(lastSyncedAt).toLocaleString()
                    : "Not synced to cloud yet"}
                </span>
              </div>
              {syncError && (
                <div className="mt-2 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-200 break-words">
                  {syncError}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {supabaseConfigured && authInfo?.emailVerified && (
              <button
                type="button"
                onClick={() => triggerManualSync()}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#252A38] bg-[#090B12] px-4 text-sm font-semibold text-[#F1F5F9] hover:border-[#818CF8]"
              >
                <RefreshCw className="h-4 w-4 text-[#818CF8]" />
                <span>Sync Now</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#252A38] bg-[#090B12] px-4 text-sm font-semibold text-[#F1F5F9] hover:border-[#34D399]"
            >
              <Download className="h-4 w-4 text-[#34D399]" />
              <span>Export History CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Custom Exercise Management */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Dumbbell className="h-4 w-4 text-[#A78BFA]" />
          <h2 className="text-base font-bold text-[#F1F5F9]">
            Custom Exercise Management
          </h2>
        </div>

        <form
          onSubmit={handleSaveCustomExercise}
          className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-4 space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              aria-label="Custom exercise muscle group"
              value={selectedMuscle}
              onChange={(e) => {
                const m = e.target.value as MuscleGroupName;
                setSelectedMuscle(m);
                setSelectedCatId(getCategoriesForMuscle(m)[0]?.id || "");
              }}
              className="min-h-[42px] rounded-xl border border-[#252A38] bg-[#141824] px-3 text-sm text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
            >
              {MUSCLE_GROUP_NAMES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              aria-label="Custom exercise category"
              value={effectiveCatId}
              onChange={(e) => setSelectedCatId(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[#252A38] bg-[#141824] px-3 text-sm text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={exName}
              onChange={(e) => setExName(e.target.value)}
              placeholder="Custom exercise variation name..."
              className="min-h-[42px] rounded-xl border border-[#252A38] bg-[#141824] px-3 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#94A3B8]">
              <input
                type="checkbox"
                checked={exBodyweight}
                onChange={(e) => setExBodyweight(e.target.checked)}
                className="rounded border-[#252A38] bg-[#141824]"
              />
              Bodyweight exercise (optional extra weight)
            </label>

            <div className="flex items-center gap-2">
              {editingExId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingExId(null);
                    setExName("");
                    setExBodyweight(false);
                  }}
                  className="min-h-[40px] rounded-xl border border-[#252A38] px-3 text-xs text-[#94A3B8]"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={!exName.trim()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-gradient px-4 text-xs font-semibold text-[#090B12] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{editingExId ? "Update Custom Exercise" : "Add Custom Exercise"}</span>
              </button>
            </div>
          </div>
        </form>

        {customExercises.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">
            You haven&apos;t added any custom variations yet. The 60 default variations are
            always available during workout selection.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {customExercises.map((ex) => {
              const cat = MUSCLE_CATEGORIES.find((c) => c.id === ex.categoryId);
              return (
                <div
                  key={ex.id}
                  className="flex items-center justify-between rounded-xl border border-[#252A38] bg-[#090B12]/70 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#F1F5F9]">{ex.name}</p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {ex.muscleGroupName} • {cat?.name || ex.categoryName}
                      {ex.isBodyweight ? " • Bodyweight" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditingCustomExercise(ex)}
                      aria-label={`Edit ${ex.name}`}
                      className="rounded-lg p-1.5 text-[#94A3B8] hover:text-[#F1F5F9]"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExToDelete(ex)}
                      aria-label={`Delete ${ex.name}`}
                      className="rounded-lg p-1.5 text-[#94A3B8] hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Secure Logout */}
      <div className="glass-card rounded-2xl p-5 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-[#F1F5F9]">Session Control</p>
          <p className="text-xs text-[#94A3B8]">
            Your synced workouts stay isolated per account in cloud and local IndexedDB storage.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmLogoutOpen(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-4 text-sm font-semibold text-red-300 hover:bg-red-500/20"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>

      <ConfirmModal
        isOpen={Boolean(exToDelete)}
        title="Delete Custom Exercise?"
        description={`Remove "${exToDelete?.name}" from your custom exercise list? Historical workout records that used this exercise remain preserved via their snapshots.`}
        confirmLabel="Delete Exercise"
        onCancel={() => setExToDelete(null)}
        onConfirm={async () => {
          if (exToDelete) {
            await deleteCustomExercise(exToDelete.id);
          }
          setExToDelete(null);
        }}
      />

      <ConfirmModal
        isOpen={confirmLogoutOpen}
        title="Sign Out of IronTrack?"
        description="Unsynchronized local offline changes remain preserved safely under this account in IndexedDB."
        confirmLabel="Sign Out"
        variant="primary"
        onCancel={() => setConfirmLogoutOpen(false)}
        onConfirm={async () => {
          setConfirmLogoutOpen(false);
          await signOut();
        }}
      />
    </div>
  );
};
