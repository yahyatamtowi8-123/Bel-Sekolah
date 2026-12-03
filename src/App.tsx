import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Radio, Square, WifiOff } from 'lucide-react';
import {
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_SCHOOL_IDENTITY,
  createDefaultProfileSchedules,
} from './data/defaultSchedules';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePrecisionTicker } from './hooks/usePrecisionTicker';
import { useWakeLock } from './hooks/useWakeLock';
import type {
  AppearanceSettings,
  AudioSettings,
  AuthSession,
  BackupPayload,
  BroadcastLogEntry,
  ChimePresetId,
  CustomAnnouncementPreset,
  DayKey,
  PlaybackRequest,
  PlaybackStage,
  ProfileSchedulesMap,
  ScheduleItem,
  ScheduleProfileId,
  SchoolAccount,
  SchoolApprovalStatus,
  SchoolIdentity,
  SyncConfig,
  SyncStatusInfo,
  WeeklySchedule,
} from './types/bell';
import { audioEngine } from './utils/audioEngine';
import {
  getFontMeta,
  getThemeMeta,
} from './utils/appearanceMeta';
import {
  buildAppsScriptPayload,
  fetchSchoolsFromAppsScript,
  flushPendingAppsScriptSync,
  isValidAppsScriptUrl,
  pullFromAppsScript,
  pushToAppsScript,
  registerSchoolToAppsScript,
  updateSchoolStatusInAppsScript,
} from './utils/appsScriptSync';
import { isMasterAdminEmail } from './utils/authLogic';
import {
  deleteSchoolAccountFromFirestore,
  loadInitialCloudWorkspace,
  loadSchoolAccountsFromFirestore,
  pushBroadcastLogToFirestore,
  pushCustomPresetToFirestore,
  pushGlobalAuthorCreditToFirestore,
  pushProfileSchedulesToFirestore,
  pushSchoolAccountToFirestore,
  pushSchoolWorkspaceToFirestore,
  signInWithGoogleOnce,
  signOutFirebase,
  subscribeAuthUser,
  subscribeGlobalAuthorCredit,
  subscribeSchoolWorkspace,
  syncSchoolAccountsToFirestore,
} from './utils/firebaseSync';
import {
  copyDaySchedule,
  findPreBellMatch,
  formatClock24,
  formatTimeHM,
  getDayKeyFromDate,
  getSessionStatus,
  shiftDayScheduleTime,
  sortScheduleItems,
} from './utils/scheduleLogic';
import {
  loadActiveProfile,
  loadAppearanceSettings,
  loadAudioSettings,
  loadAuthSession,
  loadBroadcastLog,
  loadCustomPresets,
  loadGlobalAuthorCredit,
  loadMasterEnabled,
  loadPendingAppsScriptPayload,
  loadProfileSchedules,
  loadSchoolAccounts,
  loadSchoolIdentity,
  loadSyncConfig,
  saveActiveProfile,
  saveAppearanceSettings,
  saveAudioSettings,
  saveAuthSession,
  saveBroadcastLog,
  saveCustomPresets,
  saveGlobalAuthorCredit,
  saveMasterEnabled,
  saveProfileSchedules,
  saveSchoolAccounts,
  saveSchoolIdentity,
  saveSyncConfig,
} from './utils/storage';
import { AppearancePanel } from './components/AppearancePanel';
import {
  AudioSettingsPanel,
  type AudioSubView,
} from './components/AudioSettingsPanel';
import { AuthLoadingOverlay } from './components/AuthLoadingOverlay';
import { BackgroundAccentLayer } from './components/BackgroundAccentLayer';
import {
  BackupAndIdentityPanel,
  type BackupSubView,
} from './components/BackupAndIdentityPanel';
import { BelDisplayView } from './components/BelDisplayView';
import {
  BroadcastHistoryPanel,
  type HistorySubView,
} from './components/BroadcastHistoryPanel';
import { ClockAndStatusPanel } from './components/ClockAndStatusPanel';
import { CopyScheduleModal } from './components/CopyScheduleModal';
import { CustomPagingPanel } from './components/CustomPagingPanel';
import { LoginScreen } from './components/LoginScreen';
import { OpeningSplash } from './components/OpeningSplash';
import { QuickTriggersPanel } from './components/QuickTriggersPanel';
import { ScheduleFormModal } from './components/ScheduleFormModal';
import { ScheduleManager } from './components/ScheduleManager';
import { SchoolManagementPanel } from './components/SchoolManagementPanel';
import {
  AUDIO_SUB_MENUS,
  DASHBOARD_SUB_MENUS,
  Sidebar,
  getBackupSubMenus,
  getHistorySubMenus,
  type AppView,
  type DashboardSubView,
  type SubMenuItem,
} from './components/Sidebar';

function generateItemId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sched-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function shouldSkipSplashOnBoot(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1' || params.get('nosplash') === '1';
}

function getScopeKey(session: AuthSession | null): string {
  if (session?.role === 'school_admin' && session.schoolId) {
    return session.schoolId;
  }
  return 'master';
}

function mergeSchoolAccounts(
  local: SchoolAccount[],
  remote: SchoolAccount[]
): SchoolAccount[] {
  const byId = new Map<string, SchoolAccount>();
  for (const item of local) {
    byId.set(item.id, item);
  }
  for (const rem of remote) {
    const existing = byId.get(rem.id);
    if (!existing) {
      byId.set(rem.id, rem);
    } else {
      const existingTime = Date.parse(existing.updatedAt || existing.createdAt || '') || 0;
      const remoteTime = Date.parse(rem.updatedAt || rem.createdAt || '') || 0;
      if (remoteTime >= existingTime) {
        byId.set(rem.id, rem);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

export default function App() {
  const initialSessionRef = useRef<AuthSession | null | undefined>(undefined);
  if (initialSessionRef.current === undefined) {
    initialSessionRef.current = loadAuthSession();
  }
  const initialSession = initialSessionRef.current;
  const initialScope = getScopeKey(initialSession);

  const [showSplash, setShowSplash] = useState<boolean>(
    () => !shouldSkipSplashOnBoot()
  );
  const [authSession, setAuthSession] = useState<AuthSession | null>(
    () => initialSession
  );
  const [authTransition, setAuthTransition] = useState<{
    mode: 'login' | 'logout';
    schoolName?: string;
  } | null>(null);

  const [schoolAccounts, setSchoolAccounts] = useState<SchoolAccount[]>(() =>
    loadSchoolAccounts()
  );
  const [registrySyncing, setRegistrySyncing] = useState(false);

  const [showAuthorCredit, setShowAuthorCredit] = useState<boolean>(() =>
    loadGlobalAuthorCredit()
  );

  const [now, setNow] = useState<Date>(() => new Date());
  const [profileSchedules, setProfileSchedules] = useState<ProfileSchedulesMap>(
    () => loadProfileSchedules(initialScope)
  );
  const [activeProfile, setActiveProfile] = useState<ScheduleProfileId>(() =>
    loadActiveProfile(initialScope)
  );
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    loadAudioSettings(initialScope)
  );
  const [schoolIdentity, setSchoolIdentity] = useState<SchoolIdentity>(() =>
    loadSchoolIdentity(
      initialScope,
      initialSession?.role === 'school_admin'
        ? initialSession.schoolName
        : undefined
    )
  );
  const [masterEnabled, setMasterEnabled] = useState<boolean>(() =>
    loadMasterEnabled(initialScope)
  );
  const [customPresets, setCustomPresets] = useState<
    CustomAnnouncementPreset[]
  >(() => loadCustomPresets(initialScope));
  const [broadcastLog, setBroadcastLog] = useState<BroadcastLogEntry[]>(() =>
    loadBroadcastLog(initialScope)
  );
  const [appearance, setAppearance] = useState<AppearanceSettings>(() =>
    loadAppearanceSettings(initialScope)
  );
  const [syncConfig, setSyncConfig] = useState<SyncConfig>(() =>
    loadSyncConfig()
  );

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [dashboardSubView, setDashboardSubView] =
    useState<DashboardSubView>('status_quick');
  const [audioSubView, setAudioSubView] = useState<AudioSubView>('karakter');
  const [historySubView, setHistorySubView] =
    useState<HistorySubView>('log_siaran');
  const [backupSubView, setBackupSubView] = useState<BackupSubView>(() =>
    initialSession?.role === 'master_admin' ? 'cloud_sync' : 'identitas'
  );

  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [selectedDay, setSelectedDay] = useState<DayKey>(() => {
    return getDayKeyFromDate(new Date()) ?? 'senin';
  });

  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() =>
    shouldSkipSplashOnBoot()
  );

  const [playbackStage, setPlaybackStage] = useState<PlaybackStage>('idle');
  const [playbackTitle, setPlaybackTitle] = useState<string>('');
  const [audioError, setAudioError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [copyModalOpen, setCopyModalOpen] = useState(false);

  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusInfo>(() => ({
    firestoreState: 'needs_auth',
    firestoreUserEmail: null,
    firestoreLastSyncedAt: null,
    firestoreError: null,
    appsScriptState: 'idle',
    appsScriptLastSyncedAt: null,
    appsScriptError: null,
    pendingQueueCount: loadPendingAppsScriptPayload() ? 1 : 0,
  }));

  const { isOnline, swReady } = useOnlineStatus();
  const wakeLock = useWakeLock();

  const lastTriggeredRef = useRef<string>('');
  const lastPreBellRef = useRef<string>('');
  const settingsRef = useRef<AudioSettings>(audioSettings);
  settingsRef.current = audioSettings;
  const suppressCloudPushRef = useRef<boolean>(false);
  const cloudHydratedRef = useRef<boolean>(false);
  const hydratedScopeRef = useRef<string>(initialScope);

  const scopeKey = getScopeKey(authSession);
  const isMasterAdmin = authSession?.role === 'master_admin';

  const editableProfileKey: Exclude<ScheduleProfileId, 'libur'> =
    activeProfile === 'libur' ? 'reguler' : activeProfile;
  const activeSchedules: WeeklySchedule = profileSchedules[editableProfileKey];

  const themeMeta = getThemeMeta(appearance.themeId);
  const fontMeta = getFontMeta(appearance.fontId);

  const backgroundKeepaliveActive =
    Boolean(authSession) &&
    audioUnlocked &&
    masterEnabled &&
    (audioSettings.backgroundKeepaliveEnabled ?? true);

  // Automatic Browser Audio Activation (no manual click/banner needed)
  useEffect(() => {
    return audioEngine.installAutoUnlockListeners((ok) => {
      if (ok) {
        setAudioUnlocked(true);
      }
    });
  }, []);

  // Apply Theme, Dark Mode Class, and Typography CSS Variables globally
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.toggle('dark', themeMeta.isDark);
    root.dataset.theme = appearance.themeId;
    root.style.setProperty('--app-font-display', fontMeta.displayFamily);
    root.style.setProperty('--app-font-sans', fontMeta.sansFamily);
  }, [appearance.themeId, themeMeta.isDark, fontMeta.displayFamily, fontMeta.sansFamily]);

  // Sync browser Fullscreen state
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, []);

  const requestAppFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  }, []);

  const exitAppFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const handleSelectView = useCallback(
    (view: AppView) => {
      if (!isMasterAdmin && view === 'schools') {
        setActiveView('dashboard');
        return;
      }
      setActiveView(view);
      if (view === 'display') {
        requestAppFullscreen();
      } else {
        exitAppFullscreen();
      }
    },
    [isMasterAdmin, requestAppFullscreen, exitAppFullscreen]
  );

  const handleToggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      exitAppFullscreen();
    } else {
      requestAppFullscreen();
    }
  }, [exitAppFullscreen, requestAppFullscreen]);

  const hydrateWorkspaceForScope = useCallback(
    (nextScope: string, fallbackSchoolName?: string) => {
      hydratedScopeRef.current = nextScope;
      setProfileSchedules(loadProfileSchedules(nextScope));
      setActiveProfile(loadActiveProfile(nextScope));
      setAudioSettings(loadAudioSettings(nextScope));
      setSchoolIdentity(loadSchoolIdentity(nextScope, fallbackSchoolName));
      setMasterEnabled(loadMasterEnabled(nextScope));
      setCustomPresets(loadCustomPresets(nextScope));
      setBroadcastLog(loadBroadcastLog(nextScope));
      setAppearance(loadAppearanceSettings(nextScope));
      lastTriggeredRef.current = '';
      lastPreBellRef.current = '';
    },
    []
  );

  // Scoped localStorage persistence
  useEffect(() => {
    if (hydratedScopeRef.current !== scopeKey) return;
    saveProfileSchedules(profileSchedules, scopeKey);
  }, [profileSchedules, scopeKey]);

  useEffect(() => {
    if (hydratedScopeRef.current !== scopeKey) return;
    saveActiveProfile(activeProfile, scopeKey);
  }, [activeProfile, scopeKey]);

  useEffect(() => {
    if (hydratedScopeRef.current !== scopeKey) return;
    saveAudioSettings(audioSettings, scopeKey);
  }, [audioSettings, scopeKey]);

  useEffect(() => {
    if (hydratedScopeRef.current !== scopeKey) return;
    saveSchoolIdentity(schoolIdentity, scopeKey);
  }, [schoolIdentity, scopeKey]);

  useEffect(() => {
    if (hydratedScopeRef.current !== scopeKey) return;
    saveMasterEnabled(masterEnabled, scopeKey);
  }, [masterEnabled, scopeKey]);

  useEffect(() => {
    if (hydratedScopeRef.current !== scopeKey) return;
    saveCustomPresets(customPresets, scopeKey);
  }, [customPresets, scopeKey]);

  useEffect(() => {
    if (hydratedScopeRef.current !== scopeKey) return;
    saveBroadcastLog(broadcastLog, scopeKey);
  }, [broadcastLog, scopeKey]);

  useEffect(() => {
    if (hydratedScopeRef.current !== scopeKey) return;
    saveAppearanceSettings(appearance, scopeKey);
  }, [appearance, scopeKey]);

  useEffect(() => {
    saveSyncConfig(syncConfig);
  }, [syncConfig]);

  useEffect(() => {
    saveSchoolAccounts(schoolAccounts);
  }, [schoolAccounts]);

  // Global author credit subscription (Firestore)
  useEffect(() => {
    const unsub = subscribeGlobalAuthorCredit((visible) => {
      setShowAuthorCredit(visible);
      saveGlobalAuthorCredit(visible);
      setAppearance((prev) => ({ ...prev, showAuthorCredit: visible }));
    });
    return () => unsub();
  }, []);

  // Firebase Auth & Master Admin Workspace Sync Listener
  useEffect(() => {
    let unsubWorkspace: (() => void) | null = null;

    const unsubAuth = subscribeAuthUser(async (user) => {
      if (unsubWorkspace) {
        unsubWorkspace();
        unsubWorkspace = null;
      }

      if (!user || !isMasterAdminEmail(user.email)) {
        cloudHydratedRef.current = false;
        setFirebaseUid(null);
        setSyncStatus((prev) => ({
          ...prev,
          firestoreState: 'needs_auth',
          firestoreUserEmail: null,
        }));
        return;
      }

      setFirebaseUid(user.uid);

      // Only hydrate Master Admin's workspace if the active app session is Master Admin
      if (authSession?.role !== 'master_admin') {
        return;
      }

      setSyncStatus((prev) => ({
        ...prev,
        firestoreState: 'syncing',
        firestoreUserEmail: user.email ?? user.uid,
        firestoreError: null,
      }));

      try {
        const [initial, remoteAccounts] = await Promise.all([
          loadInitialCloudWorkspace(user.uid),
          loadSchoolAccountsFromFirestore().catch(() => []),
        ]);

        if (remoteAccounts.length > 0) {
          setSchoolAccounts((prev) => mergeSchoolAccounts(prev, remoteAccounts));
        } else {
          const localAccs = loadSchoolAccounts();
          if (localAccs.length > 0) {
            void syncSchoolAccountsToFirestore(localAccs).catch(() => {});
          }
        }

        if (initial.workspace) {
          suppressCloudPushRef.current = true;
          if (initial.workspace.schoolIdentity) {
            setSchoolIdentity((prev) => ({
              ...prev,
              ...initial.workspace?.schoolIdentity,
            }));
          }
          if (initial.workspace.activeProfile) {
            setActiveProfile(initial.workspace.activeProfile);
          }
          if (typeof initial.workspace.masterEnabled === 'boolean') {
            setMasterEnabled(initial.workspace.masterEnabled);
          }
          if (initial.workspace.audioSettings) {
            setAudioSettings((prev) => ({
              ...prev,
              ...initial.workspace?.audioSettings,
            }));
          }
          if (initial.workspace.syncConfig) {
            setSyncConfig((prev) => ({
              appsScriptUrl:
                initial.workspace?.syncConfig?.appsScriptUrl ||
                prev.appsScriptUrl,
              spreadsheetUrl:
                initial.workspace?.syncConfig?.spreadsheetUrl ||
                prev.spreadsheetUrl,
              autoSyncEnabled:
                typeof initial.workspace?.syncConfig?.autoSyncEnabled ===
                'boolean'
                  ? initial.workspace.syncConfig.autoSyncEnabled
                  : prev.autoSyncEnabled,
            }));
          }
          if (
            initial.profileSchedules.reguler &&
            initial.profileSchedules.ujian &&
            initial.profileSchedules.ramadhan
          ) {
            setProfileSchedules({
              reguler: initial.profileSchedules.reguler,
              ujian: initial.profileSchedules.ujian,
              ramadhan: initial.profileSchedules.ramadhan,
            });
          }
          window.setTimeout(() => {
            suppressCloudPushRef.current = false;
          }, 400);
        } else {
          await pushSchoolWorkspaceToFirestore(user.uid, {
            schoolIdentity,
            activeProfile,
            masterEnabled,
            audioSettings,
            syncConfig,
          });
          await pushProfileSchedulesToFirestore(user.uid, profileSchedules);
        }

        cloudHydratedRef.current = true;
        setSyncStatus((prev) => ({
          ...prev,
          firestoreState: 'synced',
          firestoreLastSyncedAt: formatClock24(new Date()),
        }));

        unsubWorkspace = subscribeSchoolWorkspace(
          user.uid,
          (remote) => {
            suppressCloudPushRef.current = true;
            if (remote.schoolIdentity) {
              setSchoolIdentity((prev) => ({
                ...prev,
                ...remote.schoolIdentity,
              }));
            }
            if (remote.activeProfile) {
              setActiveProfile(remote.activeProfile);
            }
            if (typeof remote.masterEnabled === 'boolean') {
              setMasterEnabled(remote.masterEnabled);
            }
            if (remote.audioSettings) {
              setAudioSettings((prev) => ({
                ...prev,
                ...remote.audioSettings,
              }));
            }
            window.setTimeout(() => {
              suppressCloudPushRef.current = false;
            }, 350);
          },
          (err) => {
            setSyncStatus((prev) => ({
              ...prev,
              firestoreState: 'error',
              firestoreError: err.message,
            }));
          }
        );
      } catch (err) {
        setSyncStatus((prev) => ({
          ...prev,
          firestoreState: 'error',
          firestoreError:
            err instanceof Error
              ? err.message
              : 'Gagal menghubungkan ke Firestore.',
        }));
      }
    });

    return () => {
      unsubAuth();
      if (unsubWorkspace) unsubWorkspace();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authSession?.role]);

  // Automatic Debounced Sync -> Firebase Firestore (Master Admin ONLY)
  useEffect(() => {
    if (
      !isMasterAdmin ||
      !firebaseUid ||
      !cloudHydratedRef.current ||
      !syncConfig.autoSyncEnabled ||
      suppressCloudPushRef.current
    ) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setSyncStatus((prev) => ({
        ...prev,
        firestoreState: isOnline ? 'syncing' : 'offline_queued',
      }));
      try {
        await pushSchoolWorkspaceToFirestore(firebaseUid, {
          schoolIdentity,
          activeProfile,
          masterEnabled,
          audioSettings,
          syncConfig,
        });
        await pushProfileSchedulesToFirestore(firebaseUid, profileSchedules);
        setSyncStatus((prev) => ({
          ...prev,
          firestoreState: isOnline ? 'synced' : 'offline_queued',
          firestoreLastSyncedAt: formatClock24(new Date()),
          firestoreError: null,
        }));
      } catch (err) {
        setSyncStatus((prev) => ({
          ...prev,
          firestoreState: 'error',
          firestoreError:
            err instanceof Error ? err.message : 'Gagal auto-sync Firestore.',
        }));
      }
    }, 900);

    return () => window.clearTimeout(timer);
  }, [
    isMasterAdmin,
    firebaseUid,
    schoolIdentity,
    activeProfile,
    masterEnabled,
    audioSettings,
    profileSchedules,
    syncConfig,
    isOnline,
  ]);

  // Automatic Debounced Sync -> Google Apps Script & Google Spreadsheet (Master Admin)
  useEffect(() => {
    if (
      !isMasterAdmin ||
      !syncConfig.autoSyncEnabled ||
      !isValidAppsScriptUrl(syncConfig.appsScriptUrl)
    ) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setSyncStatus((prev) => ({
        ...prev,
        appsScriptState: isOnline ? 'syncing' : 'offline_queued',
      }));

      const payload = buildAppsScriptPayload({
        schoolIdentity,
        activeProfile,
        masterEnabled,
        audioSettings,
        profileSchedules,
        customPresets,
        broadcastLog,
        showAuthorCredit,
        schoolAccounts,
      });

      const res = await pushToAppsScript(syncConfig.appsScriptUrl, payload);
      if (res.ok) {
        setSyncStatus((prev) => ({
          ...prev,
          appsScriptState: 'synced',
          appsScriptLastSyncedAt: formatClock24(new Date()),
          appsScriptError: null,
          pendingQueueCount: 0,
        }));
      } else if (res.queued) {
        setSyncStatus((prev) => ({
          ...prev,
          appsScriptState: 'offline_queued',
          appsScriptError: res.error ?? null,
          pendingQueueCount: 1,
        }));
      } else {
        setSyncStatus((prev) => ({
          ...prev,
          appsScriptState: 'error',
          appsScriptError: res.error ?? 'Gagal sinkron ke Apps Script.',
        }));
      }
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [
    isMasterAdmin,
    syncConfig,
    schoolIdentity,
    activeProfile,
    masterEnabled,
    audioSettings,
    profileSchedules,
    customPresets,
    broadcastLog,
    showAuthorCredit,
    schoolAccounts,
    isOnline,
  ]);

  // Auto-flush offline Apps Script queue when connection returns
  useEffect(() => {
    if (!isOnline || !isValidAppsScriptUrl(syncConfig.appsScriptUrl)) return;
    void flushPendingAppsScriptSync(syncConfig.appsScriptUrl).then((res) => {
      if (res.flushed) {
        setSyncStatus((prev) => ({
          ...prev,
          appsScriptState: 'synced',
          appsScriptLastSyncedAt: formatClock24(new Date()),
          appsScriptError: null,
          pendingQueueCount: 0,
        }));
      }
    });
  }, [isOnline, syncConfig.appsScriptUrl]);

  const handleSignInGoogle = useCallback(async () => {
    setSyncStatus((prev) => ({
      ...prev,
      firestoreState: 'syncing',
      firestoreError: null,
    }));
    try {
      await signInWithGoogleOnce();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isUnauthorizedDomain = msg.includes('unauthorized-domain');
      const host =
        typeof window !== 'undefined' ? window.location.hostname : '';
      setSyncStatus((prev) => ({
        ...prev,
        firestoreState: 'error',
        firestoreError: isUnauthorizedDomain
          ? `Domain "${host}" belum didaftarkan di Firebase Console → Authentication → Settings → Authorized Domains. Sementara itu, Google Apps Script + Spreadsheet tetap aktif tanpa login.`
          : msg,
      }));
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    await signOutFirebase();
  }, []);

  const handlePullFromAppsScript = useCallback(async () => {
    if (!isValidAppsScriptUrl(syncConfig.appsScriptUrl)) return;
    setSyncStatus((prev) => ({ ...prev, appsScriptState: 'syncing' }));
    const res = await pullFromAppsScript(syncConfig.appsScriptUrl);
    if (!res.ok) {
      setSyncStatus((prev) => ({
        ...prev,
        appsScriptState: 'error',
        appsScriptError: res.error ?? 'Gagal memuat data dari Spreadsheet.',
      }));
      return;
    }
    if (res.data) {
      if (res.data.schoolIdentity) {
        setSchoolIdentity((prev) => ({
          ...prev,
          ...res.data?.schoolIdentity,
        }));
      }
      if (res.data.activeProfile) {
        setActiveProfile(res.data.activeProfile);
      }
      if (typeof res.data.masterEnabled === 'boolean') {
        setMasterEnabled(res.data.masterEnabled);
      }
      if (res.data.audioSettings) {
        setAudioSettings((prev) => ({
          ...prev,
          ...res.data?.audioSettings,
        }));
      }
      if (res.data.profileSchedules) {
        setProfileSchedules(res.data.profileSchedules);
      }
      if (Array.isArray(res.data.customPresets)) {
        setCustomPresets(res.data.customPresets);
      }
      if (typeof res.data.showAuthorCredit === 'boolean') {
        setShowAuthorCredit(res.data.showAuthorCredit);
        saveGlobalAuthorCredit(res.data.showAuthorCredit);
      }
      if (Array.isArray(res.data.schoolAccounts)) {
        setSchoolAccounts((prev) =>
          mergeSchoolAccounts(prev, res.data?.schoolAccounts ?? [])
        );
      }
    }
    setSyncStatus((prev) => ({
      ...prev,
      appsScriptState: 'synced',
      appsScriptLastSyncedAt: formatClock24(new Date()),
      appsScriptError: null,
    }));
  }, [syncConfig.appsScriptUrl]);

  // Auth & School Registry Handlers
  const handleRegisterSchool = useCallback(
    async (newAccount: SchoolAccount) => {
      setSchoolAccounts((prev) => [newAccount, ...prev]);
      if (isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
        void registerSchoolToAppsScript(syncConfig.appsScriptUrl, newAccount);
      }
      if (firebaseUid && isMasterAdmin) {
        void pushSchoolAccountToFirestore(newAccount).catch(() => {});
      }
    },
    [syncConfig.appsScriptUrl, firebaseUid, isMasterAdmin]
  );

  const handleSyncAccountsLookup = useCallback(async (): Promise<
    SchoolAccount[]
  > => {
    let merged = loadSchoolAccounts();
    if (isOnline && isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
      const res = await fetchSchoolsFromAppsScript(syncConfig.appsScriptUrl);
      if (res.ok) {
        merged = mergeSchoolAccounts(merged, res.accounts);
        if (typeof res.showAuthorCredit === 'boolean') {
          setShowAuthorCredit(res.showAuthorCredit);
          saveGlobalAuthorCredit(res.showAuthorCredit);
        }
      }
    }
    setSchoolAccounts(merged);
    return merged;
  }, [isOnline, syncConfig.appsScriptUrl]);

  const handleRefreshRegistry = useCallback(async () => {
    setRegistrySyncing(true);
    try {
      let merged = loadSchoolAccounts();
      if (firebaseUid && isMasterAdmin) {
        const fsAccounts = await loadSchoolAccountsFromFirestore().catch(
          () => []
        );
        merged = mergeSchoolAccounts(merged, fsAccounts);
      }
      if (isOnline && isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
        const sheetRes = await fetchSchoolsFromAppsScript(
          syncConfig.appsScriptUrl
        );
        if (sheetRes.ok) {
          merged = mergeSchoolAccounts(merged, sheetRes.accounts);
        }
      }
      setSchoolAccounts(merged);
      if (firebaseUid && isMasterAdmin && merged.length > 0) {
        void syncSchoolAccountsToFirestore(merged).catch(() => {});
      }
    } finally {
      setRegistrySyncing(false);
    }
  }, [firebaseUid, isMasterAdmin, isOnline, syncConfig.appsScriptUrl]);

  const handleUpdateSchoolStatus = useCallback(
    (schoolId: string, nextStatus: SchoolApprovalStatus) => {
      const nowIso = new Date().toISOString();
      let updatedAccount: SchoolAccount | null = null;
      setSchoolAccounts((prev) =>
        prev.map((acc) => {
          if (acc.id !== schoolId) return acc;
          updatedAccount = {
            ...acc,
            status: nextStatus,
            updatedAt: nowIso,
            approvedAt: nextStatus === 'approved' ? nowIso : acc.approvedAt,
          };
          return updatedAccount;
        })
      );

      if (updatedAccount && firebaseUid && isMasterAdmin) {
        void pushSchoolAccountToFirestore(updatedAccount).catch(() => {});
      }
      if (isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
        void updateSchoolStatusInAppsScript(
          syncConfig.appsScriptUrl,
          schoolId,
          nextStatus
        );
      }
    },
    [firebaseUid, isMasterAdmin, syncConfig.appsScriptUrl]
  );

  const handleDeleteSchoolAccount = useCallback(
    (schoolId: string) => {
      setSchoolAccounts((prev) => prev.filter((acc) => acc.id !== schoolId));
      if (firebaseUid && isMasterAdmin) {
        void deleteSchoolAccountFromFirestore(schoolId).catch(() => {});
      }
    },
    [firebaseUid, isMasterAdmin]
  );

  const handleLoginSuccess = useCallback(
    (session: AuthSession) => {
      const nextScope = getScopeKey(session);
      const fallbackName =
        session.role === 'school_admin' ? session.schoolName : undefined;
      const scopedAudio = loadAudioSettings(nextScope);

      setAuthTransition({ mode: 'login', schoolName: session.schoolName });
      hydrateWorkspaceForScope(nextScope, fallbackName);
      saveAuthSession(session);
      setAuthSession(session);
      setActiveView('dashboard');
      setDashboardSubView('status_quick');
      setHistorySubView('log_siaran');
      setBackupSubView(
        session.role === 'master_admin' ? 'cloud_sync' : 'identitas'
      );

      // Unlock browser audio cleanly on login gesture and play welcoming chime
      void audioEngine.unlock().then((ok) => {
        if (ok) {
          setAudioUnlocked(true);
          void audioEngine.playChimePreview(
            scopedAudio.openingChime,
            scopedAudio.customOpeningAudioDataUrl,
            scopedAudio.bellVolume
          );
        }
      });

      window.setTimeout(() => {
        setAuthTransition(null);
      }, 1050);
    },
    [hydrateWorkspaceForScope]
  );

  const handleLogout = useCallback(() => {
    setAuthTransition({ mode: 'logout' });
    audioEngine.stop();
    exitAppFullscreen();
    setPlaybackStage('idle');
    setPlaybackTitle('');

    const wasMaster = authSession?.role === 'master_admin';
    if (wasMaster) {
      void signOutFirebase().catch(() => {});
    }

    window.setTimeout(() => {
      saveAuthSession(null);
      setAuthSession(null);
      hydrateWorkspaceForScope('master');
      setActiveView('dashboard');
      setAuthTransition(null);
    }, 850);
  }, [authSession?.role, exitAppFullscreen, hydrateWorkspaceForScope]);

  const handleToggleAuthorCredit = useCallback(
    (visible: boolean) => {
      if (!isMasterAdmin) return;
      setShowAuthorCredit(visible);
      saveGlobalAuthorCredit(visible);
      setAppearance((prev) => ({ ...prev, showAuthorCredit: visible }));
      if (firebaseUid) {
        void pushGlobalAuthorCreditToFirestore(
          visible,
          authSession?.email || 'master_admin'
        ).catch(() => {});
      }
    },
    [isMasterAdmin, firebaseUid, authSession?.email]
  );

  // Maintain silent background AudioContext keepalive + MediaSession
  useEffect(() => {
    void audioEngine.setBackgroundKeepalive(
      backgroundKeepaliveActive,
      schoolIdentity.name
    );
  }, [backgroundKeepaliveActive, schoolIdentity.name]);

  const appendLog = useCallback(
    (
      title: string,
      source: BroadcastLogEntry['source'],
      status: BroadcastLogEntry['status']
    ) => {
      const stamp = new Date();
      const entry: BroadcastLogEntry = {
        id: generateItemId(),
        timestamp: stamp.toISOString(),
        timeLabel: formatClock24(stamp),
        title,
        source,
        languageMode: settingsRef.current.languageMode,
        status,
      };
      setBroadcastLog((prev) => [entry, ...prev].slice(0, 60));

      if (isMasterAdmin && firebaseUid && syncConfig.autoSyncEnabled) {
        void pushBroadcastLogToFirestore(firebaseUid, entry).catch(() => {});
      }
    },
    [isMasterAdmin, firebaseUid, syncConfig.autoSyncEnabled]
  );

  const handleStopAudio = useCallback(() => {
    audioEngine.stop();
    setPlaybackStage('idle');
    setPlaybackTitle('');
  }, []);

  const triggerPlayback = useCallback(
    async (request: PlaybackRequest) => {
      setAudioError(null);
      await audioEngine.unlock();
      setAudioUnlocked(true);
      await audioEngine.playSequence(request, settingsRef.current, {
        onStageChange: (stage, title) => {
          setPlaybackStage(stage);
          setPlaybackTitle(title);
        },
        onComplete: (wasCancelled) => {
          setPlaybackStage('idle');
          setPlaybackTitle('');
          appendLog(
            request.title,
            request.source,
            wasCancelled ? 'Dihentikan' : 'Selesai'
          );
        },
        onError: (message) => {
          setAudioError(message);
        },
      });
    },
    [appendLog]
  );

  // Web Worker precision 1-second ticker
  const handleTick = useCallback(() => {
    const current = new Date();
    setNow(current);

    if (!authSession || !masterEnabled || !audioUnlocked || activeProfile === 'libur') {
      return;
    }

    if (settingsRef.current.backgroundKeepaliveEnabled ?? true) {
      void audioEngine.resumeIfSuspended();
    }

    const dayKey = getDayKeyFromDate(current);
    if (!dayKey) return;

    const currentHM = formatTimeHM(current);
    const currentSec = current.getSeconds();
    if (currentSec > 45) return;

    const dateStamp = `${current.getFullYear()}-${current.getMonth() + 1}-${current.getDate()}`;
    const dayList = activeSchedules[dayKey] ?? [];
    const match = dayList.find(
      (item) => item.enabled && item.time === currentHM
    );

    if (match) {
      const triggerKey = `${scopeKey}_${dateStamp}_${activeProfile}_${dayKey}_${match.id}_${match.time}`;
      if (lastTriggeredRef.current !== triggerKey) {
        lastTriggeredRef.current = triggerKey;
        void triggerPlayback({
          title: `${match.time} · ${match.name}`,
          source: 'schedule',
          textId: match.textId,
          textEn: match.textEn,
          bellTone: match.bellTone,
        });
      }
      return;
    }

    // Check Pre-Bell Advance Ping
    if (
      settingsRef.current.preBellEnabled &&
      audioEngine.getCurrentStage() === 'idle'
    ) {
      const preMatch = findPreBellMatch(
        current,
        dayList,
        settingsRef.current.preBellMinutesBefore,
        45
      );
      if (preMatch) {
        const preKey = `${scopeKey}_${dateStamp}_${activeProfile}_${dayKey}_pre_${preMatch.id}`;
        if (lastPreBellRef.current !== preKey) {
          lastPreBellRef.current = preKey;
          setPlaybackStage('opening_chime');
          setPlaybackTitle(`Pra-Bel: ${preMatch.name}`);
          void audioEngine
            .playChimePreview(
              'pre_bell_ping',
              null,
              settingsRef.current.bellVolume * 0.85
            )
            .then(() => {
              setPlaybackStage('idle');
              setPlaybackTitle('');
              appendLog(
                `Pra-Bel ${settingsRef.current.preBellMinutesBefore} mnt sebelum ${preMatch.name}`,
                'pre_bell',
                'Selesai'
              );
            });
        }
      }
    }
  }, [
    authSession,
    masterEnabled,
    audioUnlocked,
    activeProfile,
    activeSchedules,
    scopeKey,
    triggerPlayback,
    appendLog,
  ]);

  usePrecisionTicker(handleTick);

  const sessionStatus = useMemo(
    () => getSessionStatus(now, activeSchedules, activeProfile),
    [now, activeSchedules, activeProfile]
  );

  const updateActiveSchedule = useCallback(
    (updater: (prev: WeeklySchedule) => WeeklySchedule) => {
      setProfileSchedules((prev) => ({
        ...prev,
        [editableProfileKey]: updater(prev[editableProfileKey]),
      }));
    },
    [editableProfileKey]
  );

  const handleSaveScheduleItem = (
    data: Omit<ScheduleItem, 'id'>,
    existingId?: string
  ) => {
    updateActiveSchedule((prev) => {
      const currentList = prev[selectedDay] ?? [];
      const updatedList = existingId
        ? currentList.map((item) =>
            item.id === existingId ? { ...data, id: existingId } : item
          )
        : [...currentList, { ...data, id: generateItemId() }];

      return {
        ...prev,
        [selectedDay]: sortScheduleItems(updatedList),
      };
    });
    setFormOpen(false);
    setEditingItem(null);
  };

  const handleDeleteItem = (day: DayKey, id: string) => {
    updateActiveSchedule((prev) => ({
      ...prev,
      [day]: (prev[day] ?? []).filter((item) => item.id !== id),
    }));
  };

  const handleToggleItemEnabled = (day: DayKey, id: string) => {
    updateActiveSchedule((prev) => ({
      ...prev,
      [day]: (prev[day] ?? []).map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item
      ),
    }));
  };

  const handleConfirmCopy = (targetDays: DayKey[]) => {
    updateActiveSchedule((prev) =>
      copyDaySchedule(prev, selectedDay, targetDays, generateItemId)
    );
    setCopyModalOpen(false);
  };

  const handleShiftDayTime = (day: DayKey, deltaMinutes: number) => {
    updateActiveSchedule((prev) => ({
      ...prev,
      [day]: shiftDayScheduleTime(prev[day] ?? [], deltaMinutes),
    }));
  };

  const handlePreviewChime = async (
    preset: ChimePresetId,
    customDataUrl: string | null
  ) => {
    await audioEngine.unlock();
    setAudioUnlocked(true);
    setPlaybackStage('opening_chime');
    setPlaybackTitle('Pratinjau Nada Bel');
    await audioEngine.playChimePreview(
      preset,
      customDataUrl,
      audioSettings.bellVolume
    );
    setPlaybackStage('idle');
    setPlaybackTitle('');
  };

  const handleImportBackup = (payload: BackupPayload) => {
    setSchoolIdentity(payload.schoolIdentity);
    setAudioSettings({
      ...DEFAULT_AUDIO_SETTINGS,
      ...payload.audioSettings,
    });
    if (payload.profileSchedules) {
      setProfileSchedules(payload.profileSchedules);
    } else {
      setProfileSchedules((prev) => ({
        ...prev,
        reguler: payload.schedules,
      }));
    }
    if (payload.activeProfile) {
      setActiveProfile(payload.activeProfile);
    }
    if (payload.customPresets) {
      setCustomPresets(payload.customPresets);
    }
    if (payload.appearanceSettings) {
      setAppearance({
        ...payload.appearanceSettings,
        showAuthorCredit,
      });
    }
    if (isMasterAdmin && Array.isArray(payload.schoolAccounts)) {
      setSchoolAccounts((prev) =>
        mergeSchoolAccounts(prev, payload.schoolAccounts ?? [])
      );
    }
  };

  const handleResetDefaults = () => {
    const fallbackName =
      authSession?.role === 'school_admin' ? authSession.schoolName : undefined;
    setSchoolIdentity(
      fallbackName
        ? { ...DEFAULT_SCHOOL_IDENTITY, name: fallbackName }
        : DEFAULT_SCHOOL_IDENTITY
    );
    setAudioSettings(DEFAULT_AUDIO_SETTINGS);
    setProfileSchedules(createDefaultProfileSchedules());
    setActiveProfile('reguler');
    setCustomPresets([]);
  };

  const handleSaveCustomPreset = (
    preset: Omit<CustomAnnouncementPreset, 'id' | 'createdAt'>
  ) => {
    const newPreset: CustomAnnouncementPreset = {
      ...preset,
      id: generateItemId(),
      createdAt: new Date().toISOString(),
    };
    setCustomPresets((prev) => [newPreset, ...prev]);

    if (isMasterAdmin && firebaseUid && syncConfig.autoSyncEnabled) {
      void pushCustomPresetToFirestore(firebaseUid, newPreset).catch(() => {});
    }
  };

  const handleDeleteCustomPreset = (id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
  };

  const isPlaying = playbackStage !== 'idle';
  const pendingSchoolsCount = useMemo(
    () => schoolAccounts.filter((acc) => acc.status === 'pending').length,
    [schoolAccounts]
  );

  // Render Login screen when unauthenticated (while keeping OpeningSplash & AuthLoadingOverlay support)
  if (!authSession) {
    return (
      <>
        {showSplash && (
          <OpeningSplash
            identity={schoolIdentity}
            audioSettings={audioSettings}
            showAuthorCredit={showAuthorCredit}
            onFinish={(activated) => {
              if (activated) setAudioUnlocked(true);
              setShowSplash(false);
            }}
          />
        )}

        {authTransition && (
          <AuthLoadingOverlay
            mode={authTransition.mode}
            schoolName={authTransition.schoolName}
          />
        )}

        <LoginScreen
          schoolAccounts={schoolAccounts}
          appearance={appearance}
          showAuthorCredit={showAuthorCredit}
          onRegisterSchool={handleRegisterSchool}
          onSyncAccountsLookup={handleSyncAccountsLookup}
          onLoginSuccess={handleLoginSuccess}
        />
      </>
    );
  }

  // Enforce role-gated view and sub-view safety
  const effectiveView: AppView =
    !isMasterAdmin && activeView === 'schools' ? 'dashboard' : activeView;
  const effectiveHistorySub: HistorySubView =
    !isMasterAdmin && historySubView === 'offline_wakelock'
      ? 'log_siaran'
      : historySubView;
  const effectiveBackupSub: BackupSubView =
    !isMasterAdmin && backupSubView === 'cloud_sync'
      ? 'identitas'
      : backupSubView;

  // Dedicated Fullscreen Main Bell Display View
  if (effectiveView === 'display') {
    const todayList = sessionStatus.dayKey
      ? activeSchedules[sessionStatus.dayKey] ?? []
      : [];

    return (
      <>
        {showSplash && (
          <OpeningSplash
            identity={schoolIdentity}
            audioSettings={audioSettings}
            showAuthorCredit={showAuthorCredit}
            onFinish={(activated) => {
              if (activated) setAudioUnlocked(true);
              setShowSplash(false);
            }}
          />
        )}
        {authTransition && (
          <AuthLoadingOverlay
            mode={authTransition.mode}
            schoolName={authTransition.schoolName}
          />
        )}
        <BelDisplayView
          now={now}
          identity={schoolIdentity}
          status={sessionStatus}
          todayItems={todayList}
          activeProfile={activeProfile}
          masterEnabled={masterEnabled}
          backgroundKeepaliveActive={backgroundKeepaliveActive}
          isOnline={isOnline}
          isFullscreen={isFullscreen}
          playbackStage={playbackStage}
          playbackTitle={playbackTitle}
          languageMode={audioSettings.languageMode}
          voiceCharacter={audioSettings.voiceCharacter ?? 'energik_pagi'}
          onToggleMaster={() => setMasterEnabled((v) => !v)}
          onToggleFullscreen={handleToggleFullscreen}
          onExitDisplay={() => handleSelectView('dashboard')}
          onStopAudio={handleStopAudio}
          onTriggerQuick={(req) => void triggerPlayback(req)}
        />
      </>
    );
  }

  const viewTitle =
    effectiveView === 'dashboard'
      ? isMasterAdmin
        ? 'Dashboard & Studio Siaran'
        : 'Jadwal & Studio Siaran'
      : effectiveView === 'schools'
      ? 'Daftar & Konfirmasi Sekolah'
      : effectiveView === 'history'
      ? isMasterAdmin
        ? 'Riwayat & Kesiapan Offline'
        : 'Riwayat Siaran'
      : effectiveView === 'audio'
      ? 'Pengaturan Audio, Bel & Karakter Suara'
      : effectiveView === 'appearance'
      ? 'Tampilan Aplikasi & Tipografi'
      : isMasterAdmin
      ? 'Database, Identitas & Cadangan'
      : 'Identitas, Cadangan & Reset';

  const historySubMenus = getHistorySubMenus(isMasterAdmin);
  const backupSubMenus = getBackupSubMenus(isMasterAdmin);

  let currentSubMenus: SubMenuItem[] = [];
  let activeSubKey = '';
  let onSelectSubKey: (id: string) => void = () => {};

  if (effectiveView === 'dashboard') {
    currentSubMenus = DASHBOARD_SUB_MENUS;
    activeSubKey = dashboardSubView;
    onSelectSubKey = (id) => setDashboardSubView(id as DashboardSubView);
  } else if (effectiveView === 'audio') {
    currentSubMenus = AUDIO_SUB_MENUS;
    activeSubKey = audioSubView;
    onSelectSubKey = (id) => setAudioSubView(id as AudioSubView);
  } else if (effectiveView === 'history') {
    currentSubMenus = historySubMenus;
    activeSubKey = effectiveHistorySub;
    onSelectSubKey = (id) => setHistorySubView(id as HistorySubView);
  } else if (effectiveView === 'backup') {
    currentSubMenus = backupSubMenus;
    activeSubKey = effectiveBackupSub;
    onSelectSubKey = (id) => setBackupSubView(id as BackupSubView);
  }

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row relative">
      <BackgroundAccentLayer
        accent={appearance.bgAccent}
        isDark={themeMeta.isDark}
      />

      {showSplash && (
        <OpeningSplash
          identity={schoolIdentity}
          audioSettings={audioSettings}
          showAuthorCredit={showAuthorCredit}
          onFinish={(activated) => {
            if (activated) setAudioUnlocked(true);
            setShowSplash(false);
          }}
        />
      )}

      {authTransition && (
        <AuthLoadingOverlay
          mode={authTransition.mode}
          schoolName={authTransition.schoolName}
        />
      )}

      <Sidebar
        session={authSession}
        pendingSchoolsCount={pendingSchoolsCount}
        showAuthorCredit={showAuthorCredit}
        activeView={effectiveView}
        dashboardSubView={dashboardSubView}
        audioSubView={audioSubView}
        historySubView={effectiveHistorySub}
        backupSubView={effectiveBackupSub}
        onSelectView={handleSelectView}
        onSelectDashboardSub={setDashboardSubView}
        onSelectAudioSub={setAudioSubView}
        onSelectHistorySub={setHistorySubView}
        onSelectBackupSub={setBackupSubView}
        identity={schoolIdentity}
        masterEnabled={masterEnabled}
        onToggleMaster={() => setMasterEnabled((v) => !v)}
        audioUnlocked={audioUnlocked}
        isOnline={isOnline}
        swReady={swReady}
        firestoreState={syncStatus.firestoreState}
        appsScriptState={syncStatus.appsScriptState}
        onQuickEditSchool={() => {
          handleSelectView('backup');
          setBackupSubView('identitas');
        }}
        onLogout={handleLogout}
      />

      {/* Right Column: Fixed Header/Sub-Menu + Independently Scrollable Page Viewport */}
      <div className="flex-1 min-w-0 flex flex-col lg:h-full lg:overflow-hidden relative z-10">
        {/* Top Bar Contract */}
        <header className="shrink-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-5 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white truncate">
              {viewTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                Mode Offline
              </span>
            )}

            {backgroundKeepaliveActive && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                Latar Belakang Aktif
              </span>
            )}

            {isPlaying ? (
              <button
                type="button"
                onClick={handleStopAudio}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Hentikan Audio (Stop)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSelectView('display')}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-sky-500 dark:text-slate-950 px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Maximize2
                  className="h-3.5 w-3.5 text-sky-400 dark:text-slate-950"
                  aria-hidden="true"
                />
                <span className="sm:hidden">Layar Bel</span>
                <span className="hidden sm:inline">Tampilan Utama Bel (Fullscreen)</span>
              </button>
            )}
          </div>
        </header>

        {/* Sub-Menu Navigation Bar (Compact Zero-Scroll Switcher) */}
        {currentSubMenus.length > 0 && (
          <div className="shrink-0 bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2.5">
            <div
              role="tablist"
              aria-label={`Sub menu ${viewTitle}`}
              className="flex items-center gap-1.5 overflow-x-auto"
            >
              {currentSubMenus.map((sub) => {
                const isSubActive = activeSubKey === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    role="tab"
                    aria-selected={isSubActive}
                    data-testid={`submenu-${sub.id}`}
                    onClick={() => onSelectSubKey(sub.id)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSubActive
                        ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Independently Scrollable Menu Content Viewport */}
        <main
          data-testid="main-scroll-container"
          className="flex-1 overflow-y-auto p-4 sm:p-6"
        >
          <div className="max-w-7xl w-full mx-auto space-y-5">
            {audioError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-4"
              >
                <span>{audioError}</span>
                <button
                  type="button"
                  onClick={() => setAudioError(null)}
                  className="text-xs font-semibold text-red-900 dark:text-red-300 hover:underline cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            )}

            {effectiveView === 'dashboard' &&
              dashboardSubView === 'status_quick' && (
                <>
                  <ClockAndStatusPanel
                    now={now}
                    status={sessionStatus}
                    activeProfile={activeProfile}
                    masterEnabled={masterEnabled}
                    playbackStage={playbackStage}
                    playbackTitle={playbackTitle}
                    languageMode={audioSettings.languageMode}
                    onEnterFullscreenDisplay={() => handleSelectView('display')}
                  />

                  <QuickTriggersPanel
                    isPlaying={isPlaying}
                    audioSettings={audioSettings}
                    onTrigger={triggerPlayback}
                  />
                </>
              )}

            {effectiveView === 'dashboard' && dashboardSubView === 'jadwal' && (
              <ScheduleManager
                activeProfile={activeProfile}
                onSelectProfile={setActiveProfile}
                schedules={activeSchedules}
                activeDay={selectedDay}
                todayDayKey={sessionStatus.dayKey}
                activeSessionId={sessionStatus.activeSession?.id ?? null}
                onSelectDay={setSelectedDay}
                onAddClick={() => {
                  setEditingItem(null);
                  setFormOpen(true);
                }}
                onEditClick={(item) => {
                  setEditingItem(item);
                  setFormOpen(true);
                }}
                onDeleteItem={handleDeleteItem}
                onToggleItemEnabled={handleToggleItemEnabled}
                onCopyClick={() => setCopyModalOpen(true)}
                onShiftDayTime={handleShiftDayTime}
                onPreviewItem={triggerPlayback}
              />
            )}

            {effectiveView === 'dashboard' && dashboardSubView === 'studio' && (
              <CustomPagingPanel
                customPresets={customPresets}
                onBroadcast={triggerPlayback}
                onSavePreset={handleSaveCustomPreset}
                onDeletePreset={handleDeleteCustomPreset}
              />
            )}

            {effectiveView === 'schools' && isMasterAdmin && (
              <SchoolManagementPanel
                accounts={schoolAccounts}
                isSyncing={registrySyncing}
                onUpdateStatus={handleUpdateSchoolStatus}
                onDeleteAccount={handleDeleteSchoolAccount}
                onRefreshRegistry={() => void handleRefreshRegistry()}
              />
            )}

            {effectiveView === 'history' && (
              <BroadcastHistoryPanel
                activeSubMenu={effectiveHistorySub}
                isMasterAdmin={isMasterAdmin}
                logs={broadcastLog}
                onClearLogs={() => setBroadcastLog([])}
                isOnline={isOnline}
                swReady={swReady}
                wakeLockSupported={wakeLock.supported}
                wakeLockActive={wakeLock.active}
                backgroundKeepaliveActive={backgroundKeepaliveActive}
                onToggleWakeLock={() => void wakeLock.toggleWakeLock()}
              />
            )}

            {effectiveView === 'audio' && (
              <AudioSettingsPanel
                activeSubMenu={audioSubView}
                settings={audioSettings}
                onUpdateSettings={setAudioSettings}
                onPreviewChime={handlePreviewChime}
                onTestFullSequence={triggerPlayback}
              />
            )}

            {effectiveView === 'appearance' && (
              <AppearancePanel
                appearance={{ ...appearance, showAuthorCredit }}
                isMasterAdmin={isMasterAdmin}
                onUpdateAppearance={setAppearance}
                onToggleAuthorCredit={handleToggleAuthorCredit}
              />
            )}

            {effectiveView === 'backup' && (
              <BackupAndIdentityPanel
                activeSubMenu={effectiveBackupSub}
                session={authSession}
                identity={schoolIdentity}
                audioSettings={audioSettings}
                activeProfile={activeProfile}
                schedules={activeSchedules}
                profileSchedules={profileSchedules}
                customPresets={customPresets}
                appearanceSettings={appearance}
                schoolAccounts={schoolAccounts}
                syncConfig={syncConfig}
                syncStatus={syncStatus}
                isOnline={isOnline}
                onUpdateIdentity={setSchoolIdentity}
                onImportBackup={handleImportBackup}
                onResetDefaults={handleResetDefaults}
                onUpdateSyncConfig={setSyncConfig}
                onSignInGoogle={() => void handleSignInGoogle()}
                onSignOutGoogle={() => void handleSignOutGoogle()}
                onPullFromAppsScript={() => void handlePullFromAppsScript()}
              />
            )}
          </div>
        </main>
      </div>

      {/* Modals */}
      <ScheduleFormModal
        open={formOpen}
        dayLabel={selectedDay.charAt(0).toUpperCase() + selectedDay.slice(1)}
        initialItem={editingItem}
        onClose={() => {
          setFormOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveScheduleItem}
      />

      <CopyScheduleModal
        open={copyModalOpen}
        sourceDay={selectedDay}
        sourceCount={(activeSchedules[selectedDay] ?? []).length}
        onClose={() => setCopyModalOpen(false)}
        onConfirmCopy={handleConfirmCopy}
      />
    </div>
  );
}
