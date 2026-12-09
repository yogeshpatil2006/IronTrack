import { IndexedDbStore, UserIndexedDbSnapshot } from "@/lib/idb";
import { SUPABASE_CONFIGURED } from "@/lib/supabase";
import { SupabaseRepository } from "@/services/supabaseRepository";
import {
  ExerciseRecord,
  SyncConflictNotice,
  SyncQueueItem,
  UserProfile,
  WorkoutPlan,
  WorkoutSession,
} from "@/types/domain";

const PRIORITY_ORDER: Record<SyncQueueItem["entityType"], number> = {
  profile: 1,
  exercise: 2,
  plan: 3,
  session: 4,
};

function formatSupabaseError(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object") {
    const rec = err as Record<string, unknown>;
    const code = typeof rec.code === "string" ? rec.code : "";
    const msg = typeof rec.message === "string" ? rec.message : "";
    const details = typeof rec.details === "string" ? rec.details : "";
    const hint = typeof rec.hint === "string" ? rec.hint : "";
    const combined = [code ? `[${code}]` : "", msg, details, hint].filter(Boolean).join(" ");
    if (combined) return combined;
  }
  return fallback;
}

const inFlightSyncByUser = new Map<string, Promise<SyncPullResult>>();
const inFlightFlushByUser = new Map<
  string,
  Promise<{ remaining: number; failed: number; lastError?: string }>
>();

export interface SyncPullResult {
  snapshot: UserIndexedDbSnapshot;
  conflicts: SyncConflictNotice[];
  pendingCount: number;
  syncedNow: boolean;
  errorMessage?: string;
}

export const SyncEngine = {
  /**
   * Flushes pending mutations in deterministic dependency order.
   */
  async flushQueue(userId: string): Promise<{
    remaining: number;
    failed: number;
    lastError?: string;
  }> {
    const existing = inFlightFlushByUser.get(userId);
    if (existing) {
      await existing;
    }

    const promise = this._performFlushQueue(userId).finally(() => {
      if (inFlightFlushByUser.get(userId) === promise) {
        inFlightFlushByUser.delete(userId);
      }
    });
    inFlightFlushByUser.set(userId, promise);
    return promise;
  },

  async _performFlushQueue(userId: string): Promise<{
    remaining: number;
    failed: number;
    lastError?: string;
  }> {
    if (!SUPABASE_CONFIGURED || !navigator.onLine) {
      const q = await IndexedDbStore.getQueueForUser(userId);
      return { remaining: q.length, failed: 0 };
    }

    const queue = await IndexedDbStore.getQueueForUser(userId);
    queue.sort((a, b) => {
      const pDiff = PRIORITY_ORDER[a.entityType] - PRIORITY_ORDER[b.entityType];
      if (pDiff !== 0) return pDiff;
      return a.updatedAt.localeCompare(b.updatedAt);
    });

    let failed = 0;
    let lastError: string | undefined;

    for (const item of queue) {
      try {
        if (item.entityType === "profile" && item.operation === "upsert") {
          await SupabaseRepository.upsertProfile(item.payload as UserProfile);
        } else if (item.entityType === "exercise") {
          if (item.operation === "upsert") {
            await SupabaseRepository.upsertCustomExercise(item.payload as ExerciseRecord);
          } else {
            await SupabaseRepository.deleteCustomExercise(userId, item.entityId);
          }
        } else if (item.entityType === "plan") {
          if (item.operation === "upsert") {
            await SupabaseRepository.upsertWorkoutPlan(item.payload as WorkoutPlan);
          } else {
            await SupabaseRepository.deleteWorkoutPlan(userId, item.entityId);
          }
        } else if (item.entityType === "session") {
          if (item.operation === "upsert") {
            await SupabaseRepository.upsertWorkoutSession(item.payload as WorkoutSession);
          } else {
            await SupabaseRepository.deleteWorkoutSession(userId, item.entityId);
          }
        }

        await IndexedDbStore.removeQueueItemIfUnchanged(item.queueId, item.updatedAt);
      } catch (err: unknown) {
        failed++;
        const msg = formatSupabaseError(err, "Synchronization failed");
        lastError = msg;
        console.error(`[IronTrack Sync] Queue flush error (${item.entityType}:${item.entityId}):`, err);
        await IndexedDbStore.updateQueueError(
          item.queueId,
          msg,
          (item.retryCount || 0) + 1
        );
      }
    }

    const after = await IndexedDbStore.getQueueForUser(userId);
    return {
      remaining: after.length,
      failed,
      lastError,
    };
  },

  /**
   * Pulls latest cloud state for the user and merges safely without overwriting
   * unsynchronized local edits or ignoring remote updates from another device.
   */
  async syncWithCloud(userId: string): Promise<SyncPullResult> {
    const existingPromise = inFlightSyncByUser.get(userId);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = this._performSyncWithCloud(userId).finally(() => {
      inFlightSyncByUser.delete(userId);
    });
    inFlightSyncByUser.set(userId, promise);
    return promise;
  },

  async _performSyncWithCloud(userId: string): Promise<SyncPullResult> {
    const local = await IndexedDbStore.getUserSnapshot(userId);

    if (!SUPABASE_CONFIGURED || !navigator.onLine) {
      const q = await IndexedDbStore.getQueueForUser(userId);
      return {
        snapshot: local,
        conflicts: [],
        pendingCount: q.length,
        syncedNow: false,
      };
    }

    const pendingBeforePull = await IndexedDbStore.getQueueForUser(userId);
    const pendingSessionIds = new Set(
      pendingBeforePull.filter((q) => q.entityType === "session").map((q) => q.entityId)
    );
    const pendingPlanIds = new Set(
      pendingBeforePull.filter((q) => q.entityType === "plan").map((q) => q.entityId)
    );

    const conflicts: SyncConflictNotice[] = [];

    try {
      // Check for potential cross-device conflicts BEFORE flushing if remote is newer than queued local changes
      const [remotePlans, remoteSessions, remoteExercises, remoteProfile] = await Promise.all([
        SupabaseRepository.fetchWorkoutPlans(userId),
        SupabaseRepository.fetchWorkoutSessions(userId),
        SupabaseRepository.fetchCustomExercises(userId),
        SupabaseRepository.fetchProfile(userId),
      ]);

      // Detect conflicts between unsynced local mutations and newer remote mutations from another device
      const flushAllowedQueueIds = new Set<string>();
      for (const qItem of pendingBeforePull) {
        if (qItem.entityType === "session" && qItem.operation === "upsert") {
          const remoteSess = remoteSessions.find((s) => s.id === qItem.entityId);
          if (remoteSess && remoteSess.updatedAt > qItem.updatedAt) {
            conflicts.push({
              id: qItem.queueId,
              entityType: "session",
              entityId: qItem.entityId,
              message: `Session on ${remoteSess.workoutDate} was updated on another device while offline.`,
              localUpdatedAt: qItem.updatedAt,
              remoteUpdatedAt: remoteSess.updatedAt,
            });
            continue;
          }
        }
        if (qItem.entityType === "plan" && qItem.operation === "upsert") {
          const remotePlan = remotePlans.find((p) => p.id === qItem.entityId);
          if (remotePlan && remotePlan.updatedAt > qItem.updatedAt) {
            conflicts.push({
              id: qItem.queueId,
              entityType: "plan",
              entityId: qItem.entityId,
              message: `Workout plan "${remotePlan.name}" was edited on another device while offline.`,
              localUpdatedAt: qItem.updatedAt,
              remoteUpdatedAt: remotePlan.updatedAt,
            });
            continue;
          }
        }
        flushAllowedQueueIds.add(qItem.queueId);
      }

      // Only flush non-conflicting pending items automatically
      if (conflicts.length === 0) {
        const flushRes = await this.flushQueue(userId);
        if (flushRes.failed > 0) {
          return {
            snapshot: local,
            conflicts,
            pendingCount: flushRes.remaining,
            syncedNow: false,
            errorMessage: flushRes.lastError,
          };
        }
      }

      // Re-pull fresh cloud data after flushing if we pushed changes
      const [freshPlans, freshSessions, freshExercises, freshProfile] =
        pendingBeforePull.length > 0 && conflicts.length === 0
          ? await Promise.all([
              SupabaseRepository.fetchWorkoutPlans(userId),
              SupabaseRepository.fetchWorkoutSessions(userId),
              SupabaseRepository.fetchCustomExercises(userId),
              SupabaseRepository.fetchProfile(userId),
            ])
          : [remotePlans, remoteSessions, remoteExercises, remoteProfile];

      const hasPendingProfile = pendingBeforePull.some((q) => q.entityType === "profile");

      // Preserve any locally queued/conflicting or newer in-progress sessions & plans without dropping them
      const mergedSessionsMap = new Map<string, WorkoutSession>();
      for (const rs of freshSessions) mergedSessionsMap.set(rs.id, rs);
      for (const ls of local.sessions) {
        const remoteMatch = mergedSessionsMap.get(ls.id);
        if (
          pendingSessionIds.has(ls.id) ||
          conflicts.some((c) => c.entityId === ls.id) ||
          (ls.status === "in_progress" &&
            (!remoteMatch || ls.updatedAt > remoteMatch.updatedAt))
        ) {
          mergedSessionsMap.set(ls.id, ls);
        }
      }

      const mergedPlansMap = new Map<string, WorkoutPlan>();
      for (const rp of freshPlans) mergedPlansMap.set(rp.id, rp);
      for (const lp of local.plans) {
        if (pendingPlanIds.has(lp.id) || conflicts.some((c) => c.entityId === lp.id)) {
          mergedPlansMap.set(lp.id, lp);
        }
      }

      const mergedCustomMap = new Map<string, ExerciseRecord>();
      for (const re of freshExercises) mergedCustomMap.set(re.id, re);
      for (const le of local.customExercises) {
        if (!mergedCustomMap.has(le.id)) mergedCustomMap.set(le.id, le);
      }

      // Ensure verified user's profile row exists remotely if missing (e.g. account existed prior to trigger)
      let ensuredRemoteProfile = freshProfile;
      if (!ensuredRemoteProfile && local.profile && !hasPendingProfile) {
        await SupabaseRepository.upsertProfile(local.profile);
        ensuredRemoteProfile = await SupabaseRepository.fetchProfile(userId);
      }

      const mergedProfile =
        hasPendingProfile && conflicts.length > 0
          ? local.profile
          : (ensuredRemoteProfile ?? local.profile);

      const nextSnapshot: UserIndexedDbSnapshot = {
        userId,
        profile: mergedProfile,
        plans: Array.from(mergedPlansMap.values()),
        customExercises: Array.from(mergedCustomMap.values()),
        sessions: Array.from(mergedSessionsMap.values()).sort((a, b) =>
          b.workoutDate.localeCompare(a.workoutDate)
        ),
        activeSessionId:
          local.activeSessionId &&
          mergedSessionsMap.get(local.activeSessionId)?.status === "in_progress"
            ? local.activeSessionId
            : (Array.from(mergedSessionsMap.values()).find((s) => s.status === "in_progress")?.id ??
              null),
        lastSyncedAt: new Date().toISOString(),
      };

      await IndexedDbStore.saveUserSnapshot(nextSnapshot);
      const remainingQueue = await IndexedDbStore.getQueueForUser(userId);

      return {
        snapshot: nextSnapshot,
        conflicts,
        pendingCount: remainingQueue.length,
        syncedNow: remainingQueue.length === 0,
      };
    } catch (err: unknown) {
      console.error("[IronTrack Sync] Cloud pull/sync error:", err);
      const remainingQueue = await IndexedDbStore.getQueueForUser(userId);
      return {
        snapshot: local,
        conflicts: [],
        pendingCount: remainingQueue.length,
        syncedNow: false,
        errorMessage: formatSupabaseError(err, "Could not reach Supabase"),
      };
    }
  },
};
