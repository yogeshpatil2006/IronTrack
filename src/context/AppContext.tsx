import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { User } from "@supabase/supabase-js";
import {
  DayOfWeek,
  ExerciseRecord,
  NavTab,
  SaveSyncBadgeState,
  SetCountOption,
  SplitType,
  SyncConflictNotice,
  UserProfile,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSessionExercise,
} from "@/types/domain";
import {
  DEFAULT_EXERCISES,
  MUSCLE_CATEGORIES,
  MUSCLE_GROUPS,
} from "@/data/exerciseLibrary";
import { createPlanFromSplit } from "@/data/splitTemplates";
import {
  IndexedDbStore,
  UserIndexedDbSnapshot,
  migrateLegacyUserRecordsIfAny,
} from "@/lib/idb";
import { SUPABASE_CONFIGURED, getSupabaseClient } from "@/lib/supabase";
import { isSupabaseUserEmailVerified } from "@/lib/validation";
import { getPreviousPerformanceForExercise } from "@/services/analyticsService";
import { buildPrefilledPlannedSets } from "@/lib/workoutHelpers";
import { SyncEngine } from "@/services/syncEngine";
import { toLocalDateString } from "@/lib/dateUtils";
import { generateUuid } from "@/lib/uuid";

const LEGACY_LOCAL_AUTH_KEY = "irontrack_local_auth_profile_v2";

interface AuthSessionInfo {
  userId: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  isOfflineCachedSession: boolean;
}

interface AppContextValue {
  // Navigation
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;

  // Auth & Verification
  isBooting: boolean;
  isSyncingInitial: boolean;
  authInfo: AuthSessionInfo | null;
  supabaseConfigured: boolean;
  isOnline: boolean;
  isRecoveryMode: boolean;
  pendingVerificationEmail: string | null;
  authBannerMessage: string | null;
  setPendingVerificationEmail: (email: string | null) => void;
  clearAuthBanner: () => void;
  clearRecoveryMode: () => void;
  signOut: () => Promise<void>;

  // Sync Status & Conflicts
  badgeState: SaveSyncBadgeState;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  syncError: string | null;
  conflicts: SyncConflictNotice[];
  resolveConflict: (conflictId: string, strategy: "keep_local" | "use_remote") => Promise<void>;
  triggerManualSync: () => Promise<void>;

  // Profile
  profile: UserProfile | null;
  pinnedPrExerciseIds: string[];
  updateProfileName: (displayName: string) => Promise<void>;
  togglePinnedPrExercise: (exerciseId: string) => Promise<void>;
  setPinnedPrExercises: (exerciseIds: string[]) => Promise<void>;

  // Exercise Library (exact 60 defaults + user custom)
  allExercises: ExerciseRecord[];
  customExercises: ExerciseRecord[];
  addCustomExercise: (params: {
    name: string;
    categoryId: string;
    isBodyweight: boolean;
  }) => Promise<ExerciseRecord>;
  updateCustomExercise: (
    id: string,
    updates: { name: string; categoryId: string; isBodyweight: boolean }
  ) => Promise<void>;
  deleteCustomExercise: (id: string) => Promise<void>;

  // Workout Plans
  plans: WorkoutPlan[];
  activePlan: WorkoutPlan | null;
  createPlan: (name: string, splitType: SplitType) => Promise<WorkoutPlan>;
  updatePlan: (plan: WorkoutPlan) => Promise<void>;
  activatePlan: (planId: string) => Promise<void>;
  deletePlan: (planId: string) => Promise<void>;

  // Sessions & Live Tracking
  sessions: WorkoutSession[];
  activeSession: WorkoutSession | null;
  startWorkoutSession: (params: {
    selectedExercises: ExerciseRecord[];
    workoutDate?: string;
    dayOfWeek?: DayOfWeek;
    planId?: string | null;
    planNameSnapshot?: string;
  }) => Promise<WorkoutSession>;
  updateSetWeight: (
    sessionExerciseId: string,
    setNumber: number,
    weightKg: number | null
  ) => Promise<void>;
  toggleSetCompleted: (sessionExerciseId: string, setNumber: number) => Promise<void>;
  completeSetWithWeight: (
    sessionExerciseId: string,
    setNumber: number,
    weightKg: number | null
  ) => Promise<void>;
  changeExerciseSetCount: (
    sessionExerciseId: string,
    newCount: SetCountOption
  ) => Promise<void>;
  setSessionExerciseStatus: (
    sessionExerciseId: string,
    status: WorkoutSessionExercise["status"]
  ) => Promise<void>;
  addExerciseToActiveSession: (exercise: ExerciseRecord) => Promise<void>;
  replaceActiveSessionExercise: (
    sessionExerciseId: string,
    replacement: ExerciseRecord
  ) => Promise<void>;
  completeActiveWorkout: () => Promise<WorkoutSession | null>;
  discardActiveWorkout: () => Promise<void>;

  // Historical CRUD
  updateHistoricalSetWeight: (
    sessionId: string,
    sessionExerciseId: string,
    setNumber: number,
    weightKg: number | null
  ) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function extractDisplayNameFromSupabaseUser(user: User): string {
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const fromMeta =
    (typeof meta?.display_name === "string" && meta.display_name) ||
    (typeof meta?.full_name === "string" && meta.full_name) ||
    (typeof meta?.name === "string" && meta.name);
  if (fromMeta) return fromMeta;
  return user.email?.split("@")[0] || "Athlete";
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [isBooting, setIsBooting] = useState(true);
  const [isSyncingInitial, setIsSyncingInitial] = useState(false);
  const [authInfo, setAuthInfo] = useState<AuthSessionInfo | null>(null);
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [authBannerMessage, setAuthBannerMessage] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  // Domain State
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [customExercises, setCustomExercises] = useState<ExerciseRecord[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  // Sync UI State (never claim "synced" before cloud sync actually completes)
  const [badgeState, setBadgeState] = useState<SaveSyncBadgeState>(
    typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "saved"
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<SyncConflictNotice[]>([]);

  const flushTimerRef = useRef<number | null>(null);
  const persistChainRef = useRef<Promise<void>>(Promise.resolve());
  const lastAutoSyncRef = useRef<number>(0);
  const snapshotRef = useRef<UserIndexedDbSnapshot | null>(null);
  const hydratePromiseRef = useRef<Map<string, Promise<void>>>(new Map());
  const isRecoveryModeRef = useRef(isRecoveryMode);
  isRecoveryModeRef.current = isRecoveryMode;

  const persistSnapshotToState = useCallback((snap: UserIndexedDbSnapshot) => {
    snapshotRef.current = snap;
    setProfile(snap.profile);
    setPlans(snap.plans);
    setCustomExercises(snap.customExercises);
    setSessions(snap.sessions);
    setActiveSessionId(snap.activeSessionId);
    setLastSyncedAt(snap.lastSyncedAt);
  }, []);

  const resetInMemoryWorkspace = useCallback(() => {
    setAuthInfo(null);
    snapshotRef.current = null;
    setProfile(null);
    setPlans([]);
    setCustomExercises([]);
    setSessions([]);
    setActiveSessionId(null);
    setPendingSyncCount(0);
    setConflicts([]);
    setActiveTab("overview");
  }, []);

  const hydrateUserWorkspace = useCallback(
    async (info: AuthSessionInfo) => {
      if (!info.emailVerified) return;
      const inFlight = hydratePromiseRef.current.get(info.userId);
      if (inFlight) return inFlight;

      const task = (async () => {
        setIsSyncingInitial(true);
        const userId = info.userId;

        try {
          // 1. Read strictly user-isolated IndexedDB cache for offline-first boot
          let snap = await IndexedDbStore.getUserSnapshot(userId);
          const now = new Date().toISOString();

          if (!snap.profile) {
            snap.profile = {
              id: userId,
              displayName: info.displayName,
              email: info.email,
              pinnedPrExerciseIds: [],
              createdAt: now,
              updatedAt: now,
            };
          }

          // 2. Preserve any genuine non-sample legacy records for this verified account
          const legacy = await migrateLegacyUserRecordsIfAny(userId);
          if (legacy.migratedCustomExercises.length > 0) {
            const existingIds = new Set(snap.customExercises.map((e) => e.id));
            for (const ex of legacy.migratedCustomExercises) {
              if (!existingIds.has(ex.id)) {
                snap.customExercises.push(ex);
                await IndexedDbStore.enqueueSync({
                  queueId: generateUuid(),
                  userId,
                  entityType: "exercise",
                  entityId: ex.id,
                  operation: "upsert",
                  payload: ex,
                  updatedAt: now,
                  retryCount: 0,
                });
              }
            }
          }
          if (legacy.migratedSessions.length > 0) {
            const existingIds = new Set(snap.sessions.map((s) => s.id));
            for (const sess of legacy.migratedSessions) {
              if (!existingIds.has(sess.id)) {
                snap.sessions.unshift(sess);
                await IndexedDbStore.enqueueSync({
                  queueId: generateUuid(),
                  userId,
                  entityType: "session",
                  entityId: sess.id,
                  operation: "upsert",
                  payload: sess,
                  updatedAt: now,
                  retryCount: 0,
                });
              }
            }
          }

          await IndexedDbStore.saveUserSnapshot(snap);
          persistSnapshotToState(snap);

          // 3. Synchronize with Supabase if online & actively verified cloud session exists
          if (SUPABASE_CONFIGURED && navigator.onLine && !info.isOfflineCachedSession) {
            let syncRes = await SyncEngine.syncWithCloud(userId);
            snap = syncRes.snapshot;

            // Ensure profile row exists in Supabase even if trigger row wasn't created or failed earlier
            if (!snap.profile) {
              const fallbackProfile: UserProfile = {
                id: userId,
                displayName: info.displayName,
                email: info.email,
                pinnedPrExerciseIds: [],
                createdAt: now,
                updatedAt: now,
              };
              snap = { ...snap, profile: fallbackProfile };
              await IndexedDbStore.saveUserSnapshot(snap);
              await IndexedDbStore.enqueueSync({
                queueId: generateUuid(),
                userId,
                entityType: "profile",
                entityId: userId,
                operation: "upsert",
                payload: fallbackProfile,
                updatedAt: now,
                retryCount: 0,
              });
            }

            if (snap.plans.length === 0) {
              const defaultPlan = createPlanFromSplit(
                userId,
                "Double Muscle Split",
                "Double Muscle Split",
                true
              );
              snap = { ...snap, plans: [defaultPlan] };
              await IndexedDbStore.saveUserSnapshot(snap);
              await IndexedDbStore.enqueueSync({
                queueId: generateUuid(),
                userId,
                entityType: "plan",
                entityId: defaultPlan.id,
                operation: "upsert",
                payload: defaultPlan,
                updatedAt: defaultPlan.updatedAt,
                retryCount: 0,
              });
            }

            // Flush any queued profile / default plan items created during initial hydration
            const pendingBeforeFlush = await IndexedDbStore.getQueueForUser(userId);
            if (!syncRes.errorMessage && pendingBeforeFlush.length > 0 && syncRes.conflicts.length === 0) {
              const flushRes = await SyncEngine.flushQueue(userId);
              if (flushRes.failed > 0 && flushRes.lastError) {
                syncRes = {
                  ...syncRes,
                  pendingCount: flushRes.remaining,
                  errorMessage: flushRes.lastError,
                };
              }
            }

            persistSnapshotToState(snap);
            const q = await IndexedDbStore.getQueueForUser(userId);
            setPendingSyncCount(q.length);
            setConflicts(syncRes.conflicts);

            if (syncRes.errorMessage) {
              setSyncError(syncRes.errorMessage);
              setBadgeState(navigator.onLine ? "sync_failed" : "offline");
            } else if (q.length > 0 || !syncRes.syncedNow) {
              setSyncError(null);
              setBadgeState(navigator.onLine ? "sync_pending" : "offline");
            } else {
              setSyncError(null);
              setBadgeState("synced");
            }
          } else {
            // Offline mode strictly for previously authenticated & verified user
            if (snap.plans.length === 0) {
              const defaultPlan = createPlanFromSplit(
                userId,
                "Double Muscle Split",
                "Double Muscle Split",
                true
              );
              snap = { ...snap, plans: [defaultPlan] };
              await IndexedDbStore.saveUserSnapshot(snap);
              persistSnapshotToState(snap);
            }
            const q = await IndexedDbStore.getQueueForUser(userId);
            setPendingSyncCount(q.length);
            setBadgeState(navigator.onLine ? (q.length > 0 ? "sync_pending" : "saved") : "offline");
          }
        } finally {
          setIsSyncingInitial(false);
        }
      })();

      hydratePromiseRef.current.set(info.userId, task);
      try {
        await task;
      } finally {
        hydratePromiseRef.current.delete(info.userId);
      }
    },
    [persistSnapshotToState]
  );

  // Enforce verified Supabase Auth on boot + allow offline resume ONLY for previously authenticated verified accounts
  useEffect(() => {
    let mounted = true;
    // Remove any unauthenticated local guest bypass marker if one existed previously
    try {
      localStorage.removeItem(LEGACY_LOCAL_AUTH_KEY);
    } catch {
      // Ignore storage access errors
    }

    // Parse Supabase auth callback error or recovery hash/query if returning from email link
    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const urlErr =
        searchParams.get("error_description") || hashParams.get("error_description");
      const urlType = searchParams.get("type") || hashParams.get("type");
      if (urlErr) {
        setAuthBannerMessage(urlErr);
      } else if (urlType === "recovery") {
        setIsRecoveryMode(true);
      }
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      resetInMemoryWorkspace();
      setIsBooting(false);
      return;
    }

    const handleVerifiedSession = async (user: User, eventType?: string) => {
      if (!isSupabaseUserEmailVerified(user)) {
        // Strict guard: block unverified users from accessing the app
        setPendingVerificationEmail(user.email || null);
        await IndexedDbStore.clearVerifiedOfflineAuth();
        await supabase.auth.signOut();
        if (mounted) {
          resetInMemoryWorkspace();
          setIsBooting(false);
        }
        return;
      }

      const info: AuthSessionInfo = {
        userId: user.id,
        email: user.email || "",
        displayName: extractDisplayNameFromSupabaseUser(user),
        emailVerified: true,
        isOfflineCachedSession: false,
      };

      await IndexedDbStore.setVerifiedOfflineAuth({
        userId: info.userId,
        email: info.email,
        displayName: info.displayName,
        emailConfirmedAt: user.email_confirmed_at || new Date().toISOString(),
        lastAuthenticatedAt: new Date().toISOString(),
      });

      if (!mounted) return;
      setPendingVerificationEmail(null);
      if (eventType === "USER_UPDATED" && isRecoveryModeRef.current) {
        setIsRecoveryMode(false);
      }
      setAuthInfo(info);
      await hydrateUserWorkspace(info);
      if (mounted) setIsBooting(false);
    };

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        const user = data.session?.user;
        if (user) {
          await handleVerifiedSession(user);
          return;
        }

        // If offline with zero connection, allow ONLY previously authenticated & verified session cached on this device
        if (!navigator.onLine) {
          const cachedVerified = await IndexedDbStore.getVerifiedOfflineAuth();
          if (cachedVerified && cachedVerified.userId && cachedVerified.emailConfirmedAt) {
            const offlineInfo: AuthSessionInfo = {
              userId: cachedVerified.userId,
              email: cachedVerified.email,
              displayName: cachedVerified.displayName,
              emailVerified: true,
              isOfflineCachedSession: true,
            };
            if (!mounted) return;
            setAuthInfo(offlineInfo);
            await hydrateUserWorkspace(offlineInfo);
            if (mounted) setIsBooting(false);
            return;
          }
        }

        resetInMemoryWorkspace();
        if (mounted) setIsBooting(false);
      })
      .catch(async () => {
        if (!mounted) return;
        if (!navigator.onLine) {
          const cachedVerified = await IndexedDbStore.getVerifiedOfflineAuth();
          if (cachedVerified && cachedVerified.userId && cachedVerified.emailConfirmedAt) {
            const offlineInfo: AuthSessionInfo = {
              userId: cachedVerified.userId,
              email: cachedVerified.email,
              displayName: cachedVerified.displayName,
              emailVerified: true,
              isOfflineCachedSession: true,
            };
            setAuthInfo(offlineInfo);
            await hydrateUserWorkspace(offlineInfo);
            if (mounted) setIsBooting(false);
            return;
          }
        }
        resetInMemoryWorkspace();
        setIsBooting(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;

      if (event === "PASSWORD_RECOVERY") {
        setIsRecoveryMode(true);
      }

      if (session?.user) {
        await handleVerifiedSession(session.user, event);
      } else if (event === "SIGNED_OUT") {
        await IndexedDbStore.clearVerifiedOfflineAuth();
        resetInMemoryWorkspace();
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [hydrateUserWorkspace, resetInMemoryWorkspace]);

  // Queue + flush helper called on every user mutation
  const saveAndQueue = useCallback(
    async (
      nextSnap: UserIndexedDbSnapshot,
      queueEntries: Array<{
        entityType: "profile" | "plan" | "exercise" | "session";
        entityId: string;
        operation: "upsert" | "delete";
        payload: unknown;
      }>,
      options?: { immediate?: boolean }
    ) => {
      if (!authInfo || !authInfo.emailVerified) return;
      setBadgeState("saving");
      const now = new Date().toISOString();

      // Update synchronous snapshot ref & React state immediately so fast edits/Enter keystrokes never race
      persistSnapshotToState(nextSnap);

      const persistWork = async () => {
        await IndexedDbStore.saveUserSnapshot(nextSnap);
        if (!SUPABASE_CONFIGURED) return;
        for (const entry of queueEntries) {
          await IndexedDbStore.enqueueSync({
            queueId: generateUuid(),
            userId: authInfo.userId,
            entityType: entry.entityType,
            entityId: entry.entityId,
            operation: entry.operation,
            payload: entry.payload,
            updatedAt: now,
            retryCount: 0,
          });
        }
      };

      const chained = persistChainRef.current.then(persistWork, persistWork);
      persistChainRef.current = chained;
      await chained;

      if (!SUPABASE_CONFIGURED) {
        setBadgeState("offline");
        return;
      }

      const qAfterEnqueue = await IndexedDbStore.getQueueForUser(authInfo.userId);
      setPendingSyncCount(qAfterEnqueue.length);

      if (!navigator.onLine) {
        setBadgeState("offline");
        return;
      }

      setBadgeState("sync_pending");

      const runFlush = async () => {
        const res = await SyncEngine.flushQueue(authInfo.userId);
        setPendingSyncCount(res.remaining);
        if (res.failed > 0) {
          setSyncError(res.lastError ?? "Sync failed");
          setBadgeState(navigator.onLine ? "sync_failed" : "offline");
        } else if (!navigator.onLine) {
          setBadgeState("offline");
        } else if (res.remaining === 0) {
          setSyncError(null);
          const syncedAt = new Date().toISOString();
          setLastSyncedAt(syncedAt);
          if (snapshotRef.current) {
            const updated = { ...snapshotRef.current, lastSyncedAt: syncedAt };
            await IndexedDbStore.saveUserSnapshot(updated);
            snapshotRef.current = updated;
          }
          setBadgeState("synced");
        } else {
          setBadgeState("sync_pending");
        }
      };

      if (flushTimerRef.current) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }

      if (options?.immediate) {
        await runFlush();
        return;
      }

      flushTimerRef.current = window.setTimeout(runFlush, 350);
    },
    [authInfo, persistSnapshotToState]
  );

  const triggerManualSync = useCallback(async () => {
    if (!authInfo || !authInfo.emailVerified || !SUPABASE_CONFIGURED) return;
    if (!navigator.onLine) {
      setBadgeState("offline");
      return;
    }

    // Re-validate real cloud session when reconnecting without wiping local cache on temporary network drops
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.auth.getUser();
      const errStatus =
        error && typeof error === "object" && "status" in error
          ? Number((error as { status?: number }).status)
          : undefined;
      const errMsg = error?.message?.toLowerCase() || "";
      const isNetworkFailure =
        Boolean(error) &&
        !errStatus &&
        (error?.name === "AuthRetryableFetchError" ||
          errMsg.includes("fetch") ||
          errMsg.includes("network") ||
          errMsg.includes("timeout"));

      if (isNetworkFailure) {
        setBadgeState("offline");
        return;
      }

      if (error || !data.user || !isSupabaseUserEmailVerified(data.user)) {
        // Clear offline workspace only when the auth server explicitly rejects the session
        if (
          errStatus === 401 ||
          errStatus === 403 ||
          errMsg.includes("jwt") ||
          (!error && !data.user)
        ) {
          await IndexedDbStore.clearVerifiedOfflineAuth();
          setAuthBannerMessage(
            "Your cloud session expired while offline. Sign in again to sync your saved local workouts."
          );
          resetInMemoryWorkspace();
          return;
        }
        setBadgeState(navigator.onLine ? "sync_failed" : "offline");
        return;
      } else if (authInfo.isOfflineCachedSession) {
        setAuthInfo({ ...authInfo, isOfflineCachedSession: false });
      }
    }

    setBadgeState("sync_pending");
    const res = await SyncEngine.syncWithCloud(authInfo.userId);
    persistSnapshotToState(res.snapshot);
    setPendingSyncCount(res.pendingCount);
    setConflicts(res.conflicts);
    if (res.errorMessage) {
      setSyncError(res.errorMessage);
      setBadgeState("sync_failed");
    } else if (res.pendingCount > 0 || !res.syncedNow) {
      setBadgeState(navigator.onLine ? "sync_pending" : "offline");
    } else {
      setSyncError(null);
      setBadgeState("synced");
    }
  }, [authInfo, persistSnapshotToState, resetInMemoryWorkspace]);

  // Cross-device refresh on online, focus, visibilitychange, and background flush on phone lock / app switch
  useEffect(() => {
    const flushPendingBeforeBackground = () => {
      if (
        flushTimerRef.current !== null &&
        authInfo?.emailVerified &&
        navigator.onLine &&
        SUPABASE_CONFIGURED
      ) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
        void SyncEngine.flushQueue(authInfo.userId).then((res) => {
          setPendingSyncCount(res.remaining);
          if (res.failed > 0) {
            setSyncError(res.lastError ?? "Sync failed");
            setBadgeState(navigator.onLine ? "sync_failed" : "offline");
          } else if (res.remaining === 0 && navigator.onLine) {
            setSyncError(null);
            setBadgeState("synced");
          }
        });
      }
    };

    const triggerThrottledResumeSync = () => {
      if (!navigator.onLine || !authInfo?.emailVerified) return;
      const now = Date.now();
      if (now - lastAutoSyncRef.current < 2000) return;
      lastAutoSyncRef.current = now;
      void triggerManualSync();
    };

    const handleOnline = () => {
      setIsOnline(true);
      if (authInfo?.emailVerified) {
        lastAutoSyncRef.current = Date.now();
        void triggerManualSync();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setBadgeState("offline");
    };
    const handleFocus = () => {
      triggerThrottledResumeSync();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushPendingBeforeBackground();
      } else if (document.visibilityState === "visible") {
        triggerThrottledResumeSync();
      }
    };
    const handlePageHide = () => {
      flushPendingBeforeBackground();
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [authInfo, triggerManualSync]);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    await IndexedDbStore.clearVerifiedOfflineAuth();
    if (supabase) {
      await supabase.auth.signOut();
    }
    resetInMemoryWorkspace();
  }, [resetInMemoryWorkspace]);

  const allExercises = useMemo(
    () => [...DEFAULT_EXERCISES, ...customExercises],
    [customExercises]
  );

  const activePlan = useMemo(
    () => plans.find((p) => p.isActive) ?? plans[0] ?? null,
    [plans]
  );

  const activeSession = useMemo(
    () =>
      sessions.find((s) => s.id === activeSessionId && s.status === "in_progress") ??
      sessions.find((s) => s.status === "in_progress") ??
      null,
    [sessions, activeSessionId]
  );

  const currentSnap = useCallback((): UserIndexedDbSnapshot => {
    if (snapshotRef.current) return snapshotRef.current;
    return {
      userId: authInfo?.userId || "",
      profile,
      plans,
      customExercises,
      sessions,
      activeSessionId,
      lastSyncedAt,
    };
  }, [authInfo, profile, plans, customExercises, sessions, activeSessionId, lastSyncedAt]);

  // --- Profile & PR Preferences ---
  const updateProfileName = useCallback(
    async (displayName: string) => {
      if (!authInfo) return;
      const now = new Date().toISOString();
      const base = currentSnap();
      const updatedProfile: UserProfile = {
        id: authInfo.userId,
        displayName: displayName.trim() || "Athlete",
        email: authInfo.email,
        pinnedPrExerciseIds: base.profile?.pinnedPrExerciseIds ?? [],
        createdAt: base.profile?.createdAt ?? now,
        updatedAt: now,
      };
      await saveAndQueue(
        { ...base, profile: updatedProfile },
        [{ entityType: "profile", entityId: authInfo.userId, operation: "upsert", payload: updatedProfile }]
      );
    },
    [authInfo, currentSnap, saveAndQueue]
  );

  const setPinnedPrExercises = useCallback(
    async (exerciseIds: string[]) => {
      if (!authInfo) return;
      const now = new Date().toISOString();
      const base = currentSnap();
      const uniqueIds = Array.from(new Set(exerciseIds));
      const updatedProfile: UserProfile = {
        id: authInfo.userId,
        displayName: base.profile?.displayName || authInfo.displayName || "Athlete",
        email: authInfo.email,
        pinnedPrExerciseIds: uniqueIds,
        createdAt: base.profile?.createdAt ?? now,
        updatedAt: now,
      };
      await saveAndQueue(
        { ...base, profile: updatedProfile },
        [{ entityType: "profile", entityId: authInfo.userId, operation: "upsert", payload: updatedProfile }]
      );
    },
    [authInfo, currentSnap, saveAndQueue]
  );

  const togglePinnedPrExercise = useCallback(
    async (exerciseId: string) => {
      const base = currentSnap();
      const currentList = base.profile?.pinnedPrExerciseIds ?? [];
      const exists = currentList.includes(exerciseId);
      const nextList = exists
        ? currentList.filter((id) => id !== exerciseId)
        : [...currentList, exerciseId];
      await setPinnedPrExercises(nextList);
    },
    [currentSnap, setPinnedPrExercises]
  );

  // --- Custom Exercises ---
  const addCustomExercise = useCallback(
    async (params: { name: string; categoryId: string; isBodyweight: boolean }) => {
      if (!authInfo) throw new Error("Authentication required");
      const cat = MUSCLE_CATEGORIES.find((c) => c.id === params.categoryId);
      if (!cat) throw new Error("Invalid exercise category");
      const grp = MUSCLE_GROUPS.find((g) => g.id === cat.muscleGroupId)!;

      const created: ExerciseRecord = {
        id: generateUuid(),
        categoryId: cat.id,
        muscleGroupId: grp.id,
        muscleGroupName: grp.name,
        categoryName: cat.name,
        name: params.name.trim(),
        ownerId: authInfo.userId,
        isDefault: false,
        isBodyweight: params.isBodyweight,
        createdAt: new Date().toISOString(),
      };

      const base = currentSnap();
      await saveAndQueue(
        { ...base, customExercises: [...base.customExercises, created] },
        [{ entityType: "exercise", entityId: created.id, operation: "upsert", payload: created }]
      );
      return created;
    },
    [authInfo, currentSnap, saveAndQueue]
  );

  const updateCustomExercise = useCallback(
    async (
      id: string,
      updates: { name: string; categoryId: string; isBodyweight: boolean }
    ) => {
      const cat = MUSCLE_CATEGORIES.find((c) => c.id === updates.categoryId);
      if (!cat) throw new Error("Invalid category");
      const grp = MUSCLE_GROUPS.find((g) => g.id === cat.muscleGroupId)!;

      const base = currentSnap();
      let updatedEx: ExerciseRecord | null = null;
      const nextList = base.customExercises.map((ex) => {
        if (ex.id !== id) return ex;
        updatedEx = {
          ...ex,
          name: updates.name.trim(),
          categoryId: cat.id,
          muscleGroupId: grp.id,
          muscleGroupName: grp.name,
          categoryName: cat.name,
          isBodyweight: updates.isBodyweight,
        };
        return updatedEx;
      });
      if (!updatedEx) return;
      await saveAndQueue(
        { ...base, customExercises: nextList },
        [{ entityType: "exercise", entityId: id, operation: "upsert", payload: updatedEx }]
      );
    },
    [currentSnap, saveAndQueue]
  );

  const deleteCustomExercise = useCallback(
    async (id: string) => {
      const base = currentSnap();
      const target = base.customExercises.find((e) => e.id === id);
      if (!target || target.isDefault) return;
      const nextList = base.customExercises.filter((e) => e.id !== id);
      await saveAndQueue(
        { ...base, customExercises: nextList },
        [{ entityType: "exercise", entityId: id, operation: "delete", payload: { id } }]
      );
    },
    [currentSnap, saveAndQueue]
  );

  // --- Workout Plans ---
  const createPlan = useCallback(
    async (name: string, splitType: SplitType) => {
      if (!authInfo) throw new Error("Authentication required");
      const base = currentSnap();
      const created = createPlanFromSplit(
        authInfo.userId,
        splitType,
        name,
        base.plans.length === 0
      );
      await saveAndQueue(
        { ...base, plans: [...base.plans, created] },
        [{ entityType: "plan", entityId: created.id, operation: "upsert", payload: created }]
      );
      return created;
    },
    [authInfo, currentSnap, saveAndQueue]
  );

  const updatePlan = useCallback(
    async (plan: WorkoutPlan) => {
      const base = currentSnap();
      const now = new Date().toISOString();
      const stamped: WorkoutPlan = { ...plan, updatedAt: now };
      const nextPlans = base.plans.map((p) => (p.id === plan.id ? stamped : p));
      await saveAndQueue(
        { ...base, plans: nextPlans },
        [{ entityType: "plan", entityId: stamped.id, operation: "upsert", payload: stamped }]
      );
    },
    [currentSnap, saveAndQueue]
  );

  const activatePlan = useCallback(
    async (planId: string) => {
      const base = currentSnap();
      const now = new Date().toISOString();
      const queueEntries: Array<{
        entityType: "plan";
        entityId: string;
        operation: "upsert";
        payload: WorkoutPlan;
      }> = [];

      const nextPlans = base.plans.map((p) => {
        const shouldBeActive = p.id === planId;
        if (p.isActive !== shouldBeActive) {
          const updated = { ...p, isActive: shouldBeActive, updatedAt: now };
          queueEntries.push({
            entityType: "plan",
            entityId: updated.id,
            operation: "upsert",
            payload: updated,
          });
          return updated;
        }
        return p;
      });

      queueEntries.sort((a, b) => Number(a.payload.isActive) - Number(b.payload.isActive));
      await saveAndQueue({ ...base, plans: nextPlans }, queueEntries);
    },
    [currentSnap, saveAndQueue]
  );

  const deletePlan = useCallback(
    async (planId: string) => {
      const base = currentSnap();
      if (base.plans.length <= 1) return;
      const filtered = base.plans.filter((p) => p.id !== planId);
      const queueEntries: Array<{
        entityType: "plan";
        entityId: string;
        operation: "upsert" | "delete";
        payload: unknown;
      }> = [{ entityType: "plan", entityId: planId, operation: "delete", payload: { id: planId } }];

      if (!filtered.some((p) => p.isActive) && filtered.length > 0) {
        filtered[0] = { ...filtered[0], isActive: true, updatedAt: new Date().toISOString() };
        queueEntries.push({
          entityType: "plan",
          entityId: filtered[0].id,
          operation: "upsert",
          payload: filtered[0],
        });
      }

      await saveAndQueue({ ...base, plans: filtered }, queueEntries);
    },
    [currentSnap, saveAndQueue]
  );

  // --- Live Workout Session ---
  const startWorkoutSession = useCallback(
    async (params: {
      selectedExercises: ExerciseRecord[];
      workoutDate?: string;
      dayOfWeek?: DayOfWeek;
      planId?: string | null;
      planNameSnapshot?: string;
    }) => {
      if (!authInfo) throw new Error("Authentication required");
      const now = new Date().toISOString();
      const sessionId = generateUuid();
      const workoutDate = params.workoutDate || toLocalDateString();
      const base = currentSnap();

      const sessionExercises: WorkoutSessionExercise[] = params.selectedExercises.map(
        (ex, index) => {
          const prevPerf = getPreviousPerformanceForExercise(
            base.sessions,
            ex.id,
            ex.name
          );
          return {
            id: generateUuid(),
            exerciseId: ex.id,
            exerciseNameSnapshot: ex.name,
            muscleNameSnapshot: ex.muscleGroupName,
            categoryNameSnapshot: ex.categoryName,
            isBodyweight: ex.isBodyweight,
            exerciseOrder: index + 1,
            plannedSetCount: 3,
            status: index === 0 ? "in_progress" : "pending",
            sets: buildPrefilledPlannedSets(3, ex.name, ex.id, prevPerf),
          };
        }
      );

      const newSession: WorkoutSession = {
        id: sessionId,
        userId: authInfo.userId,
        planId: params.planId ?? activePlan?.id ?? null,
        planNameSnapshot: params.planNameSnapshot ?? activePlan?.name,
        dayOfWeek: params.dayOfWeek,
        workoutDate,
        status: "in_progress",
        startedAt: now,
        completedAt: null,
        updatedAt: now,
        exercises: sessionExercises,
      };

      await saveAndQueue(
        {
          ...base,
          sessions: [newSession, ...base.sessions],
          activeSessionId: newSession.id,
        },
        [{ entityType: "session", entityId: newSession.id, operation: "upsert", payload: newSession }]
      );

      return newSession;
    },
    [authInfo, activePlan, currentSnap, saveAndQueue]
  );

  const mutateActiveSession = useCallback(
    async (
      updater: (session: WorkoutSession, allSessions: WorkoutSession[]) => WorkoutSession
    ) => {
      const base = currentSnap();
      const targetId =
        base.activeSessionId ||
        base.sessions.find((s) => s.status === "in_progress")?.id;
      if (!targetId) return;

      const existing = base.sessions.find((s) => s.id === targetId);
      if (!existing) return;

      const now = new Date().toISOString();
      const updatedSession: WorkoutSession = {
        ...updater(existing, base.sessions),
        updatedAt: now,
      };
      const nextSessions = base.sessions.map((s) =>
        s.id === targetId ? updatedSession : s
      );

      await saveAndQueue(
        { ...base, sessions: nextSessions, activeSessionId: updatedSession.id },
        [
          {
            entityType: "session",
            entityId: updatedSession.id,
            operation: "upsert",
            payload: updatedSession,
          },
        ]
      );
    },
    [currentSnap, saveAndQueue]
  );

  const updateSetWeight = useCallback(
    async (sessionExerciseId: string, setNumber: number, weightKg: number | null) => {
      const now = new Date().toISOString();
      await mutateActiveSession((sess) => ({
        ...sess,
        exercises: sess.exercises.map((ex) => {
          if (ex.id !== sessionExerciseId) return ex;
          return {
            ...ex,
            sets: ex.sets.map((s) =>
              s.setNumber === setNumber ? { ...s, weightKg, updatedAt: now } : s
            ),
          };
        }),
      }));
    },
    [mutateActiveSession]
  );

  const toggleSetCompleted = useCallback(
    async (sessionExerciseId: string, setNumber: number) => {
      const now = new Date().toISOString();
      await mutateActiveSession((sess) => ({
        ...sess,
        exercises: sess.exercises.map((ex) => {
          if (ex.id !== sessionExerciseId) return ex;
          const nextSets = ex.sets.map((s) => {
            if (s.setNumber !== setNumber) return s;
            const nextDone = !s.isCompleted;
            return {
              ...s,
              isCompleted: nextDone,
              completedAt: nextDone ? now : null,
              updatedAt: now,
            };
          });
          const allDone = nextSets.every((s) => s.isCompleted);
          const anyDone = nextSets.some((s) => s.isCompleted);
          return {
            ...ex,
            status: allDone ? "completed" : anyDone ? "in_progress" : "pending",
            sets: nextSets,
          };
        }),
      }));
    },
    [mutateActiveSession]
  );

  const completeSetWithWeight = useCallback(
    async (
      sessionExerciseId: string,
      setNumber: number,
      weightKg: number | null
    ) => {
      const now = new Date().toISOString();
      await mutateActiveSession((sess) => ({
        ...sess,
        exercises: sess.exercises.map((ex) => {
          if (ex.id !== sessionExerciseId) return ex;
          const nextSets = ex.sets.map((s) => {
            if (s.setNumber !== setNumber) return s;
            return {
              ...s,
              weightKg,
              isCompleted: true,
              completedAt: s.isCompleted && s.completedAt ? s.completedAt : now,
              updatedAt: now,
            };
          });
          const allDone = nextSets.every((s) => s.isCompleted);
          return {
            ...ex,
            status: allDone ? "completed" : "in_progress",
            sets: nextSets,
          };
        }),
      }));
    },
    [mutateActiveSession]
  );

  const changeExerciseSetCount = useCallback(
    async (sessionExerciseId: string, newCount: SetCountOption) => {
      await mutateActiveSession((sess, allSessions) => ({
        ...sess,
        exercises: sess.exercises.map((ex) => {
          if (ex.id !== sessionExerciseId) return ex;
          const prevPerf =
            newCount === 4
              ? getPreviousPerformanceForExercise(
                  allSessions,
                  ex.exerciseId,
                  ex.exerciseNameSnapshot,
                  sess.id
                )
              : null;
          const rebuilt = buildPrefilledPlannedSets(
            newCount,
            ex.exerciseNameSnapshot,
            ex.exerciseId,
            prevPerf,
            ex.sets
          );
          const allDone = rebuilt.every((s) => s.isCompleted);
          const anyDone = rebuilt.some((s) => s.isCompleted);
          return {
            ...ex,
            plannedSetCount: newCount,
            status:
              ex.status === "skipped"
                ? "skipped"
                : allDone
                  ? "completed"
                  : anyDone
                    ? "in_progress"
                    : "pending",
            sets: rebuilt,
          };
        }),
      }));
    },
    [mutateActiveSession]
  );

  const setSessionExerciseStatus = useCallback(
    async (
      sessionExerciseId: string,
      status: WorkoutSessionExercise["status"]
    ) => {
      await mutateActiveSession((sess) => ({
        ...sess,
        exercises: sess.exercises.map((ex) =>
          ex.id === sessionExerciseId ? { ...ex, status } : ex
        ),
      }));
    },
    [mutateActiveSession]
  );

  const addExerciseToActiveSession = useCallback(
    async (exercise: ExerciseRecord) => {
      await mutateActiveSession((sess, allSessions) => {
        const prevPerf = getPreviousPerformanceForExercise(
          allSessions,
          exercise.id,
          exercise.name,
          sess.id
        );
        const newEx: WorkoutSessionExercise = {
          id: generateUuid(),
          exerciseId: exercise.id,
          exerciseNameSnapshot: exercise.name,
          muscleNameSnapshot: exercise.muscleGroupName,
          categoryNameSnapshot: exercise.categoryName,
          isBodyweight: exercise.isBodyweight,
          exerciseOrder: sess.exercises.length + 1,
          plannedSetCount: 3,
          status: "pending",
          sets: buildPrefilledPlannedSets(3, exercise.name, exercise.id, prevPerf),
        };

        let insertAt = sess.exercises.length;
        for (let i = sess.exercises.length - 1; i >= 0; i--) {
          if (sess.exercises[i].muscleNameSnapshot === exercise.muscleGroupName) {
            insertAt = i + 1;
            break;
          }
        }

        const nextExercises = [...sess.exercises];
        nextExercises.splice(insertAt, 0, newEx);
        return {
          ...sess,
          exercises: nextExercises.map((item, idx) => ({ ...item, exerciseOrder: idx + 1 })),
        };
      });
    },
    [mutateActiveSession]
  );

  const replaceActiveSessionExercise = useCallback(
    async (sessionExerciseId: string, replacement: ExerciseRecord) => {
      await mutateActiveSession((sess, allSessions) => ({
        ...sess,
        exercises: sess.exercises.map((ex) => {
          if (ex.id !== sessionExerciseId) return ex;
          const prevPerf = getPreviousPerformanceForExercise(
            allSessions,
            replacement.id,
            replacement.name,
            sess.id
          );
          return {
            ...ex,
            exerciseId: replacement.id,
            exerciseNameSnapshot: replacement.name,
            muscleNameSnapshot: replacement.muscleGroupName,
            categoryNameSnapshot: replacement.categoryName,
            isBodyweight: replacement.isBodyweight,
            plannedSetCount: 3,
            status: "pending",
            sets: buildPrefilledPlannedSets(
              3,
              replacement.name,
              replacement.id,
              prevPerf
            ),
          };
        }),
      }));
    },
    [mutateActiveSession]
  );

  const completeActiveWorkout = useCallback(async () => {
    const base = currentSnap();
    const targetId =
      base.activeSessionId || base.sessions.find((s) => s.status === "in_progress")?.id;
    if (!targetId) return null;

    const existing = base.sessions.find((s) => s.id === targetId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const finalizedExercises = existing.exercises.map((ex) => {
      const hasDone = ex.sets.some((setItem) => setItem.isCompleted);
      return {
        ...ex,
        status: hasDone ? ("completed" as const) : ("skipped" as const),
      };
    });

    const finished: WorkoutSession = {
      ...existing,
      status: "completed",
      completedAt: now,
      updatedAt: now,
      exercises: finalizedExercises,
    };

    const nextSessions = base.sessions.map((s) => (s.id === targetId ? finished : s));

    await saveAndQueue(
      { ...base, sessions: nextSessions, activeSessionId: null },
      [{ entityType: "session", entityId: finished.id, operation: "upsert", payload: finished }],
      { immediate: true }
    );

    return finished;
  }, [currentSnap, saveAndQueue]);

  const discardActiveWorkout = useCallback(async () => {
    const base = currentSnap();
    const targetId =
      base.activeSessionId || base.sessions.find((s) => s.status === "in_progress")?.id;
    if (!targetId) return;

    const nextSessions = base.sessions.filter((s) => s.id !== targetId);
    await saveAndQueue(
      { ...base, sessions: nextSessions, activeSessionId: null },
      [{ entityType: "session", entityId: targetId, operation: "delete", payload: { id: targetId } }]
    );
  }, [currentSnap, saveAndQueue]);

  // --- History Mutations ---
  const updateHistoricalSetWeight = useCallback(
    async (
      sessionId: string,
      sessionExerciseId: string,
      setNumber: number,
      weightKg: number | null
    ) => {
      const base = currentSnap();
      const existing = base.sessions.find((s) => s.id === sessionId);
      if (!existing) return;

      const now = new Date().toISOString();
      const updatedSess: WorkoutSession = {
        ...existing,
        updatedAt: now,
        exercises: existing.exercises.map((ex) => {
          if (ex.id !== sessionExerciseId) return ex;
          return {
            ...ex,
            sets: ex.sets.map((setItem) =>
              setItem.setNumber === setNumber
                ? { ...setItem, weightKg, updatedAt: now }
                : setItem
            ),
          };
        }),
      };

      const nextSessions = base.sessions.map((s) =>
        s.id === sessionId ? updatedSess : s
      );

      await saveAndQueue(
        { ...base, sessions: nextSessions },
        [{ entityType: "session", entityId: updatedSess.id, operation: "upsert", payload: updatedSess }]
      );
    },
    [currentSnap, saveAndQueue]
  );

  const deleteSession = useCallback(
    async (sessionId: string) => {
      const base = currentSnap();
      const nextSessions = base.sessions.filter((s) => s.id !== sessionId);
      const nextActiveId = base.activeSessionId === sessionId ? null : base.activeSessionId;
      await saveAndQueue(
        { ...base, sessions: nextSessions, activeSessionId: nextActiveId },
        [{ entityType: "session", entityId: sessionId, operation: "delete", payload: { id: sessionId } }]
      );
    },
    [currentSnap, saveAndQueue]
  );

  const resolveConflict = useCallback(
    async (conflictId: string, strategy: "keep_local" | "use_remote") => {
      const conflict = conflicts.find((c) => c.id === conflictId);
      if (!conflict || !authInfo) return;

      if (strategy === "keep_local") {
        const res = await SyncEngine.flushQueue(authInfo.userId);
        setPendingSyncCount(res.remaining);
        if (res.failed === 0 && res.remaining === 0 && navigator.onLine) {
          setConflicts((prev) => prev.filter((c) => c.id !== conflictId));
          setSyncError(null);
          setBadgeState("synced");
        } else if (res.failed > 0) {
          setSyncError(res.lastError ?? "Sync failed");
          setBadgeState(navigator.onLine ? "sync_failed" : "offline");
        } else {
          setBadgeState(navigator.onLine ? "sync_pending" : "offline");
        }
      } else {
        await IndexedDbStore.removeQueueItem(conflict.id);
        setConflicts((prev) => prev.filter((c) => c.id !== conflictId));
        await triggerManualSync();
      }
    },
    [conflicts, authInfo, triggerManualSync]
  );

  const pinnedPrExerciseIds = useMemo(
    () => profile?.pinnedPrExerciseIds ?? [],
    [profile]
  );

  const value: AppContextValue = {
    activeTab,
    setActiveTab,
    isBooting,
    isSyncingInitial,
    authInfo,
    supabaseConfigured: SUPABASE_CONFIGURED,
    isOnline,
    isRecoveryMode,
    pendingVerificationEmail,
    authBannerMessage,
    setPendingVerificationEmail,
    clearAuthBanner: () => setAuthBannerMessage(null),
    clearRecoveryMode: () => setIsRecoveryMode(false),
    signOut,
    badgeState,
    pendingSyncCount,
    lastSyncedAt,
    syncError,
    conflicts,
    resolveConflict,
    triggerManualSync,
    profile,
    pinnedPrExerciseIds,
    updateProfileName,
    togglePinnedPrExercise,
    setPinnedPrExercises,
    allExercises,
    customExercises,
    addCustomExercise,
    updateCustomExercise,
    deleteCustomExercise,
    plans,
    activePlan,
    createPlan,
    updatePlan,
    activatePlan,
    deletePlan,
    sessions,
    activeSession,
    startWorkoutSession,
    updateSetWeight,
    toggleSetCompleted,
    completeSetWithWeight,
    changeExerciseSetCount,
    setSessionExerciseStatus,
    addExerciseToActiveSession,
    replaceActiveSessionExercise,
    completeActiveWorkout,
    discardActiveWorkout,
    updateHistoricalSetWeight,
    deleteSession,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
