import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellOff, Lock, Maximize2, Radio, Square, VolumeX, WifiOff } from 'lucide-react';
import {
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_SCHOOL_IDENTITY,
  createDefaultProfileSchedules,
} from './data/defaultSchedules';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePrecisionTicker } from './hooks/usePrecisionTicker';
import { useWakeLock } from './hooks/useWakeLock';
import type {
  AlertToneChannel,
  AlertToneItemConfig,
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
  ProBillingSettings,
  ProPaymentMethodId,
  ProfileSchedulesMap,
  ScheduleItem,
  ScheduleProfileId,
  SchoolAccount,
  SchoolActivityAction,
  SchoolActivityEntry,
  SchoolApprovalStatus,
  SchoolIdentity,
  SupportChatCategory,
  SupportChatMessage,
  SyncConfig,
  SyncStatusInfo,
  WeeklySchedule,
} from './types/bell';
import { audioEngine } from './utils/audioEngine';
import {
  detectNewIncomingMessageAlert,
  detectNewNotificationAlert,
  normalizeAlertSoundPreferences,
  type NotificationSnapshot,
} from './utils/alertToneLogic';
import {
  getFontMeta,
  getThemeMeta,
} from './utils/appearanceMeta';
import {
  buildAppsScriptPayload,
  fetchActivitiesFromAppsScript,
  fetchSchoolsFromAppsScript,
  fetchSupportMessagesFromAppsScript,
  flushPendingAppsScriptSync,
  isValidAppsScriptUrl,
  loadSchoolWorkspaceFromAppsScript,
  logActivityToAppsScript,
  markSupportReadInAppsScript,
  pullFromAppsScript,
  pushToAppsScript,
  registerSchoolToAppsScript,
  resetSchoolPasswordInAppsScript,
  saveSchoolWorkspaceToAppsScript,
  sendSupportMessageToAppsScript,
  submitProPaymentToAppsScript,
  updateSchoolProStatusInAppsScript,
  updateSchoolStatusInAppsScript,
  claimProTrialToAppsScript,
} from './utils/appsScriptSync';
import {
  hashPassword,
  isMasterAdminEmail,
  normalizeUsernameSlug,
  verifySchoolPasswordResetCredentials,
} from './utils/authLogic';
import {
  applyProTrialClaim,
  computeProExpiryIso,
  isAccountEligibleForProTrial,
  isAccountProActive,
  markAccountApprovedWithTrial,
  normalizeProBillingSettings,
  resolveAccountProStatus,
  resolveEffectiveAppearance,
  resolveEffectiveAudioSettings,
  resolveEffectiveIdentity,
  resolveEffectiveProfile,
  type AllowedProofMime,
} from './utils/proTierLogic';
import {
  consumeGoogleRedirectResult,
  deleteSupportMessagesInFirestore,
  emitFirestoreSyncSignal,
  fetchSupportMessagesFromFirestore,
  getFirestoreQuotaNoticeMessage,
  getFirestoreQuotaReport,
  isFirestoreQuotaBlocked,
  markSupportThreadReadInFirestore,
  probeFirestoreLiveQuota,
  resetFirestoreQuotaBlockAndReconnect,
  sendSupportMessageToFirestore,
  signInWithGoogleOnce,
  signOutFirebase,
  subscribeAuthUser,
  subscribeFirestoreQuotaReport,
  subscribeFirestoreQuotaStatus,
  subscribeFirestoreSupportThreadMessages,
  subscribeFirestoreSupportThreads,
  subscribeFirestoreSyncSignal,
} from './utils/firebaseSync';
import type { FirestoreLiveQuotaReport } from './utils/firestoreQuotaGuard';
import {
  getDeviceSessionId,
  hybridClaimProTrial,
  hybridDeleteSchoolAccount,
  hybridDeleteSupportMessages,
  hybridFetchSupportMessages,
  hybridFetchSyncData,
  hybridLogSchoolActivity,
  hybridMarkSupportRead,
  hybridRegisterSchoolAccount,
  hybridResetSchoolPassword,
  hybridSaveGlobalSettings,
  hybridSaveWorkspace,
  hybridSendSupportMessage,
  hybridSubmitProPayment,
  hybridUpdateSchoolPro,
  hybridUpdateSchoolStatus,
  setSchoolSessionToken,
  type HybridSyncDataResponse,
} from './utils/hybridSyncClient';
import { shouldProcessSyncSignal } from './utils/hybridSyncLogic';
import {
  broadcastRealtimeEvent,
  subscribeRealtimeChannel,
} from './utils/realtimeChannel';
import {
  clearThreadSupportMessages,
  createSupportChatMessage,
  filterOutDeletedSupportMessages,
  filterReadableMessageIdsForRole,
  getUnreadCountForMaster,
  getUnreadCountForSchool,
  markThreadMessagesRead,
  mergeSupportMessages,
  removeSupportMessagesByIds,
  resolveOwnSupportSchoolId,
  sanitizeSupportId,
} from './utils/supportChatLogic';
import {
  copyDaySchedule,
  findPreBellMatch,
  formatClock24,
  formatPreBellAnnouncement,
  formatTimeHM,
  getDayKeyFromDate,
  getSessionStatus,
  resolvePreBellSoundConfig,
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
  loadDeletedSupportMessageIds,
  loadGlobalAuthorCredit,
  loadGlobalDeveloperWhatsapp,
  loadGlobalMasterLogo,
  loadGlobalOpeningSound,
  loadGlobalProBillingSettings,
  loadMasterEnabled,
  loadPendingAppsScriptPayload,
  loadProfileSchedules,
  loadSchoolAccounts,
  loadSchoolActivities,
  loadSchoolIdentity,
  loadSupportMessages,
  loadSyncConfig,
  saveActiveProfile,
  saveAppearanceSettings,
  saveAudioSettings,
  saveAuthSession,
  saveBroadcastLog,
  saveCustomPresets,
  saveDeletedSupportMessageIds,
  saveGlobalAuthorCredit,
  saveGlobalDeveloperWhatsapp,
  saveGlobalMasterLogo,
  saveGlobalOpeningSound,
  saveGlobalProBillingSettings,
  saveMasterEnabled,
  saveProfileSchedules,
  saveSchoolAccounts,
  saveSchoolActivities,
  saveSchoolIdentity,
  saveSupportMessages,
  saveSyncConfig,
  type GlobalOpeningSoundConfig,
} from './utils/storage';
import { AppearancePanel } from './components/AppearancePanel';
import { AlertTonesSettingsCard } from './components/AlertTonesSettingsCard';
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
import { type CloudSqlStatusState } from './components/DatabaseSyncPanel';
import { BelDisplayView } from './components/BelDisplayView';
import {
  BroadcastHistoryPanel,
  type HistorySubView,
} from './components/BroadcastHistoryPanel';
import { ClockAndStatusPanel } from './components/ClockAndStatusPanel';
import { CopyScheduleModal } from './components/CopyScheduleModal';
import { CustomPagingPanel } from './components/CustomPagingPanel';
import { FullscreenToggleButton } from './components/FullscreenToggleButton';
import { LoginScreen } from './components/LoginScreen';
import {
  exitDocumentFullscreen,
  isDocumentFullscreen,
  requestElementFullscreen,
  toggleAppFullscreen,
} from './utils/fullscreen';
import { MasterNotificationBar } from './components/MasterNotificationBar';
import { OpeningSplash } from './components/OpeningSplash';
import { ProModePanel } from './components/ProModePanel';
import { ProTrialOfferModal } from './components/ProTrialOfferModal';
import { ProUpgradeModal } from './components/ProUpgradeModal';
import { QuickTriggersPanel } from './components/QuickTriggersPanel';
import { ScheduleFormModal } from './components/ScheduleFormModal';
import { ScheduleManager } from './components/ScheduleManager';
import { SchoolManagementPanel } from './components/SchoolManagementPanel';
import { SupportChatPanel } from './components/SupportChatPanel';
import {
  AUDIO_SUB_MENUS,
  Sidebar,
  getBackupSubMenus,
  getDashboardSubMenus,
  getHistorySubMenus,
  getProSubMenus,
  type AppView,
  type DashboardSubView,
  type ProSubView,
  type SubMenuItem,
} from './components/Sidebar';

function generateItemId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sched-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const SPLASH_SHOWN_SESSION_KEY = 'bel_sekolah_splash_shown_v1';
const OPENING_CHIME_PLAYED_SESSION_KEY = 'bel_sekolah_opening_chime_played_v1';

function shouldSkipSplashOnBoot(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1' || params.get('nosplash') === '1') {
    return true;
  }
  try {
    return window.sessionStorage.getItem(SPLASH_SHOWN_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markSplashShownForSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SPLASH_SHOWN_SESSION_KEY, '1');
  } catch {
    // ignore storage errors
  }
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
  const byKey = new Map<string, SchoolAccount>();

  const findExistingKey = (item: SchoolAccount): string | null => {
    if (byKey.has(item.id)) return item.id;
    const itemSlug = normalizeUsernameSlug(item.username);
    for (const [k, existing] of byKey.entries()) {
      if (itemSlug && normalizeUsernameSlug(existing.username) === itemSlug) {
        return k;
      }
    }
    return null;
  };

  for (const item of local) {
    byKey.set(item.id, item);
  }
  for (const rem of remote) {
    const existingKey = findExistingKey(rem);
    if (!existingKey) {
      byKey.set(rem.id, rem);
    } else {
      const existing = byKey.get(existingKey)!;
      const existingTime = Date.parse(existing.updatedAt || existing.createdAt || '') || 0;
      const remoteTime = Date.parse(rem.updatedAt || rem.createdAt || '') || 0;
      const trialRank: Record<string, number> = {
        eligible: 1,
        claimed: 2,
        consumed: 3,
      };
      const existingTrialRank = existing.proTrialStatus
        ? trialRank[existing.proTrialStatus] ?? 0
        : 0;
      const remoteTrialRank = rem.proTrialStatus
        ? trialRank[rem.proTrialStatus] ?? 0
        : 0;
      const mergedTrialStatus =
        remoteTrialRank >= existingTrialRank
          ? rem.proTrialStatus ?? existing.proTrialStatus
          : existing.proTrialStatus;

      if (remoteTime >= existingTime || (existing.status === 'pending' && rem.status !== 'pending')) {
        const proExplicitlyCleared = rem.proStatus === 'none';
        byKey.set(existingKey, {
          ...existing,
          ...rem,
          id: existing.id || rem.id,
          npsn: rem.npsn && rem.npsn !== '00000000' ? rem.npsn : existing.npsn,
          email: rem.email || existing.email,
          phone: rem.phone || existing.phone,
          recoveryProofHash: rem.recoveryProofHash || existing.recoveryProofHash,
          proStatus: rem.proStatus ?? existing.proStatus,
          proActivatedAt: proExplicitlyCleared
            ? rem.proActivatedAt
            : rem.proActivatedAt ?? existing.proActivatedAt,
          proExpiresAt: proExplicitlyCleared
            ? rem.proExpiresAt
            : rem.proExpiresAt ?? existing.proExpiresAt,
          proTrialStatus: mergedTrialStatus,
          proTrialClaimedAt:
            rem.proTrialClaimedAt ?? existing.proTrialClaimedAt,
          proIsTrial: proExplicitlyCleared
            ? undefined
            : rem.proIsTrial ?? existing.proIsTrial,
          proRequestedAt: rem.proRequestedAt ?? existing.proRequestedAt,
          proPaymentMethod: rem.proPaymentMethod ?? existing.proPaymentMethod,
          proPaymentNote: rem.proPaymentNote ?? existing.proPaymentNote,
          proPaymentProofDataUrl:
            rem.proPaymentProofDataUrl ?? existing.proPaymentProofDataUrl,
          proPaymentProofName:
            rem.proPaymentProofName ?? existing.proPaymentProofName,
          proPaymentProofMime:
            rem.proPaymentProofMime ?? existing.proPaymentProofMime,
          proPaymentProofSizeBytes:
            rem.proPaymentProofSizeBytes ?? existing.proPaymentProofSizeBytes,
        });
      } else {
        byKey.set(existingKey, {
          ...existing,
          recoveryProofHash: existing.recoveryProofHash || rem.recoveryProofHash,
          proTrialStatus: mergedTrialStatus,
        });
      }
    }
  }
  return Array.from(byKey.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

function mergeSchoolActivities(
  local: SchoolActivityEntry[],
  remote: SchoolActivityEntry[]
): SchoolActivityEntry[] {
  const byId = new Map<string, SchoolActivityEntry>();
  for (const item of local) {
    byId.set(item.id, item);
  }
  for (const rem of remote) {
    if (!byId.has(rem.id)) {
      byId.set(rem.id, rem);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
    .slice(0, 200);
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
  const [schoolActivities, setSchoolActivities] = useState<
    SchoolActivityEntry[]
  >(() => loadSchoolActivities());
  const [supportMessages, setSupportMessages] = useState<SupportChatMessage[]>(
    () =>
      filterOutDeletedSupportMessages(
        loadSupportMessages(),
        loadDeletedSupportMessageIds()
      )
  );
  const [selectedSupportSchoolId, setSelectedSupportSchoolId] =
    useState<string>('');
  const [supportSyncing, setSupportSyncing] = useState(false);
  const [registrySyncing, setRegistrySyncing] = useState(false);

  const [showAuthorCredit, setShowAuthorCredit] = useState<boolean>(() =>
    loadGlobalAuthorCredit()
  );
  const [masterLogoDataUrl, setMasterLogoDataUrl] = useState<string | null>(
    () => loadGlobalMasterLogo()
  );
  const [openingSound, setOpeningSound] = useState<GlobalOpeningSoundConfig>(() =>
    loadGlobalOpeningSound()
  );
  const [proBillingSettings, setProBillingSettings] =
    useState<ProBillingSettings>(() => loadGlobalProBillingSettings());
  const [developerWhatsappNumber, setDeveloperWhatsappNumber] = useState<string>(
    () => loadGlobalDeveloperWhatsapp()
  );
  const [redirectLoginError, setRedirectLoginError] = useState<string | null>(
    null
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
  const [proSubView, setProSubView] = useState<ProSubView>('verifikasi');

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
  const [lockedFeatureModal, setLockedFeatureModal] = useState<string | null>(null);
  const [trialPromptSnoozedForId, setTrialPromptSnoozedForId] = useState<string | null>(null);
  const [claimingProTrial, setClaimingProTrial] = useState(false);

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
  const [quotaReport, setQuotaReport] = useState<FirestoreLiveQuotaReport>(() =>
    getFirestoreQuotaReport()
  );
  const [probingQuota, setProbingQuota] = useState(false);

  const deviceSessionId = useMemo(() => getDeviceSessionId(), []);
  const [cloudSqlStatus, setCloudSqlStatus] =
    useState<CloudSqlStatusState>('checking');
  const [lastSqlSyncAt, setLastSqlSyncAt] = useState<string | null>(null);
  const [cloudSqlError, setCloudSqlError] = useState<string | null>(null);

  const { isOnline, swReady } = useOnlineStatus();
  const wakeLock = useWakeLock();

  const lastTriggeredRef = useRef<string>('');
  const lastPreBellRef = useRef<string>('');
  const suppressCloudPushRef = useRef<boolean>(false);
  const cloudHydratedRef = useRef<boolean>(false);
  const hydratedScopeRef = useRef<string>(initialScope);
  const intentionalLogoutRef = useRef<boolean>(false);
  const lastSqlSyncTimeRef = useRef<string | null>(null);
  const lastProcessedSignalMsRef = useRef<number>(0);
  const sqlConfiguredRef = useRef<boolean>(false);
  const autoExpiredHandledRef = useRef<string>('');
  const deletedSupportIdsRef = useRef<string[]>(loadDeletedSupportMessageIds());
  const knownIncomingMsgIdsRef = useRef<{ scope: string; ids: Set<string> } | null>(
    null
  );
  const notificationSnapshotRef = useRef<{
    scope: string;
    snapshot: NotificationSnapshot;
  } | null>(null);
  const suppressInitialSyncAlertRef = useRef<boolean>(false);
  const authSessionRef = useRef<AuthSession | null>(authSession);
  authSessionRef.current = authSession;
  const handleLoginSuccessRef = useRef<
    (session: AuthSession, freshAccount?: SchoolAccount) => void
  >(() => {});

  const recordDeletedSupportIds = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const merged = Array.from(
      new Set([...deletedSupportIdsRef.current, ...ids])
    ).slice(-500);
    deletedSupportIdsRef.current = merged;
    saveDeletedSupportMessageIds(merged);
  }, []);

  const mergeActiveSupportMessages = useCallback(
    (local: SupportChatMessage[], remote: SupportChatMessage[]) => {
      const cleanedRemote = filterOutDeletedSupportMessages(
        remote,
        deletedSupportIdsRef.current
      );
      return filterOutDeletedSupportMessages(
        mergeSupportMessages(local, cleanedRemote),
        deletedSupportIdsRef.current
      );
    },
    []
  );

  const scopeKey = getScopeKey(authSession);
  const isMasterAdmin = authSession?.role === 'master_admin';

  const currentSchoolAccount = useMemo(() => {
    if (!authSession || authSession.role !== 'school_admin') return null;
    const identSlug = normalizeUsernameSlug(authSession.username);
    return (
      schoolAccounts.find(
        (acc) =>
          acc.id === authSession.schoolId ||
          acc.id === authSession.userId ||
          (identSlug && normalizeUsernameSlug(acc.username) === identSlug)
      ) ?? null
    );
  }, [authSession, schoolAccounts]);

  const nowMs = now.getTime();
  const isProActive =
    isMasterAdmin || isAccountProActive(currentSchoolAccount, nowMs);

  const effectiveProfile = useMemo(
    () => resolveEffectiveProfile(activeProfile, isProActive),
    [activeProfile, isProActive]
  );
  const effectiveAppearance = useMemo(
    () => resolveEffectiveAppearance(appearance, isProActive),
    [appearance, isProActive]
  );
  const effectiveAudioSettings = useMemo(
    () => resolveEffectiveAudioSettings(audioSettings, isProActive),
    [audioSettings, isProActive]
  );
  const effectiveIdentity = useMemo(
    () =>
      resolveEffectiveIdentity(
        schoolIdentity,
        isMasterAdmin,
        isProActive,
        currentSchoolAccount?.schoolName || authSession?.schoolName
      ),
    [
      schoolIdentity,
      isMasterAdmin,
      isProActive,
      currentSchoolAccount?.schoolName,
      authSession?.schoolName,
    ]
  );

  const settingsRef = useRef<AudioSettings>(effectiveAudioSettings);
  settingsRef.current = effectiveAudioSettings;

  const editableProfileKey: Exclude<ScheduleProfileId, 'libur'> =
    effectiveProfile === 'libur' ? 'reguler' : effectiveProfile;
  const activeSchedules: WeeklySchedule = profileSchedules[editableProfileKey];

  const themeMeta = getThemeMeta(effectiveAppearance.themeId);
  const fontMeta = getFontMeta(effectiveAppearance.fontId);

  const backgroundKeepaliveActive =
    Boolean(authSession) &&
    audioUnlocked &&
    masterEnabled &&
    (effectiveAudioSettings.backgroundKeepaliveEnabled ?? true);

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
    root.dataset.theme = effectiveAppearance.themeId;
    root.style.setProperty('--app-font-display', fontMeta.displayFamily);
    root.style.setProperty('--app-font-sans', fontMeta.sansFamily);
  }, [effectiveAppearance.themeId, themeMeta.isDark, fontMeta.displayFamily, fontMeta.sansFamily]);

  // Sync browser Fullscreen state (standard + WebKit)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFsChange = () => {
      setIsFullscreen(isDocumentFullscreen());
    };
    handleFsChange();
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  const requestAppFullscreen = useCallback(() => {
    void requestElementFullscreen();
  }, []);

  const exitAppFullscreen = useCallback(() => {
    void exitDocumentFullscreen();
  }, []);

  const handleSelectView = useCallback(
    (view: AppView) => {
      if (isMasterAdmin && view === 'display') {
        setActiveView('dashboard');
        return;
      }
      setActiveView(view);
      if (view === 'display') {
        requestAppFullscreen();
      }
    },
    [isMasterAdmin, requestAppFullscreen]
  );

  const handleToggleFullscreen = useCallback(() => {
    void toggleAppFullscreen();
  }, []);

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

  useEffect(() => {
    saveSchoolActivities(schoolActivities);
  }, [schoolActivities]);

  useEffect(() => {
    saveSupportMessages(supportMessages);
  }, [supportMessages]);

  // Same-origin cross-tab realtime channel (BroadcastChannel + storage events)
  useEffect(() => {
    return subscribeRealtimeChannel({
      onSupportMessages: (incoming) => {
        if (incoming.length > 0) {
          setSupportMessages((prev) => mergeActiveSupportMessages(prev, incoming));
        } else {
          setSupportMessages(
            filterOutDeletedSupportMessages(
              loadSupportMessages(),
              deletedSupportIdsRef.current
            )
          );
        }
      },
      onSupportRead: (schoolId, readerRole) => {
        setSupportMessages((prev) => {
          const res = markThreadMessagesRead(prev, schoolId, readerRole);
          return res.changedIds.length > 0 ? res.next : prev;
        });
      },
      onSupportDeleted: (schoolId, messageIds, clearAll) => {
        recordDeletedSupportIds(messageIds);
        setSupportMessages((prev) => {
          const next = clearAll
            ? clearThreadSupportMessages(prev, schoolId).next
            : removeSupportMessagesByIds(prev, schoolId, messageIds).next;
          saveSupportMessages(next);
          return next;
        });
      },
      onSchoolAccounts: (incoming) => {
        if (incoming.length > 0) {
          setSchoolAccounts((prev) => mergeSchoolAccounts(prev, incoming));
        } else {
          setSchoolAccounts(loadSchoolAccounts());
        }
      },
    });
  }, [mergeActiveSupportMessages, recordDeletedSupportIds]);

  useEffect(() => {
    saveGlobalMasterLogo(masterLogoDataUrl);
  }, [masterLogoDataUrl]);

  useEffect(() => {
    saveGlobalOpeningSound(openingSound);
  }, [openingSound]);

  useEffect(() => {
    saveGlobalProBillingSettings(proBillingSettings);
  }, [proBillingSettings]);

  const applyGlobalRemote = useCallback(
    (remote: {
      showAuthorCredit?: boolean;
      masterLogoDataUrl?: string | null;
      openingSoundPreset?: ChimePresetId;
      openingSoundDataUrl?: string | null;
      openingSoundName?: string | null;
      appsScriptUrl?: string;
      spreadsheetUrl?: string;
      proBillingSettings?: ProBillingSettings;
      developerWhatsappNumber?: string;
    }) => {
      if (typeof remote.showAuthorCredit === 'boolean') {
        setShowAuthorCredit(remote.showAuthorCredit);
        saveGlobalAuthorCredit(remote.showAuthorCredit);
        setAppearance((prev) => ({
          ...prev,
          showAuthorCredit: remote.showAuthorCredit!,
        }));
      }
      if (remote.masterLogoDataUrl !== undefined) {
        setMasterLogoDataUrl(remote.masterLogoDataUrl ?? null);
        saveGlobalMasterLogo(remote.masterLogoDataUrl ?? null);
      }
      if (
        remote.openingSoundPreset !== undefined ||
        remote.openingSoundDataUrl !== undefined ||
        remote.openingSoundName !== undefined
      ) {
        setOpeningSound((prev) => {
          const next: GlobalOpeningSoundConfig = {
            preset: remote.openingSoundPreset ?? prev.preset,
            dataUrl:
              remote.openingSoundDataUrl !== undefined
                ? remote.openingSoundDataUrl
                : prev.dataUrl,
            name:
              remote.openingSoundName !== undefined
                ? remote.openingSoundName
                : prev.name,
          };
          saveGlobalOpeningSound(next);
          return next;
        });
      }
      if (remote.proBillingSettings !== undefined) {
        const normalized = normalizeProBillingSettings(remote.proBillingSettings);
        setProBillingSettings(normalized);
        saveGlobalProBillingSettings(normalized);
      }
      if (typeof remote.developerWhatsappNumber === 'string') {
        setDeveloperWhatsappNumber(remote.developerWhatsappNumber);
        saveGlobalDeveloperWhatsapp(remote.developerWhatsappNumber);
      }
      if (remote.appsScriptUrl || remote.spreadsheetUrl) {
        setSyncConfig((prev) => ({
          ...prev,
          appsScriptUrl: prev.appsScriptUrl || remote.appsScriptUrl || '',
          spreadsheetUrl: prev.spreadsheetUrl || remote.spreadsheetUrl || '',
        }));
      }
    },
    []
  );

  const applyHybridSyncData = useCallback(
    (res: HybridSyncDataResponse) => {
      sqlConfiguredRef.current = res.configured;
      if (!res.configured) {
        setCloudSqlStatus('unconfigured');
        setCloudSqlError(null);
        return;
      }
      if (!res.available) {
        setCloudSqlStatus('error');
        setCloudSqlError(res.error ?? 'Gagal memuat pembaruan dari Cloud SQL.');
        return;
      }

      setCloudSqlStatus('connected');
      setCloudSqlError(null);
      setLastSqlSyncAt(formatClock24(new Date()));
      lastSqlSyncTimeRef.current = res.serverTime;

      const isInitialCloudHydration = !cloudHydratedRef.current;
      if (isInitialCloudHydration) {
        suppressInitialSyncAlertRef.current = true;
        window.setTimeout(() => {
          suppressInitialSyncAlertRef.current = false;
        }, 50);
      }

      if (res.globalSettings) {
        applyGlobalRemote(res.globalSettings);
      }
      if (res.accounts.length > 0) {
        setSchoolAccounts((prev) => mergeSchoolAccounts(prev, res.accounts));
      }
      if (res.activities.length > 0) {
        setSchoolActivities((prev) => mergeSchoolActivities(prev, res.activities));
      }
      if (res.supportMessages.length > 0) {
        setSupportMessages((prev) =>
          mergeActiveSupportMessages(prev, res.supportMessages)
        );
      }

      const activeSession = authSessionRef.current;
      const expectedWorkspaceId =
        activeSession?.role === 'master_admin'
          ? 'master'
          : activeSession?.role === 'school_admin'
          ? activeSession.schoolId || activeSession.userId
          : null;

      if (
        res.workspace &&
        expectedWorkspaceId &&
        res.workspace.schoolId === expectedWorkspaceId
      ) {
        const ws = res.workspace;
        suppressCloudPushRef.current = true;
        if (ws.schoolIdentity) {
          setSchoolIdentity((prev) => ({
            ...prev,
            ...ws.schoolIdentity,
          }));
        }
        if (ws.activeProfile) {
          setActiveProfile(ws.activeProfile);
        }
        if (typeof ws.masterEnabled === 'boolean') {
          setMasterEnabled(ws.masterEnabled);
        }
        if (ws.audioSettings) {
          setAudioSettings((prev) => ({
            ...prev,
            ...ws.audioSettings,
            alertTones: ws.audioSettings?.alertTones
              ? normalizeAlertSoundPreferences(ws.audioSettings.alertTones)
              : prev.alertTones,
          }));
        }
        if (
          ws.profileSchedules?.reguler &&
          ws.profileSchedules?.ujian &&
          ws.profileSchedules?.ramadhan
        ) {
          setProfileSchedules({
            reguler: ws.profileSchedules.reguler,
            ujian: ws.profileSchedules.ujian,
            ramadhan: ws.profileSchedules.ramadhan,
          });
        } else if (ws.profileSchedules) {
          setProfileSchedules((prev) => ({
            ...prev,
            ...ws.profileSchedules,
          }));
        }
        if (Array.isArray(ws.customPresets)) {
          setCustomPresets(ws.customPresets);
        }
        if (Array.isArray(ws.broadcastLog)) {
          setBroadcastLog(ws.broadcastLog);
        }
        if (ws.appearanceSettings) {
          setAppearance((prev) => ({
            ...prev,
            ...ws.appearanceSettings,
            showAuthorCredit:
              typeof res.globalSettings?.showAuthorCredit === 'boolean'
                ? res.globalSettings.showAuthorCredit
                : prev.showAuthorCredit,
          }));
        }
        if (ws.syncConfig) {
          setSyncConfig((prev) => ({
            appsScriptUrl: ws.syncConfig?.appsScriptUrl || prev.appsScriptUrl,
            spreadsheetUrl: ws.syncConfig?.spreadsheetUrl || prev.spreadsheetUrl,
            autoSyncEnabled:
              typeof ws.syncConfig?.autoSyncEnabled === 'boolean'
                ? ws.syncConfig.autoSyncEnabled
                : prev.autoSyncEnabled,
          }));
        }
        window.setTimeout(() => {
          suppressCloudPushRef.current = false;
        }, 1700);
      }
    },
    [applyGlobalRemote]
  );

  const pullHybridSyncData = useCallback(
    async (full = false, forceProbe = false): Promise<HybridSyncDataResponse> => {
      const res = await hybridFetchSyncData(
        full ? null : lastSqlSyncTimeRef.current,
        { forceProbe }
      );
      applyHybridSyncData(res);
      return res;
    },
    [applyHybridSyncData]
  );

  const triggerGlobalSyncSignal = useCallback(() => {
    void emitFirestoreSyncSignal(deviceSessionId);
  }, [deviceSessionId]);

  // Hybrid Step 1: Initial Load from Cloud SQL PostgreSQL via Netlify Function
  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    void pullHybridSyncData(true).then(() => {
      if (active) {
        cloudHydratedRef.current = true;
      }
    });
    return () => {
      active = false;
    };
  }, [
    isOnline,
    authSession?.role,
    authSession?.schoolId,
    firebaseUid,
    pullHybridSyncData,
  ]);

  // Hybrid Step 3: Realtime Firestore Signal Listener (sync_signals/global ONLY)
  const hasSyncSession = Boolean(authSession || firebaseUid);
  useEffect(() => {
    if (!isOnline || !hasSyncSession) return;
    const unsub = subscribeFirestoreSyncSignal(
      (signal) => {
        if (
          !shouldProcessSyncSignal({
            signalUpdatedBy: signal.updatedBy,
            signalLastUpdatedMs: signal.lastUpdatedMs,
            ownDeviceId: deviceSessionId,
            lastProcessedSignalMs: lastProcessedSignalMsRef.current,
          })
        ) {
          return;
        }
        lastProcessedSignalMsRef.current = signal.lastUpdatedMs;
        void pullHybridSyncData(false);
      },
      () => {
        // Quota or permission signal listener error handled gracefully (SQL poll continues)
      }
    );
    return () => unsub();
  }, [isOnline, hasSyncSession, deviceSessionId, pullHybridSyncData]);

  // Background incremental Cloud SQL poll (?since=) for non-Firebase clients & safety
  useEffect(() => {
    if (!isOnline || cloudSqlStatus !== 'connected') return;
    const intervalMs = activeView === 'support' ? 4000 : 12000;
    const timer = window.setInterval(() => {
      void pullHybridSyncData(false);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isOnline, cloudSqlStatus, activeView, pullHybridSyncData]);

  // Cross-device automatic Apps Script sync on boot & online (Fallback if Cloud SQL not yet configured)
  const bootAppsScriptUrl = syncConfig.appsScriptUrl;
  useEffect(() => {
    if (!isOnline || !isValidAppsScriptUrl(bootAppsScriptUrl)) return;

    let cancelled = false;
    const syncCrossDeviceBoot = async () => {
      try {
        const [schoolsRes, activitiesRes] = await Promise.all([
          fetchSchoolsFromAppsScript(bootAppsScriptUrl),
          fetchActivitiesFromAppsScript(bootAppsScriptUrl),
        ]);
        if (cancelled) return;

        if (schoolsRes.ok) {
          if (schoolsRes.accounts.length > 0) {
            setSchoolAccounts((prev) =>
              mergeSchoolAccounts(prev, schoolsRes.accounts)
            );
          }
          if (typeof schoolsRes.showAuthorCredit === 'boolean') {
            setShowAuthorCredit(schoolsRes.showAuthorCredit);
            saveGlobalAuthorCredit(schoolsRes.showAuthorCredit);
          }
          if (schoolsRes.masterLogoDataUrl) {
            setMasterLogoDataUrl(schoolsRes.masterLogoDataUrl);
            saveGlobalMasterLogo(schoolsRes.masterLogoDataUrl);
          }
          if (schoolsRes.openingSoundPreset || schoolsRes.openingSoundDataUrl) {
            setOpeningSound((prev) => {
              const next: GlobalOpeningSoundConfig = {
                preset: schoolsRes.openingSoundPreset ?? prev.preset,
                dataUrl:
                  schoolsRes.openingSoundDataUrl !== undefined
                    ? schoolsRes.openingSoundDataUrl
                    : prev.dataUrl,
                name:
                  schoolsRes.openingSoundName !== undefined
                    ? schoolsRes.openingSoundName
                    : prev.name,
              };
              saveGlobalOpeningSound(next);
              return next;
            });
          }
          if (schoolsRes.proBillingSettings) {
            const normalized = normalizeProBillingSettings(
              schoolsRes.proBillingSettings
            );
            setProBillingSettings(normalized);
            saveGlobalProBillingSettings(normalized);
          }
          if (typeof schoolsRes.developerWhatsappNumber === 'string') {
            setDeveloperWhatsappNumber(schoolsRes.developerWhatsappNumber);
            saveGlobalDeveloperWhatsapp(schoolsRes.developerWhatsappNumber);
          }
        }

        if (activitiesRes.ok && activitiesRes.activities.length > 0) {
          setSchoolActivities((prev) =>
            mergeSchoolActivities(prev, activitiesRes.activities)
          );
        }

        if (authSession?.role === 'school_admin' && authSession.schoolId) {
          const wsRes = await loadSchoolWorkspaceFromAppsScript(
            bootAppsScriptUrl,
            authSession.schoolId
          );
          if (!cancelled && wsRes.ok && wsRes.workspace) {
            const ws = wsRes.workspace;
            suppressCloudPushRef.current = true;
            if (ws.schoolIdentity) {
              setSchoolIdentity((prev) => ({
                ...prev,
                ...ws.schoolIdentity,
              }));
            }
            if (ws.activeProfile) {
              setActiveProfile(ws.activeProfile);
            }
            if (typeof ws.masterEnabled === 'boolean') {
              setMasterEnabled(ws.masterEnabled);
            }
            if (ws.audioSettings) {
              setAudioSettings((prev) => ({
                ...prev,
                ...ws.audioSettings,
              }));
            }
            if (ws.profileSchedules) {
              setProfileSchedules(ws.profileSchedules);
            }
            if (Array.isArray(ws.customPresets)) {
              setCustomPresets(ws.customPresets);
            }
            window.setTimeout(() => {
              suppressCloudPushRef.current = false;
            }, 1700);
          }
        }
      } catch {
        // Silent offline / transient fallback
      }
    };

    void syncCrossDeviceBoot();
    return () => {
      cancelled = true;
    };
  }, [isOnline, bootAppsScriptUrl, authSession?.role, authSession?.schoolId]);

  // Surface Firestore quota-exceeded circuit breaker state cleanly in UI
  useEffect(() => {
    if (isFirestoreQuotaBlocked()) {
      setSyncStatus((prev) => ({
        ...prev,
        firestoreState: 'error',
        firestoreError: getFirestoreQuotaNoticeMessage(),
      }));
    }
    const unsubQuotaStatus = subscribeFirestoreQuotaStatus((blocked, notice) => {
      if (blocked && notice) {
        setSyncStatus((prev) => ({
          ...prev,
          firestoreState: 'error',
          firestoreError: notice,
        }));
      } else if (!blocked) {
        setSyncStatus((prev) => ({
          ...prev,
          firestoreError: null,
          firestoreState: firebaseUid ? 'synced' : 'needs_auth',
        }));
      }
    });
    const unsubQuotaReport = subscribeFirestoreQuotaReport((nextReport) => {
      setQuotaReport(nextReport);
    });
    return () => {
      unsubQuotaStatus();
      unsubQuotaReport();
    };
  }, [firebaseUid]);

  // Run a session-guarded live Firebase quota check when Master Admin opens Cloud SQL, Sinyal & Sheets
  useEffect(() => {
    if (
      !isMasterAdmin ||
      !isOnline ||
      activeView !== 'backup' ||
      backupSubView !== 'cloud_sync'
    ) {
      return;
    }
    let active = true;
    setProbingQuota(true);
    void probeFirestoreLiveQuota(firebaseUid, {
      checkWrite: Boolean(firebaseUid),
      forceWriteProbe: false,
    }).finally(() => {
      if (active) setProbingQuota(false);
    });
    return () => {
      active = false;
    };
  }, [isMasterAdmin, isOnline, activeView, backupSubView, firebaseUid]);

  // Firebase Auth Listener (Authentication & Firestore Signal Identity ONLY)
  useEffect(() => {
    const unsubAuth = subscribeAuthUser((user) => {
      if (!user || !isMasterAdminEmail(user.email)) {
        setFirebaseUid(null);
        setSyncStatus((prev) => ({
          ...prev,
          firestoreState: isFirestoreQuotaBlocked() ? 'error' : 'needs_auth',
          firestoreUserEmail: null,
        }));
        return;
      }

      setFirebaseUid(user.uid);
      setSyncStatus((prev) => ({
        ...prev,
        firestoreState: isFirestoreQuotaBlocked() ? 'error' : 'synced',
        firestoreUserEmail: user.email ?? user.uid,
        firestoreLastSyncedAt: formatClock24(new Date()),
        firestoreError: isFirestoreQuotaBlocked()
          ? getFirestoreQuotaNoticeMessage()
          : null,
      }));

      // Fallback session restore on mobile/tablet if Google OAuth redirect returned without getRedirectResult()
      if (!authSessionRef.current && !intentionalLogoutRef.current) {
        window.setTimeout(() => {
          if (!authSessionRef.current && !intentionalLogoutRef.current) {
            handleLoginSuccessRef.current({
              role: 'master_admin',
              userId: user.uid,
              username: user.email ?? 'admin',
              email: user.email ?? '',
              schoolName: 'Pusat Kontrol Sistem Bel',
              loggedInAt: new Date().toISOString(),
            });
          }
        }, 120);
      }
    });

    return () => unsubAuth();
  }, []);

  // Automatic Debounced Sync -> Cloud SQL PostgreSQL (Master Admin & School Admin Workspaces)
  useEffect(() => {
    if (
      !authSession ||
      !isOnline ||
      !sqlConfiguredRef.current ||
      !cloudHydratedRef.current ||
      !syncConfig.autoSyncEnabled ||
      suppressCloudPushRef.current
    ) {
      return;
    }

    const targetWorkspaceId =
      authSession.role === 'master_admin'
        ? 'master'
        : authSession.schoolId || authSession.userId;
    if (!targetWorkspaceId) return;

    const timer = window.setTimeout(async () => {
      const res = await hybridSaveWorkspace({
        schoolId: targetWorkspaceId,
        schoolIdentity,
        activeProfile,
        masterEnabled,
        audioSettings,
        profileSchedules,
        customPresets,
        broadcastLog: broadcastLog.slice(0, 60),
        appearanceSettings: appearance,
        syncConfig,
      });
      if (res.ok) {
        setCloudSqlStatus('connected');
        setLastSqlSyncAt(formatClock24(new Date()));
        setCloudSqlError(null);
        triggerGlobalSyncSignal();
      } else if (res.configured && res.error) {
        setCloudSqlError(res.error);
      }
    }, 1400);

    return () => window.clearTimeout(timer);
  }, [
    authSession,
    isOnline,
    syncConfig,
    schoolIdentity,
    activeProfile,
    masterEnabled,
    audioSettings,
    profileSchedules,
    customPresets,
    broadcastLog,
    appearance,
    triggerGlobalSyncSignal,
  ]);

  // Automatic Debounced Sync -> Google Apps Script & Google Spreadsheet (Master Admin Fallback)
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
        masterLogoDataUrl,
        openingSoundPreset: openingSound.preset,
        openingSoundDataUrl: openingSound.dataUrl,
        openingSoundName: openingSound.name,
        schoolAccounts,
        schoolActivities,
        proBillingSettings,
        developerWhatsappNumber,
        supportMessages: supportMessages.slice(-200),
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
    masterLogoDataUrl,
    openingSound,
    schoolAccounts,
    schoolActivities,
    proBillingSettings,
    developerWhatsappNumber,
    isOnline,
  ]);

  // Automatic Debounced Cross-Device Sync for School Admin Workspace -> Apps Script
  useEffect(() => {
    if (
      !authSession ||
      authSession.role !== 'school_admin' ||
      !authSession.schoolId ||
      !syncConfig.autoSyncEnabled ||
      !isValidAppsScriptUrl(syncConfig.appsScriptUrl) ||
      suppressCloudPushRef.current
    ) {
      return;
    }

    const schoolId = authSession.schoolId;
    const timer = window.setTimeout(async () => {
      setSyncStatus((prev) => ({
        ...prev,
        appsScriptState: isOnline ? 'syncing' : 'offline_queued',
      }));
      const res = await saveSchoolWorkspaceToAppsScript(
        syncConfig.appsScriptUrl,
        {
          schoolId,
          schoolUsername: authSession.username,
          schoolIdentity,
          activeProfile,
          masterEnabled,
          audioSettings,
          profileSchedules,
          customPresets,
          broadcastLog: broadcastLog.slice(0, 40),
          syncedAt: new Date().toISOString(),
        }
      );
      if (res.ok) {
        setSyncStatus((prev) => ({
          ...prev,
          appsScriptState: 'synced',
          appsScriptLastSyncedAt: formatClock24(new Date()),
          appsScriptError: null,
        }));
      }
    }, 1400);

    return () => window.clearTimeout(timer);
  }, [
    authSession,
    syncConfig.autoSyncEnabled,
    syncConfig.appsScriptUrl,
    schoolIdentity,
    activeProfile,
    masterEnabled,
    audioSettings,
    profileSchedules,
    customPresets,
    broadcastLog,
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
      const { redirected } = await signInWithGoogleOnce();
      if (redirected) return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isUnauthorizedDomain = msg.includes('unauthorized-domain');
      const host =
        typeof window !== 'undefined' ? window.location.hostname : '';
      setSyncStatus((prev) => ({
        ...prev,
        firestoreState: 'error',
        firestoreError: isUnauthorizedDomain
          ? `Domain "${host}" belum didaftarkan di Firebase Console → Authentication → Settings → Authorized Domains.`
          : msg,
      }));
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    await signOutFirebase();
  }, []);

  const handleRetryFirestoreQuota = useCallback(async () => {
    setSyncStatus((prev) => ({
      ...prev,
      firestoreState: 'syncing',
      firestoreError: null,
    }));
    await resetFirestoreQuotaBlockAndReconnect();
    const report = await probeFirestoreLiveQuota(firebaseUid, {
      checkWrite: Boolean(firebaseUid),
      forceWriteProbe: true,
    });
    setQuotaReport(report);
    if (report.overallStatus === 'available' && firebaseUid) {
      setSyncStatus((prev) => ({
        ...prev,
        firestoreState: 'synced',
        firestoreLastSyncedAt: formatClock24(new Date()),
        firestoreError: null,
      }));
    }
  }, [firebaseUid]);

  const handleProbeFirestoreQuota = useCallback(async () => {
    setProbingQuota(true);
    try {
      const report = await probeFirestoreLiveQuota(firebaseUid, {
        checkWrite: Boolean(firebaseUid),
        forceWriteProbe: true,
      });
      setQuotaReport(report);
      if (
        report.overallStatus === 'write_exhausted' ||
        report.overallStatus === 'read_exhausted'
      ) {
        setSyncStatus((prev) => ({
          ...prev,
          firestoreState: 'error',
          firestoreError: report.detailMessage,
        }));
      } else if (report.overallStatus === 'available' && firebaseUid) {
        setSyncStatus((prev) => ({
          ...prev,
          firestoreState: 'synced',
          firestoreError: null,
          firestoreLastSyncedAt: formatClock24(new Date()),
        }));
      }
    } finally {
      setProbingQuota(false);
    }
  }, [firebaseUid]);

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
      if (res.data.masterLogoDataUrl !== undefined) {
        setMasterLogoDataUrl(res.data.masterLogoDataUrl ?? null);
        saveGlobalMasterLogo(res.data.masterLogoDataUrl ?? null);
      }
      if (res.data.openingSoundPreset || res.data.openingSoundDataUrl) {
        setOpeningSound((prev) => {
          const next: GlobalOpeningSoundConfig = {
            preset: res.data?.openingSoundPreset ?? prev.preset,
            dataUrl:
              res.data?.openingSoundDataUrl !== undefined
                ? res.data.openingSoundDataUrl
                : prev.dataUrl,
            name:
              res.data?.openingSoundName !== undefined
                ? res.data.openingSoundName
                : prev.name,
          };
          saveGlobalOpeningSound(next);
          return next;
        });
      }
      if (Array.isArray(res.data.schoolAccounts)) {
        setSchoolAccounts((prev) =>
          mergeSchoolAccounts(prev, res.data?.schoolAccounts ?? [])
        );
      }
      if (Array.isArray(res.data.schoolActivities)) {
        setSchoolActivities((prev) =>
          mergeSchoolActivities(prev, res.data?.schoolActivities ?? [])
        );
      }
      if (res.data.proBillingSettings) {
        const normalized = normalizeProBillingSettings(
          res.data.proBillingSettings
        );
        setProBillingSettings(normalized);
        saveGlobalProBillingSettings(normalized);
      }
      if (typeof res.data.developerWhatsappNumber === 'string') {
        setDeveloperWhatsappNumber(res.data.developerWhatsappNumber);
        saveGlobalDeveloperWhatsapp(res.data.developerWhatsappNumber);
      }
      if (Array.isArray(res.data.supportMessages)) {
        setSupportMessages((prev) =>
          mergeActiveSupportMessages(prev, res.data?.supportMessages ?? [])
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

  // Activity tracker for every School Admin action
  const recordSchoolActivity = useCallback(
    (
      actionType: SchoolActivityAction,
      description: string,
      sessionOverride?: AuthSession | null
    ) => {
      const targetSession = sessionOverride ?? authSession;
      if (!targetSession || targetSession.role !== 'school_admin') return;

      const stamp = new Date();
      const entry: SchoolActivityEntry = {
        id: generateItemId(),
        schoolId: targetSession.schoolId || targetSession.userId,
        schoolName: targetSession.schoolName || 'Sekolah',
        username: targetSession.username,
        actionType,
        description,
        timestamp: stamp.toISOString(),
        timeLabel: formatClock24(stamp),
      };

      setSchoolActivities((prev) => [entry, ...prev].slice(0, 200));

      if (isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
        void logActivityToAppsScript(syncConfig.appsScriptUrl, entry);
      }
      if (isOnline && sqlConfiguredRef.current) {
        void hybridLogSchoolActivity(entry).then((res) => {
          if (res.ok) triggerGlobalSyncSignal();
        });
      }
    },
    [authSession, syncConfig.appsScriptUrl, isOnline, triggerGlobalSyncSignal]
  );

  // Auth & School Registry Handlers
  const resolveActiveAppsScriptUrl = useCallback(async (): Promise<string> => {
    if (isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
      return syncConfig.appsScriptUrl;
    }
    if (!isOnline) return '';
    try {
      const sqlRes = await pullHybridSyncData(false);
      const fetchedUrl = sqlRes.globalSettings?.appsScriptUrl?.trim() ?? '';
      if (isValidAppsScriptUrl(fetchedUrl)) {
        return fetchedUrl;
      }
    } catch {
      // Ignore network fallback failure
    }
    return '';
  }, [isOnline, syncConfig.appsScriptUrl, pullHybridSyncData]);

  const handleRegisterSchool = useCallback(
    async (newAccount: SchoolAccount) => {
      setSchoolAccounts((prev) => [newAccount, ...prev]);
      broadcastRealtimeEvent({
        type: 'school_accounts_updated',
        accounts: [newAccount],
      });
      if (isOnline) {
        const sqlRes = await hybridRegisterSchoolAccount(newAccount);
        if (sqlRes.ok) {
          if (sqlRes.account) {
            setSchoolAccounts((prev) => mergeSchoolAccounts(prev, [sqlRes.account!]));
          }
          triggerGlobalSyncSignal();
        }
      }
      const resolvedUrl = await resolveActiveAppsScriptUrl();
      if (isOnline && isValidAppsScriptUrl(resolvedUrl)) {
        await registerSchoolToAppsScript(resolvedUrl, newAccount).catch(() => {});
      }
    },
    [resolveActiveAppsScriptUrl, isOnline, triggerGlobalSyncSignal]
  );

  const handleSyncAccountsLookup = useCallback(
    async (_identifier?: string): Promise<SchoolAccount[]> => {
      let merged = loadSchoolAccounts();

      if (isOnline) {
        const sqlRes = await pullHybridSyncData(true).catch(() => null);
        if (sqlRes?.available && sqlRes.accounts.length > 0) {
          merged = mergeSchoolAccounts(merged, sqlRes.accounts);
        }
      }

      const resolvedUrl = await resolveActiveAppsScriptUrl();
      if (isOnline && isValidAppsScriptUrl(resolvedUrl)) {
        const res = await fetchSchoolsFromAppsScript(resolvedUrl);
        if (res.ok) {
          merged = mergeSchoolAccounts(merged, res.accounts);
          if (typeof res.showAuthorCredit === 'boolean') {
            setShowAuthorCredit(res.showAuthorCredit);
            saveGlobalAuthorCredit(res.showAuthorCredit);
          }
          if (res.masterLogoDataUrl) {
            setMasterLogoDataUrl(res.masterLogoDataUrl);
            saveGlobalMasterLogo(res.masterLogoDataUrl);
          }
          if (res.openingSoundPreset || res.openingSoundDataUrl) {
            setOpeningSound((prev) => {
              const next: GlobalOpeningSoundConfig = {
                preset: res.openingSoundPreset ?? prev.preset,
                dataUrl:
                  res.openingSoundDataUrl !== undefined
                    ? res.openingSoundDataUrl
                    : prev.dataUrl,
                name:
                  res.openingSoundName !== undefined
                    ? res.openingSoundName
                    : prev.name,
              };
              saveGlobalOpeningSound(next);
              return next;
            });
          }
          if (res.proBillingSettings) {
            const normalized = normalizeProBillingSettings(
              res.proBillingSettings
            );
            setProBillingSettings(normalized);
            saveGlobalProBillingSettings(normalized);
          }
          if (typeof res.developerWhatsappNumber === 'string') {
            setDeveloperWhatsappNumber(res.developerWhatsappNumber);
            saveGlobalDeveloperWhatsapp(res.developerWhatsappNumber);
          }
        }
      }

      setSchoolAccounts(merged);
      return merged;
    },
    [isOnline, resolveActiveAppsScriptUrl, pullHybridSyncData]
  );

  const handleRefreshRegistry = useCallback(async () => {
    setRegistrySyncing(true);
    try {
      let merged = loadSchoolAccounts();
      let mergedActs = loadSchoolActivities();
      if (isOnline) {
        const sqlRes = await pullHybridSyncData(true).catch(() => null);
        if (sqlRes?.available) {
          merged = mergeSchoolAccounts(merged, sqlRes.accounts);
          mergedActs = mergeSchoolActivities(mergedActs, sqlRes.activities);
        }
      }
      const resolvedUrl = await resolveActiveAppsScriptUrl();
      if (isOnline && isValidAppsScriptUrl(resolvedUrl)) {
        const [sheetRes, actRes] = await Promise.all([
          fetchSchoolsFromAppsScript(resolvedUrl),
          fetchActivitiesFromAppsScript(resolvedUrl),
        ]);
        if (sheetRes.ok) {
          merged = mergeSchoolAccounts(merged, sheetRes.accounts);
          if (sheetRes.proBillingSettings) {
            const normalized = normalizeProBillingSettings(
              sheetRes.proBillingSettings
            );
            setProBillingSettings(normalized);
            saveGlobalProBillingSettings(normalized);
          }
          if (typeof sheetRes.developerWhatsappNumber === 'string') {
            setDeveloperWhatsappNumber(sheetRes.developerWhatsappNumber);
            saveGlobalDeveloperWhatsapp(sheetRes.developerWhatsappNumber);
          }
        }
        if (actRes.ok) {
          mergedActs = mergeSchoolActivities(mergedActs, actRes.activities);
        }
      }
      setSchoolAccounts(merged);
      setSchoolActivities(mergedActs);
    } finally {
      setRegistrySyncing(false);
    }
  }, [isOnline, resolveActiveAppsScriptUrl, pullHybridSyncData]);

  const handleUpdateSchoolStatus = useCallback(
    (schoolId: string, nextStatus: SchoolApprovalStatus) => {
      const nowIso = new Date().toISOString();
      const target = schoolAccounts.find((acc) => acc.id === schoolId);
      const updatedAccount: SchoolAccount | null = target
        ? nextStatus === 'approved'
          ? markAccountApprovedWithTrial(target, nowIso)
          : {
              ...target,
              status: nextStatus,
              updatedAt: nowIso,
            }
        : null;

      setSchoolAccounts((prev) =>
        prev.map((acc) => {
          if (acc.id !== schoolId) return acc;
          return nextStatus === 'approved'
            ? markAccountApprovedWithTrial(acc, nowIso)
            : {
                ...acc,
                status: nextStatus,
                updatedAt: nowIso,
              };
        })
      );

      if (updatedAccount) {
        broadcastRealtimeEvent({
          type: 'school_accounts_updated',
          accounts: [updatedAccount],
        });
      }
      if (isOnline && sqlConfiguredRef.current) {
        void hybridUpdateSchoolStatus(schoolId, nextStatus).then((res) => {
          if (res.ok) {
            if (res.account) {
              setSchoolAccounts((prev) => mergeSchoolAccounts(prev, [res.account!]));
            }
            triggerGlobalSyncSignal();
          }
        });
      }
      if (isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
        void updateSchoolStatusInAppsScript(
          syncConfig.appsScriptUrl,
          schoolId,
          nextStatus,
          updatedAccount?.proTrialStatus
        );
      }
    },
    [schoolAccounts, isOnline, syncConfig.appsScriptUrl, triggerGlobalSyncSignal]
  );

  const handleResetSchoolPassword = useCallback(
    async (input: {
      username: string;
      npsn: string;
      email: string;
      newPassword: string;
    }): Promise<{ ok: boolean; message: string }> => {
      const nextPasswordHash = await hashPassword(input.newPassword);

      if (isOnline) {
        const sqlRes = await hybridResetSchoolPassword({
          username: input.username.trim(),
          npsn: input.npsn.trim(),
          email: input.email.trim().toLowerCase(),
          newPasswordHash: nextPasswordHash,
        });
        if (sqlRes.configured) {
          if (!sqlRes.ok) {
            return {
              ok: false,
              message:
                sqlRes.error ||
                'Kombinasi Username, NPSN, dan Email tidak cocok dengan data pendaftaran sekolah.',
            };
          }
          if (sqlRes.account) {
            setSchoolAccounts((prev) =>
              mergeSchoolAccounts(prev, [sqlRes.account!])
            );
            broadcastRealtimeEvent({
              type: 'school_accounts_updated',
              accounts: [sqlRes.account],
            });
          }
          triggerGlobalSyncSignal();
          return {
            ok: true,
            message:
              'Password berhasil diperbarui! Silakan masuk menggunakan username dan password baru Anda.',
          };
        }
      }

      const freshAccounts = await handleSyncAccountsLookup(input.username);
      const cleanUsernameSlug = normalizeUsernameSlug(input.username);
      const matched = freshAccounts.find(
        (acc) => normalizeUsernameSlug(acc.username) === cleanUsernameSlug
      );

      const verification = await verifySchoolPasswordResetCredentials(matched, {
        username: input.username,
        npsn: input.npsn,
        email: input.email,
      });
      if (!verification.ok || !matched) {
        return {
          ok: false,
          message:
            verification.message ||
            'Kombinasi Username, NPSN, dan Email tidak cocok dengan data pendaftaran sekolah.',
        };
      }

      const nowIso = new Date().toISOString();
      const updatedAccount: SchoolAccount = {
        ...matched,
        passwordHash: nextPasswordHash,
        updatedAt: nowIso,
      };

      setSchoolAccounts((prev) => {
        const exists = prev.some((acc) => acc.id === updatedAccount.id);
        const nextList = exists
          ? prev.map((acc) => (acc.id === updatedAccount.id ? updatedAccount : acc))
          : [updatedAccount, ...prev];
        saveSchoolAccounts(nextList);
        return nextList;
      });

      broadcastRealtimeEvent({
        type: 'school_accounts_updated',
        accounts: [updatedAccount],
      });

      const resolvedUrl = await resolveActiveAppsScriptUrl();
      if (isOnline && isValidAppsScriptUrl(resolvedUrl)) {
        await resetSchoolPasswordInAppsScript(resolvedUrl, {
          username: updatedAccount.username,
          npsn: input.npsn.trim(),
          email: input.email.trim().toLowerCase(),
          passwordHash: nextPasswordHash,
          updatedAt: nowIso,
        }).catch(() => {});
      }

      return {
        ok: true,
        message:
          'Password berhasil diperbarui! Silakan masuk menggunakan username dan password baru Anda.',
      };
    },
    [
      handleSyncAccountsLookup,
      resolveActiveAppsScriptUrl,
      isOnline,
      triggerGlobalSyncSignal,
    ]
  );

  const handleDeleteSchoolAccount = useCallback(
    (schoolId: string) => {
      setSchoolAccounts((prev) => prev.filter((acc) => acc.id !== schoolId));
      if (isOnline && isMasterAdmin && sqlConfiguredRef.current) {
        void hybridDeleteSchoolAccount(schoolId).then((res) => {
          if (res.ok) triggerGlobalSyncSignal();
        });
      }
    },
    [isOnline, isMasterAdmin, triggerGlobalSyncSignal]
  );

  const handleSubmitProPaymentProof = useCallback(
    async (payload: {
      methodId: ProPaymentMethodId;
      methodTitle: string;
      note: string;
      proofDataUrl: string;
      proofName: string;
      proofMime: AllowedProofMime;
      proofSizeBytes: number;
    }) => {
      if (!authSession || authSession.role !== 'school_admin') return;
      const nowIso = new Date().toISOString();
      const targetId = authSession.schoolId || authSession.userId;
      const identSlug = normalizeUsernameSlug(authSession.username);

      setSchoolAccounts((prev) => {
        const exists = prev.some(
          (acc) =>
            acc.id === targetId ||
            (identSlug && normalizeUsernameSlug(acc.username) === identSlug)
        );
        if (!exists) return prev;
        const nextList = prev.map((acc) => {
          const matches =
            acc.id === targetId ||
            (identSlug && normalizeUsernameSlug(acc.username) === identSlug);
          if (!matches) return acc;
          return {
            ...acc,
            proStatus: 'pending' as const,
            proRequestedAt: nowIso,
            proPaymentMethod: payload.methodId,
            proPaymentNote: payload.note || payload.methodTitle,
            proPaymentProofDataUrl: payload.proofDataUrl,
            proPaymentProofName: payload.proofName,
            proPaymentProofMime: payload.proofMime,
            proPaymentProofSizeBytes: payload.proofSizeBytes,
            updatedAt: nowIso,
          };
        });
        const updatedSelf = nextList.find(
          (acc) =>
            acc.id === targetId ||
            (identSlug && normalizeUsernameSlug(acc.username) === identSlug)
        );
        if (updatedSelf) {
          broadcastRealtimeEvent({
            type: 'school_accounts_updated',
            accounts: [updatedSelf],
          });
        }
        return nextList;
      });

      recordSchoolActivity(
        'pro_payment',
        `Mengirim bukti pembayaran Mode Pro (${payload.methodTitle} · ${payload.proofName})`
      );

      if (isOnline && sqlConfiguredRef.current) {
        const sqlRes = await hybridSubmitProPayment({
          schoolId: targetId,
          methodId: payload.methodId,
          methodTitle: payload.methodTitle,
          note: payload.note || payload.methodTitle,
          proofDataUrl: payload.proofDataUrl,
          proofName: payload.proofName,
          proofMime: payload.proofMime,
          proofSizeBytes: payload.proofSizeBytes,
        });
        if (sqlRes.ok) triggerGlobalSyncSignal();
      }

      const resolvedUrl = await resolveActiveAppsScriptUrl();
      if (isOnline && isValidAppsScriptUrl(resolvedUrl)) {
        await submitProPaymentToAppsScript(resolvedUrl, targetId, {
          schoolUsername: authSession.username,
          proStatus: 'pending',
          proRequestedAt: nowIso,
          proPaymentMethod: payload.methodId,
          proPaymentNote: payload.note || payload.methodTitle,
          proPaymentProofDataUrl: payload.proofDataUrl,
          proPaymentProofName: payload.proofName,
          proPaymentProofMime: payload.proofMime,
          proPaymentProofSizeBytes: payload.proofSizeBytes,
          updatedAt: nowIso,
        }).catch(() => {});
      }
    },
    [
      authSession,
      isOnline,
      recordSchoolActivity,
      resolveActiveAppsScriptUrl,
      triggerGlobalSyncSignal,
    ]
  );

  const handleActivateProMode = useCallback(
    async (schoolId: string) => {
      if (!isMasterAdmin) return;
      const nowIso = new Date().toISOString();
      const expiresIso = computeProExpiryIso(nowIso);
      const target = schoolAccounts.find((acc) => acc.id === schoolId);
      const nextTrialStatus =
        target?.proTrialStatus === 'claimed' || target?.proTrialStatus === 'eligible'
          ? ('consumed' as const)
          : target?.proTrialStatus;
      const updatedAccount: SchoolAccount | null = target
        ? {
            ...target,
            proStatus: 'active',
            proActivatedAt: nowIso,
            proExpiresAt: expiresIso,
            proIsTrial: false,
            ...(nextTrialStatus ? { proTrialStatus: nextTrialStatus } : {}),
            updatedAt: nowIso,
          }
        : null;

      setSchoolAccounts((prev) =>
        prev.map((acc) => {
          if (acc.id !== schoolId) return acc;
          const accTrial =
            acc.proTrialStatus === 'claimed' || acc.proTrialStatus === 'eligible'
              ? ('consumed' as const)
              : acc.proTrialStatus;
          return {
            ...acc,
            proStatus: 'active',
            proActivatedAt: nowIso,
            proExpiresAt: expiresIso,
            proIsTrial: false,
            ...(accTrial ? { proTrialStatus: accTrial } : {}),
            updatedAt: nowIso,
          };
        })
      );

      if (updatedAccount) {
        broadcastRealtimeEvent({
          type: 'school_accounts_updated',
          accounts: [updatedAccount],
        });
      }
      if (isOnline && sqlConfiguredRef.current) {
        const sqlRes = await hybridUpdateSchoolPro({
          schoolId,
          proStatus: 'active',
          proActivatedAt: nowIso,
          proExpiresAt: expiresIso,
        });
        if (sqlRes.ok) triggerGlobalSyncSignal();
      }
      if (isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
        await updateSchoolProStatusInAppsScript(
          syncConfig.appsScriptUrl,
          schoolId,
          {
            proStatus: 'active',
            proActivatedAt: nowIso,
            proExpiresAt: expiresIso,
            updatedAt: nowIso,
          }
        ).catch(() => {});
      }
    },
    [
      isMasterAdmin,
      schoolAccounts,
      isOnline,
      syncConfig.appsScriptUrl,
      triggerGlobalSyncSignal,
    ]
  );

  const handleDeactivateProMode = useCallback(
    async (schoolId: string) => {
      if (!isMasterAdmin) return;
      const nowIso = new Date().toISOString();
      const target = schoolAccounts.find((acc) => acc.id === schoolId);
      const nextTrialStatus =
        target?.proTrialStatus === 'claimed'
          ? ('consumed' as const)
          : target?.proTrialStatus;
      const updatedAccount: SchoolAccount | null = target
        ? {
            ...target,
            proStatus: 'none',
            proActivatedAt: undefined,
            proExpiresAt: undefined,
            proIsTrial: false,
            ...(nextTrialStatus ? { proTrialStatus: nextTrialStatus } : {}),
            updatedAt: nowIso,
          }
        : null;

      setSchoolAccounts((prev) =>
        prev.map((acc) => {
          if (acc.id !== schoolId) return acc;
          const accTrial =
            acc.proTrialStatus === 'claimed'
              ? ('consumed' as const)
              : acc.proTrialStatus;
          return {
            ...acc,
            proStatus: 'none',
            proActivatedAt: undefined,
            proExpiresAt: undefined,
            proIsTrial: false,
            ...(accTrial ? { proTrialStatus: accTrial } : {}),
            updatedAt: nowIso,
          };
        })
      );

      if (updatedAccount) {
        broadcastRealtimeEvent({
          type: 'school_accounts_updated',
          accounts: [updatedAccount],
        });
      }
      if (isOnline && sqlConfiguredRef.current) {
        const sqlRes = await hybridUpdateSchoolPro({
          schoolId,
          proStatus: 'none',
          proActivatedAt: null,
          proExpiresAt: null,
        });
        if (sqlRes.ok) triggerGlobalSyncSignal();
      }
      if (isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
        await updateSchoolProStatusInAppsScript(
          syncConfig.appsScriptUrl,
          schoolId,
          {
            proStatus: 'none',
            proActivatedAt: '',
            proExpiresAt: '',
            updatedAt: nowIso,
          }
        ).catch(() => {});
      }
    },
    [
      isMasterAdmin,
      schoolAccounts,
      isOnline,
      syncConfig.appsScriptUrl,
      triggerGlobalSyncSignal,
    ]
  );

  const handleClaimProTrial = useCallback(async () => {
    if (
      !authSession ||
      authSession.role !== 'school_admin' ||
      !currentSchoolAccount
    ) {
      return;
    }
    if (!isAccountEligibleForProTrial(currentSchoolAccount)) {
      return;
    }
    setClaimingProTrial(true);
    try {
      const nowIso = new Date().toISOString();
      const updatedAccount = applyProTrialClaim(currentSchoolAccount, nowIso);

      setSchoolAccounts((prev) => {
        const nextList = prev.map((acc) =>
          acc.id === currentSchoolAccount.id ? updatedAccount : acc
        );
        saveSchoolAccounts(nextList);
        return nextList;
      });
      setTrialPromptSnoozedForId(null);

      broadcastRealtimeEvent({
        type: 'school_accounts_updated',
        accounts: [updatedAccount],
      });

      recordSchoolActivity(
        'pro_activation',
        `Mengaktifkan Demo Gratis Mode Pro 7 Hari (${updatedAccount.schoolName})`
      );

      if (isOnline && sqlConfiguredRef.current) {
        const sqlRes = await hybridClaimProTrial(updatedAccount.id);
        if (sqlRes.ok) triggerGlobalSyncSignal();
      }

      const resolvedUrl = await resolveActiveAppsScriptUrl();
      if (isOnline && isValidAppsScriptUrl(resolvedUrl)) {
        await claimProTrialToAppsScript(resolvedUrl, updatedAccount.id, {
          proActivatedAt: updatedAccount.proActivatedAt || nowIso,
          proExpiresAt: updatedAccount.proExpiresAt || '',
          proTrialClaimedAt: updatedAccount.proTrialClaimedAt || nowIso,
          updatedAt: nowIso,
        }).catch(() => {});
      }
    } finally {
      setClaimingProTrial(false);
    }
  }, [
    authSession,
    currentSchoolAccount,
    recordSchoolActivity,
    resolveActiveAppsScriptUrl,
    isOnline,
    triggerGlobalSyncSignal,
  ]);

  // Realtime Support Chat Handlers & Adaptive Cross-Device Sync (Firestore + Cloud SQL + Apps Script)
  const ownSupportSchoolId = useMemo(
    () => (isMasterAdmin ? '' : resolveOwnSupportSchoolId(authSession)),
    [authSession, isMasterAdmin]
  );

  const handleSyncSupportMessages = useCallback(
    async (silent = false) => {
      if (!authSession) return;
      if (!silent) setSupportSyncing(true);
      try {
        let merged = loadSupportMessages();

        if (isOnline) {
          const scopeSchool = isMasterAdmin
            ? selectedSupportSchoolId || undefined
            : ownSupportSchoolId || undefined;
          const [firestoreMsgs, sqlChatRes, sqlFullRes] = await Promise.all([
            fetchSupportMessagesFromFirestore({
              isMasterAdmin,
              schoolId: scopeSchool,
            }).catch(() => [] as SupportChatMessage[]),
            hybridFetchSupportMessages(
              isMasterAdmin ? undefined : scopeSchool
            ).catch(() => null),
            pullHybridSyncData(false).catch(() => null),
          ]);

          if (firestoreMsgs.length > 0) {
            merged = mergeActiveSupportMessages(merged, firestoreMsgs);
          }
          if (sqlChatRes?.ok && sqlChatRes.messages.length > 0) {
            merged = mergeActiveSupportMessages(merged, sqlChatRes.messages);
          }
          if (sqlFullRes?.available && sqlFullRes.supportMessages.length > 0) {
            merged = mergeActiveSupportMessages(merged, sqlFullRes.supportMessages);
          }
        }

        const resolvedUrl = await resolveActiveAppsScriptUrl();
        if (isOnline && isValidAppsScriptUrl(resolvedUrl)) {
          const scopeSchool = isMasterAdmin
            ? undefined
            : ownSupportSchoolId || authSession.schoolId || authSession.userId;
          const sheetRes = await fetchSupportMessagesFromAppsScript(
            resolvedUrl,
            scopeSchool
          ).catch(() => ({ ok: false, messages: [] as SupportChatMessage[] }));
          if (sheetRes.ok && sheetRes.messages.length > 0) {
            merged = mergeActiveSupportMessages(merged, sheetRes.messages);
          }

          if (isMasterAdmin) {
            const accRes = await fetchSchoolsFromAppsScript(resolvedUrl).catch(
              () => ({ ok: false, accounts: [] as SchoolAccount[] })
            );
            if (accRes.ok && accRes.accounts.length > 0) {
              setSchoolAccounts((prev) =>
                mergeSchoolAccounts(prev, accRes.accounts)
              );
            }
          }
        }

        setSupportMessages((prev) => mergeActiveSupportMessages(prev, merged));
      } finally {
        if (!silent) setSupportSyncing(false);
      }
    },
    [
      authSession,
      isMasterAdmin,
      isOnline,
      ownSupportSchoolId,
      selectedSupportSchoolId,
      resolveActiveAppsScriptUrl,
      pullHybridSyncData,
      mergeActiveSupportMessages,
    ]
  );

  // Live Firestore Subscription 1A: Master Admin inbox threads list (unread count + latest preview across all schools)
  const canListenMasterSupport = Boolean(
    isOnline && isMasterAdmin && firebaseUid
  );
  useEffect(() => {
    if (!canListenMasterSupport) return;
    const unsub = subscribeFirestoreSupportThreads(
      ({ messages, readClearedSchoolIdsForMaster, removedSchoolIds }) => {
        setSupportMessages((prev) => {
          let next = prev;
          for (const sid of removedSchoolIds) {
            const cleared = clearThreadSupportMessages(next, sid);
            if (cleared.deletedIds.length > 0) {
              recordDeletedSupportIds(cleared.deletedIds);
              next = cleared.next;
            }
          }
          if (messages.length > 0) {
            next = mergeActiveSupportMessages(next, messages);
          }
          for (const sid of readClearedSchoolIdsForMaster) {
            const res = markThreadMessagesRead(next, sid, 'master_admin');
            if (res.changedIds.length > 0) {
              next = res.next;
            }
          }
          return next;
        });
      },
      () => {
        // Fallback sync paths remain active
      }
    );
    return () => unsub();
  }, [canListenMasterSupport, mergeActiveSupportMessages, recordDeletedSupportIds]);

  // Live Firestore Subscription 1B: Active thread message stream (Master Admin selected school OR School Admin own thread)
  const activeRealtimeChatSchoolId = isMasterAdmin
    ? firebaseUid
      ? selectedSupportSchoolId
      : ''
    : authSession?.role === 'school_admin'
    ? ownSupportSchoolId
    : '';
  useEffect(() => {
    if (!isOnline || !activeRealtimeChatSchoolId) return;
    const unsub = subscribeFirestoreSupportThreadMessages(
      activeRealtimeChatSchoolId,
      (incoming, removedIds) => {
        if (removedIds.length > 0) {
          recordDeletedSupportIds(removedIds);
        }
        setSupportMessages((prev) => {
          let next = prev;
          if (removedIds.length > 0) {
            next = removeSupportMessagesByIds(
              next,
              activeRealtimeChatSchoolId,
              removedIds
            ).next;
          }
          if (incoming.length > 0) {
            next = mergeActiveSupportMessages(next, incoming);
          }
          return next;
        });
      },
      () => {
        // Fallback sync paths remain active
      }
    );
    return () => unsub();
  }, [
    isOnline,
    activeRealtimeChatSchoolId,
    mergeActiveSupportMessages,
    recordDeletedSupportIds,
  ]);

  useEffect(() => {
    if (!authSession || !isOnline) return;
    void handleSyncSupportMessages(true);

    const handleFocus = () => {
      void handleSyncSupportMessages(true);
    };
    window.addEventListener('focus', handleFocus);

    if (isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
      const intervalMs = activeView === 'support' ? 3500 : 12000;
      const timer = window.setInterval(() => {
        void handleSyncSupportMessages(true);
      }, intervalMs);
      return () => {
        window.clearInterval(timer);
        window.removeEventListener('focus', handleFocus);
      };
    }

    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [
    authSession,
    isOnline,
    activeView,
    syncConfig.appsScriptUrl,
    handleSyncSupportMessages,
  ]);

  const handleSendSupportMessage = useCallback(
    async (input: {
      schoolId: string;
      schoolName: string;
      schoolUsername: string;
      category: SupportChatCategory;
      text: string;
    }) => {
      if (!authSession) return;
      const msg = createSupportChatMessage({
        id: generateItemId(),
        schoolId: input.schoolId,
        schoolName: input.schoolName,
        schoolUsername: input.schoolUsername,
        senderRole: isMasterAdmin ? 'master_admin' : 'school_admin',
        senderName: isMasterAdmin
          ? 'Master Admin'
          : authSession.schoolName || authSession.username,
        category: input.category,
        text: input.text,
      });
      if (!msg) return;

      setSupportMessages((prev) => {
        const next = mergeSupportMessages(prev, [msg]);
        saveSupportMessages(next);
        return next;
      });
      broadcastRealtimeEvent({
        type: 'support_message',
        message: msg,
      });

      if (isOnline) {
        await Promise.allSettled([
          sendSupportMessageToFirestore(msg),
          hybridSendSupportMessage(msg).then((sqlRes) => {
            if (sqlRes.ok) triggerGlobalSyncSignal();
          }),
          resolveActiveAppsScriptUrl().then((resolvedUrl) => {
            if (isValidAppsScriptUrl(resolvedUrl)) {
              return sendSupportMessageToAppsScript(resolvedUrl, msg);
            }
            return undefined;
          }),
        ]);
      }
    },
    [
      authSession,
      isMasterAdmin,
      isOnline,
      resolveActiveAppsScriptUrl,
      triggerGlobalSyncSignal,
    ]
  );

  const handleMarkSupportRead = useCallback(
    (schoolId: string) => {
      if (!authSession || !schoolId) return;
      const readerRole = isMasterAdmin ? 'master_admin' : 'school_admin';
      const check = markThreadMessagesRead(supportMessages, schoolId, readerRole);
      if (check.changedIds.length === 0) return;

      const readableIds = filterReadableMessageIdsForRole(
        supportMessages,
        schoolId,
        readerRole
      );

      setSupportMessages((prev) => {
        const res = markThreadMessagesRead(prev, schoolId, readerRole);
        if (res.changedIds.length === 0) return prev;
        saveSupportMessages(res.next);
        return res.next;
      });

      broadcastRealtimeEvent({
        type: 'support_read',
        schoolId,
        readerRole,
      });

      if (isOnline) {
        void markSupportThreadReadInFirestore(
          schoolId,
          readerRole,
          readableIds
        );
        void hybridMarkSupportRead(schoolId).then((res) => {
          if (res.ok) triggerGlobalSyncSignal();
        });
      }

      if (isOnline && isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
        void markSupportReadInAppsScript(
          syncConfig.appsScriptUrl,
          schoolId,
          readerRole
        ).catch(() => {});
      }
    },
    [
      authSession,
      isMasterAdmin,
      supportMessages,
      isOnline,
      syncConfig.appsScriptUrl,
      triggerGlobalSyncSignal,
    ]
  );

  const handleDeleteSupportMessages = useCallback(
    async (schoolId: string, messageIds: string[], clearAll = false) => {
      if (!authSession || !schoolId) return;
      const targetSchoolId = sanitizeSupportId(schoolId);
      if (!targetSchoolId) return;

      const currentMessages = supportMessages;
      let nextAll: SupportChatMessage[];
      let deletedIds: string[];
      let remainingForSchool: SupportChatMessage[];

      if (clearAll) {
        const cleared = clearThreadSupportMessages(currentMessages, targetSchoolId);
        nextAll = cleared.next;
        deletedIds = cleared.deletedIds;
        remainingForSchool = [];
      } else {
        const removed = removeSupportMessagesByIds(
          currentMessages,
          targetSchoolId,
          messageIds
        );
        nextAll = removed.next;
        deletedIds = removed.deletedIds;
        remainingForSchool = removed.remainingForSchool;
      }

      if (deletedIds.length === 0 && !clearAll) return;

      recordDeletedSupportIds(deletedIds);
      saveSupportMessages(nextAll);
      setSupportMessages(nextAll);

      broadcastRealtimeEvent({
        type: 'support_deleted',
        schoolId: targetSchoolId,
        messageIds: deletedIds,
        clearAll,
      });

      if (isOnline) {
        await Promise.allSettled([
          deleteSupportMessagesInFirestore({
            schoolId: targetSchoolId,
            messageIds: deletedIds,
            remainingMessages: remainingForSchool,
            clearAll,
          }),
          hybridDeleteSupportMessages({
            schoolId: targetSchoolId,
            messageIds: deletedIds,
            clearAll,
          }).then((res) => {
            if (res.ok) triggerGlobalSyncSignal();
          }),
        ]);
      }
    },
    [
      authSession,
      supportMessages,
      recordDeletedSupportIds,
      isOnline,
      triggerGlobalSyncSignal,
    ]
  );

  const handlePreviewAlertTone = useCallback(
    (channel: AlertToneChannel, item: AlertToneItemConfig) => {
      void audioEngine.playAlertTone(channel, item, { isPreview: true });
    },
    []
  );

  // Real-time Incoming Support Message Tone Trigger
  useEffect(() => {
    if (!authSession) {
      knownIncomingMsgIdsRef.current = null;
      return;
    }

    const ownSupportSchoolId =
      authSession.role === 'school_admin'
        ? resolveOwnSupportSchoolId(authSession)
        : undefined;
    const isBaselineForScope =
      !knownIncomingMsgIdsRef.current ||
      knownIncomingMsgIdsRef.current.scope !== scopeKey;

    const detection = detectNewIncomingMessageAlert({
      messages: supportMessages,
      knownIds: isBaselineForScope ? null : knownIncomingMsgIdsRef.current!.ids,
      currentRole: authSession.role,
      ownSchoolId: ownSupportSchoolId,
    });

    knownIncomingMsgIdsRef.current = {
      scope: scopeKey,
      ids: detection.nextKnownIds,
    };

    if (
      !isBaselineForScope &&
      !suppressInitialSyncAlertRef.current &&
      !authTransition &&
      detection.newestIncoming
    ) {
      const alertCfg = normalizeAlertSoundPreferences(
        settingsRef.current.alertTones
      ).incomingMessage;
      if (alertCfg.enabled) {
        void audioEngine.playAlertTone('incoming_message', alertCfg);
      }
    }
  }, [authSession, authTransition, scopeKey, supportMessages]);

  // Real-time Notification Tone Trigger (new registrations / Pro requests for Master Admin, status/Pro updates for School Admin)
  useEffect(() => {
    if (!authSession) {
      notificationSnapshotRef.current = null;
      return;
    }

    const ownSchoolId =
      authSession.role === 'school_admin'
        ? currentSchoolAccount?.id || authSession.schoolId || authSession.userId
        : undefined;
    const isBaselineForScope =
      !notificationSnapshotRef.current ||
      notificationSnapshotRef.current.scope !== scopeKey;

    const detection = detectNewNotificationAlert({
      accounts: schoolAccounts,
      previousSnapshot: isBaselineForScope
        ? null
        : notificationSnapshotRef.current!.snapshot,
      currentRole: authSession.role,
      ownSchoolId,
    });

    notificationSnapshotRef.current = {
      scope: scopeKey,
      snapshot: detection.nextSnapshot,
    };

    if (
      !isBaselineForScope &&
      !suppressInitialSyncAlertRef.current &&
      !authTransition &&
      detection.shouldPlay
    ) {
      const alertCfg = normalizeAlertSoundPreferences(
        settingsRef.current.alertTones
      ).notification;
      if (alertCfg.enabled) {
        void audioEngine.playAlertTone('notification', alertCfg);
      }
    }
  }, [
    authSession,
    authTransition,
    currentSchoolAccount?.id,
    schoolAccounts,
    scopeKey,
  ]);

  const handleLoginSuccess = useCallback(
    (session: AuthSession, freshAccount?: SchoolAccount) => {
      if (
        authSessionRef.current &&
        authSessionRef.current.role === session.role &&
        authSessionRef.current.userId === session.userId
      ) {
        return;
      }

      if (freshAccount && session.role === 'school_admin') {
        setSchoolAccounts((prev) => mergeSchoolAccounts(prev, [freshAccount]));
      }

      intentionalLogoutRef.current = false;
      autoExpiredHandledRef.current = '';
      setTrialPromptSnoozedForId(null);
      markSplashShownForSession();
      setShowSplash(false);
      const nextScope = getScopeKey(session);
      const fallbackName =
        session.role === 'school_admin' ? session.schoolName : undefined;
      const scopedAudio = loadAudioSettings(nextScope);
      setRedirectLoginError(null);

      hydrateWorkspaceForScope(nextScope, fallbackName);
      saveAuthSession(session);
      setAuthSession(session);
      setActiveView('dashboard');
      setDashboardSubView('status_quick');
      setHistorySubView('log_siaran');
      setBackupSubView(
        session.role === 'master_admin' ? 'cloud_sync' : 'identitas'
      );
      setProSubView('verifikasi');

      if (session.role === 'school_admin') {
        recordSchoolActivity(
          'login',
          `Login Admin Sekolah (${session.schoolName || session.username})`,
          session
        );
      }

      const targetAcc =
        session.role === 'school_admin'
          ? freshAccount ??
            schoolAccounts.find(
              (acc) =>
                acc.id === session.schoolId ||
                acc.id === session.userId ||
                normalizeUsernameSlug(acc.username) ===
                  normalizeUsernameSlug(session.username)
            ) ??
            null
          : null;
      const sessionIsPro =
        session.role === 'master_admin' ||
        isAccountProActive(targetAcc, Date.now());
      const effectiveLoginAudio = resolveEffectiveAudioSettings(
        scopedAudio,
        sessionIsPro
      );

      let chimeAlreadyPlayedInSession = false;
      try {
        chimeAlreadyPlayedInSession =
          window.sessionStorage.getItem(OPENING_CHIME_PLAYED_SESSION_KEY) === '1';
      } catch {
        chimeAlreadyPlayedInSession = false;
      }

      // Unlock browser audio on login gesture; avoid repeating the opening bell chime if already played on initial entry
      void audioEngine.unlock().then((ok) => {
        if (ok) {
          setAudioUnlocked(true);
          if (
            !chimeAlreadyPlayedInSession &&
            !effectiveLoginAudio.bellSoundMuted
          ) {
            try {
              window.sessionStorage.setItem(OPENING_CHIME_PLAYED_SESSION_KEY, '1');
            } catch {
              // ignore
            }
            const chimePreset =
              openingSound.preset === 'custom' && openingSound.dataUrl
                ? 'custom'
                : effectiveLoginAudio.openingChime;
            const chimeUrl =
              openingSound.preset === 'custom' && openingSound.dataUrl
                ? openingSound.dataUrl
                : effectiveLoginAudio.customOpeningAudioDataUrl;
            void audioEngine.playChimePreview(
              chimePreset,
              chimeUrl,
              effectiveLoginAudio.bellVolume,
              chimePreset === 'custom_notes'
                ? effectiveLoginAudio.customOpeningNotes
                : undefined
            );
          }
        }
      });
    },
    [
      hydrateWorkspaceForScope,
      openingSound.dataUrl,
      openingSound.preset,
      recordSchoolActivity,
      schoolAccounts,
    ]
  );
  handleLoginSuccessRef.current = handleLoginSuccess;

  // Consume Google OAuth redirect login result on mobile/tablet browsers
  useEffect(() => {
    let active = true;
    void consumeGoogleRedirectResult()
      .then(async (user) => {
        if (!active || !user) return;
        if (!isMasterAdminEmail(user.email)) {
          await signOutFirebase().catch(() => {});
          if (active) {
            setRedirectLoginError(
              'Akun Google ini tidak terdaftar untuk akses pengelola sistem aplikasi.'
            );
          }
          return;
        }
        handleLoginSuccess({
          role: 'master_admin',
          userId: user.uid,
          username: user.email ?? 'admin',
          email: user.email ?? '',
          schoolName: 'Pusat Kontrol Sistem Bel',
          loggedInAt: new Date().toISOString(),
        });
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : String(err);
        const host =
          typeof window !== 'undefined' ? window.location.hostname : '';
        if (msg.includes('unauthorized-domain')) {
          setRedirectLoginError(
            `Domain "${host}" belum diotorisasi di Firebase Console → Authentication → Authorized Domains.`
          );
        } else if (msg) {
          setRedirectLoginError(
            'Gagal menyelesaikan login Google di perangkat ini. Silakan coba kembali.'
          );
        }
      });
    return () => {
      active = false;
    };
    // Only consume once on initial boot after redirect back
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = useCallback(() => {
    intentionalLogoutRef.current = true;
    setAuthTransition({ mode: 'logout' });
    audioEngine.stop();
    exitAppFullscreen();
    setPlaybackStage('idle');
    setPlaybackTitle('');

    if (authSession?.role === 'school_admin') {
      recordSchoolActivity(
        'logout',
        `Logout dari aplikasi (${authSession.schoolName || authSession.username})`,
        authSession
      );
    }

    const wasMaster = authSession?.role === 'master_admin';
    setSchoolSessionToken(null);
    lastSqlSyncTimeRef.current = null;
    if (wasMaster) {
      void signOutFirebase().catch(() => {});
    }

    window.setTimeout(() => {
      saveAuthSession(null);
      setAuthSession(null);
      hydrateWorkspaceForScope('master');
      setActiveView('dashboard');
      setAuthTransition(null);
      window.setTimeout(() => {
        intentionalLogoutRef.current = false;
      }, 600);
    }, 850);
  }, [authSession, exitAppFullscreen, hydrateWorkspaceForScope, recordSchoolActivity]);

  const persistGlobalSettingsToSql = useCallback(
    (overrides: {
      showAuthorCredit?: boolean;
      masterLogoDataUrl?: string | null;
      openingSound?: GlobalOpeningSoundConfig;
      appsScriptUrl?: string;
      spreadsheetUrl?: string;
      proBillingSettings?: ProBillingSettings;
      developerWhatsappNumber?: string;
    }) => {
      if (!isMasterAdmin || !isOnline || !sqlConfiguredRef.current) return;
      const effOpening = overrides.openingSound ?? openingSound;
      void hybridSaveGlobalSettings({
        showAuthorCredit: overrides.showAuthorCredit ?? showAuthorCredit,
        masterLogoDataUrl:
          overrides.masterLogoDataUrl !== undefined
            ? overrides.masterLogoDataUrl
            : masterLogoDataUrl,
        openingSoundPreset: effOpening.preset,
        openingSoundDataUrl: effOpening.dataUrl,
        openingSoundName: effOpening.name,
        appsScriptUrl: overrides.appsScriptUrl ?? syncConfig.appsScriptUrl,
        spreadsheetUrl: overrides.spreadsheetUrl ?? syncConfig.spreadsheetUrl,
        proBillingSettings: overrides.proBillingSettings ?? proBillingSettings,
        developerWhatsappNumber:
          overrides.developerWhatsappNumber ?? developerWhatsappNumber,
      }).then((res) => {
        if (res.ok) triggerGlobalSyncSignal();
      });
    },
    [
      isMasterAdmin,
      isOnline,
      openingSound,
      showAuthorCredit,
      masterLogoDataUrl,
      syncConfig.appsScriptUrl,
      syncConfig.spreadsheetUrl,
      proBillingSettings,
      developerWhatsappNumber,
      triggerGlobalSyncSignal,
    ]
  );

  const handleToggleAuthorCredit = useCallback(
    (visible: boolean) => {
      if (!isMasterAdmin) return;
      setShowAuthorCredit(visible);
      saveGlobalAuthorCredit(visible);
      setAppearance((prev) => ({ ...prev, showAuthorCredit: visible }));
      persistGlobalSettingsToSql({ showAuthorCredit: visible });
    },
    [isMasterAdmin, persistGlobalSettingsToSql]
  );

  const handleUpdateSyncConfig = useCallback(
    (next: SyncConfig) => {
      setSyncConfig(next);
      if (isMasterAdmin) {
        persistGlobalSettingsToSql({
          appsScriptUrl: next.appsScriptUrl,
          spreadsheetUrl: next.spreadsheetUrl,
        });
      }
    },
    [isMasterAdmin, persistGlobalSettingsToSql]
  );

  const handleUpdateOpeningSound = useCallback(
    (next: GlobalOpeningSoundConfig) => {
      if (!isMasterAdmin) return;
      setOpeningSound(next);
      saveGlobalOpeningSound(next);
      persistGlobalSettingsToSql({ openingSound: next });
    },
    [isMasterAdmin, persistGlobalSettingsToSql]
  );

  const handleUpdateProBillingSettings = useCallback(
    async (next: ProBillingSettings) => {
      if (!isMasterAdmin) return;
      const normalized = normalizeProBillingSettings(next);
      setProBillingSettings(normalized);
      saveGlobalProBillingSettings(normalized);
      persistGlobalSettingsToSql({ proBillingSettings: normalized });
      if (isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
        const payload = buildAppsScriptPayload({
          schoolIdentity,
          activeProfile,
          masterEnabled,
          audioSettings,
          profileSchedules,
          customPresets,
          broadcastLog,
          showAuthorCredit,
          masterLogoDataUrl,
          openingSoundPreset: openingSound.preset,
          openingSoundDataUrl: openingSound.dataUrl,
          openingSoundName: openingSound.name,
          schoolAccounts,
          schoolActivities,
          proBillingSettings: normalized,
          developerWhatsappNumber,
        });
        await pushToAppsScript(syncConfig.appsScriptUrl, payload).catch(() => {});
      }
    },
    [
      isMasterAdmin,
      persistGlobalSettingsToSql,
      showAuthorCredit,
      masterLogoDataUrl,
      openingSound.dataUrl,
      openingSound.name,
      openingSound.preset,
      syncConfig.appsScriptUrl,
      developerWhatsappNumber,
      schoolIdentity,
      activeProfile,
      masterEnabled,
      audioSettings,
      profileSchedules,
      customPresets,
      broadcastLog,
      schoolAccounts,
      schoolActivities,
    ]
  );

  const handleUpdateDeveloperWhatsapp = useCallback(
    async (phone: string) => {
      if (!isMasterAdmin) return;
      const trimmed = phone.trim().slice(0, 32);
      setDeveloperWhatsappNumber(trimmed);
      saveGlobalDeveloperWhatsapp(trimmed);
      persistGlobalSettingsToSql({ developerWhatsappNumber: trimmed });
      if (isValidAppsScriptUrl(syncConfig.appsScriptUrl)) {
        const payload = buildAppsScriptPayload({
          schoolIdentity,
          activeProfile,
          masterEnabled,
          audioSettings,
          profileSchedules,
          customPresets,
          broadcastLog,
          showAuthorCredit,
          masterLogoDataUrl,
          openingSoundPreset: openingSound.preset,
          openingSoundDataUrl: openingSound.dataUrl,
          openingSoundName: openingSound.name,
          schoolAccounts,
          schoolActivities,
          proBillingSettings,
          developerWhatsappNumber: trimmed,
        });
        await pushToAppsScript(syncConfig.appsScriptUrl, payload).catch(() => {});
      }
    },
    [
      isMasterAdmin,
      persistGlobalSettingsToSql,
      showAuthorCredit,
      masterLogoDataUrl,
      openingSound.dataUrl,
      openingSound.name,
      openingSound.preset,
      syncConfig.appsScriptUrl,
      proBillingSettings,
      schoolIdentity,
      activeProfile,
      masterEnabled,
      audioSettings,
      profileSchedules,
      customPresets,
      broadcastLog,
      schoolAccounts,
      schoolActivities,
    ]
  );

  const handleUpdateIdentity = useCallback(
    (next: SchoolIdentity) => {
      setSchoolIdentity(next);
      if (isMasterAdmin) {
        const nextLogo = next.logoDataUrl ?? null;
        setMasterLogoDataUrl(nextLogo);
        saveGlobalMasterLogo(nextLogo);
        persistGlobalSettingsToSql({ masterLogoDataUrl: nextLogo });
      } else {
        recordSchoolActivity(
          'identity_update',
          `Memperbarui identitas sekolah "${next.name}"`
        );
      }
    },
    [isMasterAdmin, persistGlobalSettingsToSql, recordSchoolActivity]
  );

  // Automatic full downgrade & default logo reset when Mode Pro 1-month or 7-day trial period expires
  useEffect(() => {
    if (isMasterAdmin || !authSession || !currentSchoolAccount) return;
    if (resolveAccountProStatus(currentSchoolAccount, nowMs) !== 'expired') {
      return;
    }

    const nowIso = new Date(nowMs).toISOString();
    const targetId = currentSchoolAccount.id;
    const registeredName =
      currentSchoolAccount.schoolName?.trim() ||
      authSession.schoolName ||
      schoolIdentity.name;

    if (
      currentSchoolAccount.proStatus !== 'expired' ||
      currentSchoolAccount.proIsTrial ||
      currentSchoolAccount.proTrialStatus === 'claimed'
    ) {
      setSchoolAccounts((prev) =>
        prev.map((acc) => {
          if (acc.id !== targetId) return acc;
          return {
            ...acc,
            proStatus: 'expired',
            proIsTrial: false,
            proTrialStatus:
              acc.proTrialStatus === 'claimed'
                ? 'consumed'
                : acc.proTrialStatus,
            updatedAt: nowIso,
          };
        })
      );
      if (isOnline && currentSchoolAccount.proStatus !== 'expired') {
        if (sqlConfiguredRef.current) {
          void hybridUpdateSchoolPro({
            schoolId: targetId,
            proStatus: 'expired',
            proActivatedAt: currentSchoolAccount.proActivatedAt ?? null,
            proExpiresAt: currentSchoolAccount.proExpiresAt ?? null,
          }).then((res) => {
            if (res.ok) triggerGlobalSyncSignal();
          });
        }
        void resolveActiveAppsScriptUrl().then((url) => {
          if (isValidAppsScriptUrl(url)) {
            void updateSchoolProStatusInAppsScript(url, targetId, {
              proStatus: 'expired',
              proActivatedAt: currentSchoolAccount.proActivatedAt || '',
              proExpiresAt: currentSchoolAccount.proExpiresAt || '',
              updatedAt: nowIso,
            }).catch(() => {});
          }
        });
      }
    }

    if (
      schoolIdentity.logoDataUrl ||
      schoolIdentity.name !== registeredName ||
      schoolIdentity.subtitle !== 'Sistem Audio Sekolah Otomatis'
    ) {
      setSchoolIdentity({
        name: registeredName,
        subtitle: 'Sistem Audio Sekolah Otomatis',
        logoDataUrl: null,
      });
    }

    if (activeProfile === 'ujian' || activeProfile === 'ramadhan') {
      setActiveProfile('reguler');
    }

    const downgradedAppearance = resolveEffectiveAppearance(appearance, false);
    if (
      downgradedAppearance.themeId !== appearance.themeId ||
      downgradedAppearance.fontId !== appearance.fontId
    ) {
      setAppearance(downgradedAppearance);
    }

    const downgradedAudio = resolveEffectiveAudioSettings(audioSettings, false);
    if (
      downgradedAudio.openingChime !== audioSettings.openingChime ||
      downgradedAudio.closingChime !== audioSettings.closingChime ||
      downgradedAudio.voiceCharacter !== audioSettings.voiceCharacter ||
      downgradedAudio.speechEnergy !== audioSettings.speechEnergy ||
      downgradedAudio.languageMode !== audioSettings.languageMode ||
      downgradedAudio.preferredVoiceIdUri !== audioSettings.preferredVoiceIdUri ||
      downgradedAudio.preBellChime !== audioSettings.preBellChime ||
      Boolean(downgradedAudio.preBellSpeakEnabled) !==
        Boolean(audioSettings.preBellSpeakEnabled)
    ) {
      setAudioSettings(downgradedAudio);
    }

    const expiryKey = `${targetId}_${currentSchoolAccount.proExpiresAt || 'expired'}`;
    if (autoExpiredHandledRef.current !== expiryKey) {
      autoExpiredHandledRef.current = expiryKey;
      recordSchoolActivity(
        'identity_update',
        'Masa aktif Mode Pro berakhir. Seluruh 13 fitur Pro & logo otomatis dinonaktifkan kembali ke Mode Reguler.'
      );
    }
  }, [
    isMasterAdmin,
    authSession,
    currentSchoolAccount,
    nowMs,
    schoolIdentity.logoDataUrl,
    schoolIdentity.name,
    schoolIdentity.subtitle,
    activeProfile,
    appearance,
    audioSettings,
    isOnline,
    resolveActiveAppsScriptUrl,
    recordSchoolActivity,
  ]);

  const handleUpdateAudioSettings = useCallback(
    (next: AudioSettings) => {
      const prevMuted = Boolean(audioSettings.bellSoundMuted);
      const nextMuted = Boolean(next.bellSoundMuted);
      setAudioSettings(next);
      if (authSession?.role === 'school_admin') {
        if (prevMuted !== nextMuted) {
          recordSchoolActivity(
            'audio_settings',
            nextMuted
              ? 'Menonaktifkan suara bel sekolah'
              : 'Mengaktifkan kembali suara bel sekolah'
          );
        } else if (next.openingChime !== audioSettings.openingChime || next.voiceCharacter !== audioSettings.voiceCharacter) {
          recordSchoolActivity(
            'audio_settings',
            `Mengubah pengaturan audio/suara (${next.voiceCharacter ?? 'kustom'})`
          );
        }
      }
    },
    [audioSettings, authSession?.role, recordSchoolActivity]
  );

  const handleToggleBellMuted = useCallback(() => {
    handleUpdateAudioSettings({
      ...audioSettings,
      bellSoundMuted: !audioSettings.bellSoundMuted,
    });
  }, [audioSettings, handleUpdateAudioSettings]);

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
        schoolId: authSession?.schoolId,
        schoolName:
          authSession?.role === 'school_admin'
            ? schoolIdentity.name || authSession.schoolName
            : undefined,
        username: authSession?.username,
      };
      setBroadcastLog((prev) => [entry, ...prev].slice(0, 60));

      if (authSession?.role === 'school_admin') {
        const actType: SchoolActivityAction =
          source === 'manual'
            ? 'manual_bell'
            : source === 'paging'
            ? 'live_paging'
            : 'broadcast';
        recordSchoolActivity(actType, `${title} (${status})`);
      }
    },
    [authSession, schoolIdentity.name, recordSchoolActivity]
  );

  const handleStopAudio = useCallback(() => {
    audioEngine.stop();
    setPlaybackStage('idle');
    setPlaybackTitle('');
  }, []);

  const triggerPlayback = useCallback(
    async (request: PlaybackRequest) => {
      if (request.source === 'paging' && !isMasterAdmin && !isProActive) {
        setLockedFeatureModal('Studio Siaran Langsung');
        return;
      }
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
    [appendLog, isMasterAdmin, isProActive]
  );

  // Web Worker precision 1-second ticker
  const handleTick = useCallback(() => {
    const current = new Date();
    setNow(current);

    if (
      !authSession ||
      !masterEnabled ||
      !audioUnlocked ||
      effectiveProfile === 'libur'
    ) {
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
      const triggerKey = `${scopeKey}_${dateStamp}_${effectiveProfile}_${dayKey}_${match.id}_${match.time}`;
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

    // Check Pre-Bell Advance Ping (skip if bell sound muted)
    if (
      settingsRef.current.preBellEnabled &&
      !settingsRef.current.bellSoundMuted &&
      audioEngine.getCurrentStage() === 'idle'
    ) {
      const preMatch = findPreBellMatch(
        current,
        dayList,
        settingsRef.current.preBellMinutesBefore,
        45
      );
      if (preMatch) {
        const preKey = `${scopeKey}_${dateStamp}_${effectiveProfile}_${dayKey}_pre_${preMatch.id}`;
        if (lastPreBellRef.current !== preKey) {
          lastPreBellRef.current = preKey;
          const preCfg = resolvePreBellSoundConfig(settingsRef.current);
          const preTitle = `Pra-Bel ${settingsRef.current.preBellMinutesBefore} mnt sebelum ${preMatch.name}`;
          if (settingsRef.current.preBellSpeakEnabled) {
            const rawId =
              settingsRef.current.preBellCustomTextId?.trim() ||
              DEFAULT_AUDIO_SETTINGS.preBellCustomTextId ||
              'Perhatian, {menit} menit lagi memasuki {sesi}.';
            const rawEn =
              settingsRef.current.preBellCustomTextEn?.trim() ||
              DEFAULT_AUDIO_SETTINGS.preBellCustomTextEn ||
              'Attention please, {minutes} minutes remaining until {session}.';
            void triggerPlayback({
              title: preTitle,
              source: 'pre_bell',
              textId: formatPreBellAnnouncement(
                rawId,
                settingsRef.current.preBellMinutesBefore,
                preMatch.name
              ),
              textEn: formatPreBellAnnouncement(
                rawEn,
                settingsRef.current.preBellMinutesBefore,
                preMatch.name
              ),
              openingChimeOverride: preCfg.preset,
              customOpeningDataUrlOverride: preCfg.customDataUrl,
              customOpeningNotesOverride: preCfg.customNotes,
              bellVolumeOverride: preCfg.volume,
              skipClosingChime: true,
            });
          } else {
            setPlaybackStage('opening_chime');
            setPlaybackTitle(`Pra-Bel: ${preMatch.name}`);
            void audioEngine
              .playChimePreview(
                preCfg.preset,
                preCfg.customDataUrl,
                preCfg.volume,
                preCfg.customNotes
              )
              .then(() => {
                setPlaybackStage('idle');
                setPlaybackTitle('');
                appendLog(preTitle, 'pre_bell', 'Selesai');
              });
          }
        }
      }
    }
  }, [
    authSession,
    masterEnabled,
    audioUnlocked,
    effectiveProfile,
    activeSchedules,
    scopeKey,
    triggerPlayback,
    appendLog,
  ]);

  usePrecisionTicker(handleTick);

  const sessionStatus = useMemo(
    () => getSessionStatus(now, activeSchedules, effectiveProfile),
    [now, activeSchedules, effectiveProfile]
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
    recordSchoolActivity(
      'schedule_edit',
      `${existingId ? 'Mengedit' : 'Menambah'} jadwal "${data.name}" (${data.time})`
    );
    setFormOpen(false);
    setEditingItem(null);
  };

  const handleDeleteItem = (day: DayKey, id: string) => {
    const target = (activeSchedules[day] ?? []).find((item) => item.id === id);
    updateActiveSchedule((prev) => ({
      ...prev,
      [day]: (prev[day] ?? []).filter((item) => item.id !== id),
    }));
    recordSchoolActivity(
      'schedule_edit',
      `Menghapus jadwal "${target?.name ?? id}" pada hari ${day}`
    );
  };

  const handleToggleItemEnabled = (day: DayKey, id: string) => {
    const target = (activeSchedules[day] ?? []).find((item) => item.id === id);
    updateActiveSchedule((prev) => ({
      ...prev,
      [day]: (prev[day] ?? []).map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item
      ),
    }));
    if (target) {
      recordSchoolActivity(
        'schedule_edit',
        `${!target.enabled ? 'Mengaktifkan' : 'Menonaktifkan'} jadwal "${target.name}"`
      );
    }
  };

  const handleConfirmCopy = (targetDays: DayKey[]) => {
    updateActiveSchedule((prev) =>
      copyDaySchedule(prev, selectedDay, targetDays, generateItemId)
    );
    recordSchoolActivity(
      'schedule_edit',
      `Menyalin jadwal hari ${selectedDay} ke ${targetDays.join(', ')}`
    );
    setCopyModalOpen(false);
  };

  const handleShiftDayTime = (day: DayKey, deltaMinutes: number) => {
    updateActiveSchedule((prev) => ({
      ...prev,
      [day]: shiftDayScheduleTime(prev[day] ?? [], deltaMinutes),
    }));
    recordSchoolActivity(
      'schedule_edit',
      `Menggeser jadwal hari ${day} sebesar ${deltaMinutes > 0 ? `+${deltaMinutes}` : deltaMinutes} menit`
    );
  };

  const handlePreviewChime = async (
    preset: ChimePresetId,
    customDataUrl: string | null,
    customNotes?: import('./types/bell').CustomBellNote[],
    volumeOverride?: number
  ) => {
    await audioEngine.unlock();
    setAudioUnlocked(true);
    setPlaybackStage('opening_chime');
    setPlaybackTitle('Pratinjau Nada Bel');
    await audioEngine.playChimePreview(
      preset,
      customDataUrl,
      typeof volumeOverride === 'number'
        ? volumeOverride
        : effectiveAudioSettings.bellVolume,
      customNotes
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
    if (!isMasterAdmin) {
      recordSchoolActivity(
        'backup_json',
        `Memulihkan cadangan JSON sekolah "${payload.schoolIdentity.name}"`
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
    if (!isMasterAdmin) {
      recordSchoolActivity('reset', 'Mereset jadwal & pengaturan ke bawaan awal');
    }
  };

  const handleApplyImportedSchedules = useCallback(
    (imported: Partial<ProfileSchedulesMap>, sourceLabel: string) => {
      setProfileSchedules((prev) => ({
        reguler: imported.reguler ?? prev.reguler,
        ujian: imported.ujian ?? prev.ujian,
        ramadhan: imported.ramadhan ?? prev.ramadhan,
      }));
      if (!isMasterAdmin) {
        recordSchoolActivity(
          'schedule_edit',
          `Memuat jadwal dari Google Sheets (${sourceLabel})`
        );
      }
    },
    [isMasterAdmin, recordSchoolActivity]
  );

  const handleSaveCustomPreset = (
    preset: Omit<CustomAnnouncementPreset, 'id' | 'createdAt'>
  ) => {
    const newPreset: CustomAnnouncementPreset = {
      ...preset,
      id: generateItemId(),
      createdAt: new Date().toISOString(),
    };
    setCustomPresets((prev) => [newPreset, ...prev]);
  };

  const handleDeleteCustomPreset = (id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
  };

  const isPlaying = playbackStage !== 'idle';
  const pendingSchoolsCount = useMemo(
    () => schoolAccounts.filter((acc) => acc.status === 'pending').length,
    [schoolAccounts]
  );
  const pendingProCount = useMemo(
    () =>
      schoolAccounts.filter(
        (acc) => resolveAccountProStatus(acc, nowMs) === 'pending'
      ).length,
    [schoolAccounts, nowMs]
  );
  const unreadSupportCount = useMemo(() => {
    if (!authSession) return 0;
    if (isMasterAdmin) {
      return getUnreadCountForMaster(supportMessages);
    }
    return getUnreadCountForSchool(
      supportMessages,
      sanitizeSupportId(
        authSession.schoolId || authSession.userId || authSession.username
      )
    );
  }, [authSession, isMasterAdmin, supportMessages]);

  const visibleActivities = useMemo(() => {
    if (isMasterAdmin) return schoolActivities;
    if (!authSession?.schoolId) return [];
    return schoolActivities.filter((a) => a.schoolId === authSession.schoolId);
  }, [isMasterAdmin, authSession?.schoolId, schoolActivities]);

  // Render Login screen when unauthenticated (while keeping OpeningSplash & AuthLoadingOverlay support)
  if (!authSession) {
    return (
      <>
        {showSplash && (
          <OpeningSplash
            identity={effectiveIdentity}
            audioSettings={effectiveAudioSettings}
            masterLogoDataUrl={masterLogoDataUrl}
            globalOpeningSound={openingSound}
            showAuthorCredit={showAuthorCredit}
            onFinish={(activated) => {
              if (activated) setAudioUnlocked(true);
              markSplashShownForSession();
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
          appearance={effectiveAppearance}
          showAuthorCredit={showAuthorCredit}
          masterLogoDataUrl={masterLogoDataUrl}
          developerWhatsappNumber={developerWhatsappNumber}
          externalRedirectError={redirectLoginError}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onRegisterSchool={handleRegisterSchool}
          onResetSchoolPassword={handleResetSchoolPassword}
          onSyncAccountsLookup={handleSyncAccountsLookup}
          onLoginSuccess={handleLoginSuccess}
        />
      </>
    );
  }

  // Enforce strict role-gated view and sub-view safety
  const masterAllowedViews: AppView[] = [
    'dashboard',
    'pro',
    'support',
    'audio',
    'history',
    'appearance',
    'backup',
  ];
  const effectiveView: AppView = isMasterAdmin
    ? masterAllowedViews.includes(activeView)
      ? activeView
      : 'dashboard'
    : activeView;
  const effectiveHistorySub: HistorySubView =
    !isMasterAdmin && historySubView === 'offline_wakelock'
      ? 'log_siaran'
      : historySubView;
  const effectiveBackupSub: BackupSubView =
    !isMasterAdmin && backupSubView === 'cloud_sync'
      ? 'identitas'
      : backupSubView;

  // Dedicated Fullscreen Main Bell Display View (School Admin ONLY)
  if (!isMasterAdmin && effectiveView === 'display') {
    const todayList = sessionStatus.dayKey
      ? activeSchedules[sessionStatus.dayKey] ?? []
      : [];

    return (
      <>
        {showSplash && (
          <OpeningSplash
            identity={effectiveIdentity}
            audioSettings={effectiveAudioSettings}
            masterLogoDataUrl={masterLogoDataUrl}
            globalOpeningSound={openingSound}
            showAuthorCredit={showAuthorCredit}
            onFinish={(activated) => {
              if (activated) setAudioUnlocked(true);
              markSplashShownForSession();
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
          identity={effectiveIdentity}
          status={sessionStatus}
          todayItems={todayList}
          activeProfile={effectiveProfile}
          masterEnabled={masterEnabled}
          bellSoundMuted={Boolean(effectiveAudioSettings.bellSoundMuted)}
          voiceAnnouncementMuted={Boolean(
            effectiveAudioSettings.voiceAnnouncementMuted
          )}
          bellChimeScope={
            effectiveAudioSettings.bellChimeScope ?? 'opening_and_closing'
          }
          isProActive={isProActive}
          backgroundKeepaliveActive={backgroundKeepaliveActive}
          isOnline={isOnline}
          isFullscreen={isFullscreen}
          playbackStage={playbackStage}
          playbackTitle={playbackTitle}
          languageMode={effectiveAudioSettings.languageMode}
          voiceCharacter={effectiveAudioSettings.voiceCharacter ?? 'natural_netral'}
          onToggleMaster={() => setMasterEnabled((v) => !v)}
          onToggleBellMuted={handleToggleBellMuted}
          onToggleFullscreen={handleToggleFullscreen}
          onExitDisplay={() => handleSelectView('dashboard')}
          onStopAudio={handleStopAudio}
          onTriggerQuick={(req) => void triggerPlayback(req)}
          onLockedFeature={(featureName) => setLockedFeatureModal(featureName)}
        />
        <ProUpgradeModal
          featureName={lockedFeatureModal}
          onClose={() => setLockedFeatureModal(null)}
          onGoToProMenu={() => {
            setLockedFeatureModal(null);
            handleSelectView('pro');
          }}
        />
      </>
    );
  }

  const viewTitle =
    effectiveView === 'dashboard'
      ? isMasterAdmin
        ? 'Dashboard · Daftar Sekolah'
        : 'Jadwal & Studio Siaran'
      : effectiveView === 'pro'
      ? isMasterAdmin
        ? proSubView === 'pengaturan_pembayaran'
          ? 'Pengaturan Harga & Metode Pembayaran Mode Pro'
          : 'Verifikasi & Aktivasi Mode Pro'
        : 'Mode Pro & Pembayaran'
      : effectiveView === 'support'
      ? isMasterAdmin
        ? 'Laporan Pelanggan · Chat Admin Sekolah'
        : 'Hubungi Master Admin · Layanan Bantuan'
      : effectiveView === 'history'
      ? isMasterAdmin
        ? 'Riwayat Siaran, Aktivitas & Offline'
        : 'Riwayat Siaran & Aktivitas'
      : effectiveView === 'audio'
      ? isMasterAdmin
        ? 'Nada Notifikasi & Nada Pesan Masuk'
        : 'Pengaturan Audio, Bel & Karakter Suara'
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

  if (effectiveView === 'dashboard' && !isMasterAdmin) {
    currentSubMenus = getDashboardSubMenus(isProActive);
    activeSubKey = dashboardSubView;
    onSelectSubKey = (id) => setDashboardSubView(id as DashboardSubView);
  } else if (effectiveView === 'audio' && !isMasterAdmin) {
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
  } else if (effectiveView === 'pro' && isMasterAdmin) {
    currentSubMenus = getProSubMenus(isMasterAdmin);
    activeSubKey = proSubView;
    onSelectSubKey = (id) => setProSubView(id as ProSubView);
  }

  return (
    <div className="h-dvh overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col md:flex-row relative">
      <BackgroundAccentLayer
        accent={effectiveAppearance.bgAccent}
        isDark={themeMeta.isDark}
      />

      {showSplash && (
        <OpeningSplash
          identity={effectiveIdentity}
          audioSettings={effectiveAudioSettings}
          masterLogoDataUrl={masterLogoDataUrl}
          globalOpeningSound={openingSound}
          showAuthorCredit={showAuthorCredit}
          onFinish={(activated) => {
            if (activated) setAudioUnlocked(true);
            markSplashShownForSession();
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
        pendingProCount={pendingProCount}
        unreadSupportCount={unreadSupportCount}
        isProActive={isProActive}
        showAuthorCredit={showAuthorCredit}
        activeView={effectiveView}
        dashboardSubView={dashboardSubView}
        audioSubView={audioSubView}
        historySubView={effectiveHistorySub}
        backupSubView={effectiveBackupSub}
        proSubView={proSubView}
        onSelectView={handleSelectView}
        onSelectDashboardSub={setDashboardSubView}
        onSelectAudioSub={setAudioSubView}
        onSelectHistorySub={setHistorySubView}
        onSelectBackupSub={setBackupSubView}
        onSelectProSub={setProSubView}
        identity={effectiveIdentity}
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
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative z-10">
        {/* Top Bar Contract */}
        <header className="shrink-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-3.5 sm:px-6 py-2.5 sm:py-4 flex flex-wrap items-center justify-between gap-2 sm:gap-4 relative z-20">
          <div className="min-w-0">
            <h1 className="text-sm sm:text-xl font-bold text-slate-900 dark:text-white truncate">
              {viewTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 max-w-full min-w-0 flex-wrap justify-start sm:justify-end">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                Mode Offline
              </span>
            )}

            {isMasterAdmin && (
              <MasterNotificationBar
                schoolAccounts={schoolAccounts}
                nowMs={nowMs}
                isSyncing={registrySyncing}
                onRefresh={() => void handleRefreshRegistry()}
                onNavigateToRegistrations={() => handleSelectView('dashboard')}
                onNavigateToProVerifications={() => {
                  handleSelectView('pro');
                  setProSubView('verifikasi');
                }}
                onNavigateToAlertSettings={() => {
                  handleSelectView('audio');
                }}
              />
            )}

            {!isMasterAdmin && backgroundKeepaliveActive && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                Latar Belakang Aktif
              </span>
            )}

            {!isMasterAdmin && (
              <button
                type="button"
                data-testid="header-mute-bell-btn"
                aria-pressed={Boolean(effectiveAudioSettings.bellSoundMuted)}
                onClick={handleToggleBellMuted}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveAudioSettings.bellSoundMuted
                    ? 'bg-amber-600 text-white hover:bg-amber-700'
                    : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {effectiveAudioSettings.bellSoundMuted ? (
                  <>
                    <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sm:hidden">Bel Nonaktif</span>
                    <span className="hidden sm:inline">Suara Bel Nonaktif</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span className="sm:hidden">Bisukan Bel</span>
                    <span className="hidden sm:inline">Nonaktifkan Suara Bel</span>
                  </>
                )}
              </button>
            )}

            {!isMasterAdmin &&
              (isPlaying ? (
                <button
                  type="button"
                  onClick={handleStopAudio}
                  className="inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-red-600 px-3 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-sm font-semibold text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span className="sm:hidden">Stop Audio</span>
                  <span className="hidden sm:inline">Hentikan Audio (Stop)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSelectView('display')}
                  className="inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-slate-900 dark:bg-sky-500 dark:text-slate-950 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Maximize2
                    className="h-3.5 w-3.5 text-sky-400 dark:text-slate-950"
                    aria-hidden="true"
                  />
                  <span className="sm:hidden">Layar Bel</span>
                  <span className="hidden sm:inline">Tampilan Utama Bel (Fullscreen)</span>
                </button>
              ))}

            <FullscreenToggleButton
              isFullscreen={isFullscreen}
              onToggle={handleToggleFullscreen}
            />
          </div>
        </header>

        {/* Sub-Menu Navigation Bar (Compact Zero-Scroll Switcher) */}
        {currentSubMenus.length > 1 && (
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
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSubActive
                        ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span>{sub.label}</span>
                    {sub.locked && (
                      <Lock
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isSubActive
                            ? 'text-amber-200 dark:text-slate-950'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Independently Scrollable Menu Content Viewport */}
        <main
          data-testid="main-scroll-container"
          className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-6"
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

            {/* Master Admin Dashboard -> Daftar Sekolah ONLY */}
            {effectiveView === 'dashboard' && isMasterAdmin && (
              <SchoolManagementPanel
                accounts={schoolAccounts}
                isSyncing={registrySyncing}
                onUpdateStatus={handleUpdateSchoolStatus}
                onDeleteAccount={handleDeleteSchoolAccount}
                onRefreshRegistry={() => void handleRefreshRegistry()}
              />
            )}

            {/* School Admin Dashboard Sub-Views */}
            {effectiveView === 'dashboard' &&
              !isMasterAdmin &&
              dashboardSubView === 'status_quick' && (
                <>
                  <ClockAndStatusPanel
                    now={now}
                    status={sessionStatus}
                    activeProfile={effectiveProfile}
                    masterEnabled={masterEnabled}
                    playbackStage={playbackStage}
                    playbackTitle={playbackTitle}
                    languageMode={effectiveAudioSettings.languageMode}
                    bellSoundMuted={Boolean(effectiveAudioSettings.bellSoundMuted)}
                    voiceAnnouncementMuted={Boolean(
                      effectiveAudioSettings.voiceAnnouncementMuted
                    )}
                    bellChimeScope={
                      effectiveAudioSettings.bellChimeScope ?? 'opening_and_closing'
                    }
                    onEnterFullscreenDisplay={() => handleSelectView('display')}
                  />

                  <QuickTriggersPanel
                    isPlaying={isPlaying}
                    audioSettings={effectiveAudioSettings}
                    isProActive={isProActive}
                    onTrigger={triggerPlayback}
                    onLockedFeature={(featureName) =>
                      setLockedFeatureModal(featureName)
                    }
                  />
                </>
              )}

            {effectiveView === 'dashboard' &&
              !isMasterAdmin &&
              dashboardSubView === 'jadwal' && (
                <ScheduleManager
                  activeProfile={effectiveProfile}
                  onSelectProfile={setActiveProfile}
                  isProActive={isProActive}
                  onLockedFeature={(featureName) =>
                    setLockedFeatureModal(featureName)
                  }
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

            {effectiveView === 'dashboard' &&
              !isMasterAdmin &&
              dashboardSubView === 'studio' && (
                <CustomPagingPanel
                  isProActive={isProActive}
                  customPresets={customPresets}
                  onBroadcast={triggerPlayback}
                  onSavePreset={handleSaveCustomPreset}
                  onDeletePreset={handleDeleteCustomPreset}
                  onGoToProMenu={() => handleSelectView('pro')}
                />
              )}

            {effectiveView === 'history' && (
              <BroadcastHistoryPanel
                activeSubMenu={effectiveHistorySub}
                isMasterAdmin={isMasterAdmin}
                logs={broadcastLog}
                activities={visibleActivities}
                onClearLogs={() => setBroadcastLog([])}
                onClearActivities={
                  isMasterAdmin ? () => setSchoolActivities([]) : undefined
                }
                isOnline={isOnline}
                swReady={swReady}
                wakeLockSupported={wakeLock.supported}
                wakeLockActive={wakeLock.active}
                backgroundKeepaliveActive={backgroundKeepaliveActive}
                onToggleWakeLock={() => void wakeLock.toggleWakeLock()}
              />
            )}

            {effectiveView === 'audio' && isMasterAdmin && (
              <AlertTonesSettingsCard
                value={effectiveAudioSettings.alertTones}
                isMasterAdmin={true}
                variant="card"
                onChange={(nextAlertTones) =>
                  handleUpdateAudioSettings({
                    ...audioSettings,
                    alertTones: nextAlertTones,
                  })
                }
                onPreviewTone={handlePreviewAlertTone}
              />
            )}

            {effectiveView === 'audio' && !isMasterAdmin && (
              <AudioSettingsPanel
                activeSubMenu={audioSubView}
                settings={effectiveAudioSettings}
                isProActive={isProActive}
                onUpdateSettings={handleUpdateAudioSettings}
                onPreviewChime={handlePreviewChime}
                onPreviewAlertTone={handlePreviewAlertTone}
                onTestFullSequence={triggerPlayback}
                onLockedFeature={(featureName) =>
                  setLockedFeatureModal(featureName)
                }
              />
            )}

            {effectiveView === 'appearance' && (
              <AppearancePanel
                appearance={{ ...effectiveAppearance, showAuthorCredit }}
                isMasterAdmin={isMasterAdmin}
                isProActive={isProActive}
                onUpdateAppearance={setAppearance}
                onToggleAuthorCredit={handleToggleAuthorCredit}
                onLockedFeature={(featureName) =>
                  setLockedFeatureModal(featureName)
                }
              />
            )}

            {effectiveView === 'backup' && (
              <BackupAndIdentityPanel
                activeSubMenu={effectiveBackupSub}
                session={authSession}
                isProActive={isProActive}
                identity={effectiveIdentity}
                audioSettings={effectiveAudioSettings}
                activeProfile={effectiveProfile}
                schedules={activeSchedules}
                profileSchedules={profileSchedules}
                customPresets={customPresets}
                appearanceSettings={effectiveAppearance}
                schoolAccounts={schoolAccounts}
                syncConfig={syncConfig}
                syncStatus={syncStatus}
                isOnline={isOnline}
                quotaReport={quotaReport}
                probingQuota={probingQuota}
                cloudSqlStatus={cloudSqlStatus}
                lastSqlSyncAt={lastSqlSyncAt}
                cloudSqlError={cloudSqlError}
                onUpdateIdentity={handleUpdateIdentity}
                onUpdateAudioSettings={handleUpdateAudioSettings}
                onPreviewAlertTone={handlePreviewAlertTone}
                openingSound={openingSound}
                onUpdateOpeningSound={handleUpdateOpeningSound}
                developerWhatsappNumber={developerWhatsappNumber}
                onUpdateDeveloperWhatsapp={handleUpdateDeveloperWhatsapp}
                onImportBackup={handleImportBackup}
                onApplyImportedSchedules={handleApplyImportedSchedules}
                onResetDefaults={handleResetDefaults}
                onUpdateSyncConfig={handleUpdateSyncConfig}
                onSignInGoogle={() => void handleSignInGoogle()}
                onSignOutGoogle={() => void handleSignOutGoogle()}
                onPullFromAppsScript={() => void handlePullFromAppsScript()}
                onRefreshCloudSql={() => void pullHybridSyncData(false, true)}
                onRetryFirestoreQuota={() => void handleRetryFirestoreQuota()}
                onProbeFirestoreQuota={() => void handleProbeFirestoreQuota()}
                onLockedFeature={(featureName) =>
                  setLockedFeatureModal(featureName)
                }
              />
            )}

            {effectiveView === 'pro' && (
              <ProModePanel
                isMasterAdmin={isMasterAdmin}
                activeSubMenu={proSubView}
                proBillingSettings={proBillingSettings}
                onUpdateProBillingSettings={handleUpdateProBillingSettings}
                currentSchoolAccount={currentSchoolAccount}
                schoolAccounts={schoolAccounts}
                isSyncing={registrySyncing}
                onRefreshRegistry={() => void handleRefreshRegistry()}
                onSubmitPaymentProof={handleSubmitProPaymentProof}
                onActivatePro={handleActivateProMode}
                onDeactivatePro={handleDeactivateProMode}
                onClaimProTrial={handleClaimProTrial}
              />
            )}

            {effectiveView === 'support' && (
              <SupportChatPanel
                isMasterAdmin={isMasterAdmin}
                session={authSession}
                schoolAccounts={schoolAccounts}
                messages={supportMessages}
                selectedSchoolId={selectedSupportSchoolId}
                onSelectSchoolId={setSelectedSupportSchoolId}
                onSendMessage={handleSendSupportMessage}
                onDeleteMessages={handleDeleteSupportMessages}
                onMarkThreadRead={handleMarkSupportRead}
                isSyncing={supportSyncing}
                onManualSync={() => handleSyncSupportMessages(false)}
                onGoToSchoolRegistry={() => handleSelectView('dashboard')}
                onGoToProVerification={() => {
                  handleSelectView('pro');
                  setProSubView('verifikasi');
                }}
                onOpenAlertSettings={() => {
                  handleSelectView('audio');
                  if (!isMasterAdmin) {
                    setAudioSubView('otomasi_audio');
                  }
                }}
              />
            )}
          </div>
        </main>

        {/* Fixed 1-Line Mobile Footer Author Credit */}
        {showAuthorCredit && (
          <footer
            data-testid="mobile-author-credit"
            className="md:hidden shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-3 py-1.5 text-center text-[10px] sm:text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap tracking-tight overflow-hidden text-ellipsis"
          >
            Application Created By: Tamtowi Yahya
          </footer>
        )}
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

      <ProUpgradeModal
        featureName={lockedFeatureModal}
        onClose={() => setLockedFeatureModal(null)}
        onGoToProMenu={() => {
          setLockedFeatureModal(null);
          handleSelectView('pro');
        }}
      />

      <ProTrialOfferModal
        open={Boolean(
          authSession?.role === 'school_admin' &&
            isAccountEligibleForProTrial(currentSchoolAccount, nowMs) &&
            trialPromptSnoozedForId !== currentSchoolAccount?.id
        )}
        schoolName={
          currentSchoolAccount?.schoolName || authSession?.schoolName || ''
        }
        claiming={claimingProTrial}
        onClaimTrial={handleClaimProTrial}
        onDismiss={() =>
          setTrialPromptSnoozedForId(currentSchoolAccount?.id ?? null)
        }
      />
    </div>
  );
}
