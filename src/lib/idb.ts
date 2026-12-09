import {
  ExerciseRecord,
  MuscleGroupName,
  SyncQueueItem,
  UserProfile,
  WorkoutPlan,
  WorkoutSession,
} from "@/types/domain";
import {
  DEFAULT_EXERCISES,
  MUSCLE_CATEGORIES,
  MUSCLE_GROUPS,
  buildPlannedSets,
} from "@/data/exerciseLibrary";
import { generateUuid } from "@/lib/uuid";
import { toLocalDateString } from "@/lib/dateUtils";

const DB_NAME = "irontrack_idb_v2";
const DB_VERSION = 1;

export interface UserIndexedDbSnapshot {
  userId: string;
  profile: UserProfile | null;
  plans: WorkoutPlan[];
  customExercises: ExerciseRecord[];
  sessions: WorkoutSession[];
  activeSessionId: string | null;
  lastSyncedAt: string | null;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not supported in this browser."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("user_state")) {
        db.createObjectStore("user_state", { keyPath: "userId" });
      }
      if (!db.objectStoreNames.contains("sync_queue")) {
        const queueStore = db.createObjectStore("sync_queue", { keyPath: "queueId" });
        queueStore.createIndex("by_user", "userId", { unique: false });
      }
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
  });
}

async function withStore<T>(
  storeName: "user_state" | "sync_queue" | "meta",
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request error"));
    tx.oncomplete = () => db.close();
  });
}

export interface VerifiedOfflineAuthMarker {
  userId: string;
  email: string;
  displayName: string;
  emailConfirmedAt: string;
  lastAuthenticatedAt: string;
}

const VERIFIED_AUTH_META_KEY = "last_verified_auth_v2";

export const IndexedDbStore = {
  async getVerifiedOfflineAuth(): Promise<VerifiedOfflineAuthMarker | null> {
    return this.getMeta<VerifiedOfflineAuthMarker>(VERIFIED_AUTH_META_KEY);
  },

  async setVerifiedOfflineAuth(marker: VerifiedOfflineAuthMarker): Promise<void> {
    await this.setMeta<VerifiedOfflineAuthMarker>(VERIFIED_AUTH_META_KEY, marker);
  },

  async clearVerifiedOfflineAuth(): Promise<void> {
    try {
      await withStore("meta", "readwrite", (s) => s.delete(VERIFIED_AUTH_META_KEY));
    } catch {
      // Ignore if store unavailable
    }
  },

  async getUserSnapshot(userId: string): Promise<UserIndexedDbSnapshot> {
    try {
      const data = await withStore<UserIndexedDbSnapshot | undefined>(
        "user_state",
        "readonly",
        (s) => s.get(userId)
      );
      if (data) return data;
    } catch (err) {
      console.warn("IDB read failed, returning empty user snapshot", err);
    }

    return {
      userId,
      profile: null,
      plans: [],
      customExercises: [],
      sessions: [],
      activeSessionId: null,
      lastSyncedAt: null,
    };
  },

  async saveUserSnapshot(snapshot: UserIndexedDbSnapshot): Promise<void> {
    await withStore("user_state", "readwrite", (s) => s.put(snapshot));
  },

  async getQueueForUser(userId: string): Promise<SyncQueueItem[]> {
    try {
      const db = await openDatabase();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("sync_queue", "readonly");
        const index = tx.objectStore("sync_queue").index("by_user");
        const req = index.getAll(userId);
        req.onsuccess = () => {
          const items = (req.result as SyncQueueItem[]) || [];
          items.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
          resolve(items);
        };
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      });
    } catch {
      return [];
    }
  },

  async enqueueSync(item: SyncQueueItem): Promise<void> {
    // Deduplicate pending operations for same (userId, entityType, entityId) so queue stays compact
    const existing = await this.getQueueForUser(item.userId);
    const match = existing.find(
      (q) => q.entityType === item.entityType && q.entityId === item.entityId
    );
    const recordToSave: SyncQueueItem = match
      ? {
          ...item,
          queueId: match.queueId,
          retryCount: item.operation === match.operation ? match.retryCount : 0,
        }
      : item;
    await withStore("sync_queue", "readwrite", (s) => s.put(recordToSave));
  },

  async removeQueueItem(queueId: string): Promise<void> {
    await withStore("sync_queue", "readwrite", (s) => s.delete(queueId));
  },

  async removeQueueItemIfUnchanged(
    queueId: string,
    expectedUpdatedAt: string
  ): Promise<void> {
    const current = await withStore<SyncQueueItem | undefined>(
      "sync_queue",
      "readonly",
      (s) => s.get(queueId)
    );
    if (!current) return;
    if (current.updatedAt === expectedUpdatedAt) {
      await withStore("sync_queue", "readwrite", (s) => s.delete(queueId));
    }
  },

  async updateQueueError(queueId: string, lastError: string, retryCount: number): Promise<void> {
    const item = await withStore<SyncQueueItem | undefined>(
      "sync_queue",
      "readonly",
      (s) => s.get(queueId)
    );
    if (!item) return;
    await withStore("sync_queue", "readwrite", (s) =>
      s.put({ ...item, lastError, retryCount })
    );
  },

  async getMeta<T = unknown>(key: string): Promise<T | null> {
    try {
      const res = await withStore<{ key: string; value: T } | undefined>(
        "meta",
        "readonly",
        (s) => s.get(key)
      );
      return res?.value ?? null;
    } catch {
      return null;
    }
  },

  async setMeta<T = unknown>(key: string, value: T): Promise<void> {
    await withStore("meta", "readwrite", (s) => s.put({ key, value }));
  },
};

const SAMPLE_IDS = new Set([
  "hist-sess-1",
  "hist-sess-2",
  "hist-sess-3",
  "hist-sess-4",
  "hist-sess-5",
]);

function mapLegacyMuscle(name: string): MuscleGroupName {
  const lower = (name || "").toLowerCase();
  if (lower.includes("chest")) return "Chest";
  if (lower.includes("shoulder") || lower.includes("delt")) return "Shoulder";
  if (lower.includes("back") || lower.includes("lat") || lower.includes("trap")) return "Back";
  if (lower.includes("bicep")) return "Biceps";
  if (lower.includes("tricep")) return "Triceps";
  return "Legs";
}

/**
 * Safely preserves genuine user-created sessions or custom exercises from legacy LocalStorage
 * (if any exist) while explicitly discarding seeded sample records.
 */
export async function migrateLegacyUserRecordsIfAny(userId: string): Promise<{
  migratedSessions: WorkoutSession[];
  migratedCustomExercises: ExerciseRecord[];
}> {
  if (typeof window === "undefined") {
    return { migratedSessions: [], migratedCustomExercises: [] };
  }

  const metaKey = `legacy_migrated_v2_${userId}`;
  const alreadyChecked = await IndexedDbStore.getMeta<boolean>(metaKey);
  if (alreadyChecked) {
    return { migratedSessions: [], migratedCustomExercises: [] };
  }

  const migratedSessions: WorkoutSession[] = [];
  const migratedCustomExercises: ExerciseRecord[] = [];

  try {
    const rawExercises = localStorage.getItem("iron_gym_exercises_v1");
    if (rawExercises) {
      const parsed = JSON.parse(rawExercises) as Array<{
        id: string;
        name: string;
        category?: string;
        equipment?: string;
        isCustom?: boolean;
      }>;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && item.isCustom && item.name) {
            const muscle = mapLegacyMuscle(item.category || "Chest");
            const group = MUSCLE_GROUPS.find((m) => m.name === muscle)!;
            const firstCat = MUSCLE_CATEGORIES.find((c) => c.muscleGroupId === group.id)!;
            migratedCustomExercises.push({
              id: generateUuid(),
              categoryId: firstCat.id,
              muscleGroupId: group.id,
              muscleGroupName: group.name,
              categoryName: firstCat.name,
              name: item.name,
              ownerId: userId,
              isDefault: false,
              isBodyweight: item.equipment === "Bodyweight",
              createdAt: new Date().toISOString(),
            });
          }
        }
      }
    }

    const rawHistory = localStorage.getItem("iron_gym_history_v1");
    if (rawHistory) {
      const parsed = JSON.parse(rawHistory) as Array<{
        id: string;
        date?: string;
        status?: string;
        exercises?: Array<{
          exerciseName?: string;
          category?: string;
          isCompleted?: boolean;
          sets?: Array<{ weight?: number; isCompleted?: boolean }>;
        }>;
      }>;
      if (Array.isArray(parsed)) {
        for (const legacySess of parsed) {
          if (!legacySess || SAMPLE_IDS.has(legacySess.id)) continue;
          if (!Array.isArray(legacySess.exercises) || legacySess.exercises.length === 0) continue;

          const workoutDate = legacySess.date
            ? legacySess.date.split("T")[0]
            : toLocalDateString();

          const convertedExercises = legacySess.exercises.map((ex, idx) => {
            const matchedDefault = DEFAULT_EXERCISES.find(
              (d) => d.name.toLowerCase() === (ex.exerciseName || "").toLowerCase()
            );
            const setCount = (ex.sets?.length ?? 3) >= 4 ? 4 : 3;
            const builtSets = buildPlannedSets(
              setCount,
              ex.exerciseName || "Custom Exercise",
              matchedDefault?.id ?? null
            ).map((s, sIdx) => {
              const oldSet = ex.sets?.[sIdx];
              return {
                ...s,
                weightKg: oldSet?.weight ?? null,
                isCompleted: Boolean(oldSet?.isCompleted),
                completedAt: oldSet?.isCompleted ? new Date().toISOString() : null,
              };
            });

            return {
              id: generateUuid(),
              exerciseId: matchedDefault?.id ?? null,
              exerciseNameSnapshot: ex.exerciseName || "Exercise",
              muscleNameSnapshot: matchedDefault?.muscleGroupName ?? mapLegacyMuscle(ex.category || "Chest"),
              categoryNameSnapshot: matchedDefault?.categoryName ?? "General",
              isBodyweight: matchedDefault?.isBodyweight ?? false,
              exerciseOrder: idx + 1,
              plannedSetCount: setCount as 3 | 4,
              status: (ex.isCompleted ? "completed" : "pending") as "completed" | "pending",
              sets: builtSets,
            };
          });

          migratedSessions.push({
            id: generateUuid(),
            userId,
            planId: null,
            workoutDate,
            status: legacySess.status === "completed" ? "completed" : "abandoned",
            startedAt: legacySess.date || new Date().toISOString(),
            completedAt: legacySess.status === "completed" ? (legacySess.date || new Date().toISOString()) : null,
            updatedAt: new Date().toISOString(),
            exercises: convertedExercises,
          });
        }
      }
    }
  } catch (e) {
    console.warn("Legacy user data inspection skipped:", e);
  }

  await IndexedDbStore.setMeta(metaKey, true);
  return { migratedSessions, migratedCustomExercises };
}
