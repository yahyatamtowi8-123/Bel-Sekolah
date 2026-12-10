import type {
  AlertSoundPreferences,
  AlertToneChannel,
  AlertToneItemConfig,
  AlertTonePresetId,
  SchoolAccount,
  SupportChatMessage,
  UserRole,
} from '../types/bell';
import { resolveAccountProStatus } from './proTierLogic';

export const ALERT_TONE_PRESET_LABELS: Record<AlertTonePresetId, string> = {
  notif_chime: 'Kristal Notifikasi (2 Nada Naik)',
  notif_bell: 'Lonceng Meja Hangat (Bell)',
  notif_sparkle: 'Kilau Harmoni (3 Nada Cerah)',
  msg_pop: 'Chat Pop Modern (2 Ketuk)',
  msg_marimba: 'Marimba Pesan Lembut (3 Nada)',
  msg_ping: 'Ping Sonar Halus (2 Nada)',
  custom: 'Audio Perangkat Kustom (Unggahan)',
};

export const NOTIFICATION_PRESET_OPTIONS: AlertTonePresetId[] = [
  'notif_chime',
  'notif_bell',
  'notif_sparkle',
  'custom',
];

export const INCOMING_MESSAGE_PRESET_OPTIONS: AlertTonePresetId[] = [
  'msg_pop',
  'msg_marimba',
  'msg_ping',
  'custom',
];

export const DEFAULT_ALERT_SOUND_PREFERENCES: AlertSoundPreferences = {
  notification: {
    enabled: true,
    preset: 'notif_chime',
    volume: 0.85,
    customDataUrl: null,
    customName: null,
  },
  incomingMessage: {
    enabled: true,
    preset: 'msg_pop',
    volume: 0.85,
    customDataUrl: null,
    customName: null,
  },
};

export function clampAlertVolume(raw: unknown, fallback = 0.85): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(0.05, Math.min(1, Math.round(raw * 100) / 100));
}

export function normalizeAlertPreset(
  raw: unknown,
  channel: AlertToneChannel,
  hasCustomAudio: boolean
): AlertTonePresetId {
  const defaultPreset: AlertTonePresetId =
    channel === 'notification' ? 'notif_chime' : 'msg_pop';

  if (
    raw === 'notif_chime' ||
    raw === 'notif_bell' ||
    raw === 'notif_sparkle' ||
    raw === 'msg_pop' ||
    raw === 'msg_marimba' ||
    raw === 'msg_ping'
  ) {
    return raw;
  }

  if (raw === 'custom') {
    return hasCustomAudio ? 'custom' : defaultPreset;
  }

  return defaultPreset;
}

export function normalizeAlertToneItem(
  raw: Partial<AlertToneItemConfig> | null | undefined,
  channel: AlertToneChannel
): AlertToneItemConfig {
  const defaults =
    channel === 'notification'
      ? DEFAULT_ALERT_SOUND_PREFERENCES.notification
      : DEFAULT_ALERT_SOUND_PREFERENCES.incomingMessage;

  if (!raw || typeof raw !== 'object') {
    return { ...defaults };
  }

  const customDataUrl =
    typeof raw.customDataUrl === 'string' && raw.customDataUrl.startsWith('data:audio/')
      ? raw.customDataUrl
      : null;

  const customName =
    customDataUrl && typeof raw.customName === 'string' && raw.customName.trim()
      ? raw.customName.trim().slice(0, 140)
      : customDataUrl
      ? 'Audio Kustom'
      : null;

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
    preset: normalizeAlertPreset(raw.preset, channel, Boolean(customDataUrl)),
    volume: clampAlertVolume(raw.volume, defaults.volume),
    customDataUrl,
    customName,
  };
}

export function normalizeAlertSoundPreferences(
  raw: Partial<AlertSoundPreferences> | null | undefined
): AlertSoundPreferences {
  return {
    notification: normalizeAlertToneItem(raw?.notification, 'notification'),
    incomingMessage: normalizeAlertToneItem(
      raw?.incomingMessage,
      'incoming_message'
    ),
  };
}

export function resolvePlayableAlertPreset(
  item: AlertToneItemConfig,
  channel: AlertToneChannel
): {
  preset: Exclude<AlertTonePresetId, 'custom'>;
  customDataUrl: string | null;
  volume: number;
} {
  const fallbackPreset: Exclude<AlertTonePresetId, 'custom'> =
    channel === 'notification' ? 'notif_chime' : 'msg_pop';
  const normalized = normalizeAlertToneItem(item, channel);
  if (normalized.preset === 'custom' && normalized.customDataUrl) {
    return {
      preset: fallbackPreset,
      customDataUrl: normalized.customDataUrl,
      volume: normalized.volume,
    };
  }
  return {
    preset:
      normalized.preset === 'custom' ? fallbackPreset : normalized.preset,
    customDataUrl: null,
    volume: normalized.volume,
  };
}

/**
 * Computes newly arrived unread incoming support message IDs without firing
 * on initial snapshot hydration.
 */
export function detectNewIncomingMessageAlert(input: {
  messages: SupportChatMessage[];
  knownIds: Set<string> | null;
  currentRole: UserRole;
  ownSchoolId?: string;
}): {
  nextKnownIds: Set<string>;
  newestIncoming: SupportChatMessage | null;
} {
  const nextKnownIds = new Set<string>();
  const relevant: SupportChatMessage[] = [];

  for (const msg of input.messages) {
    if (!msg?.id) continue;
    nextKnownIds.add(msg.id);

    const isForCurrentUser =
      input.currentRole === 'master_admin'
        ? msg.senderRole === 'school_admin' && !msg.readByMaster
        : Boolean(input.ownSchoolId) &&
          msg.schoolId === input.ownSchoolId &&
          msg.senderRole === 'master_admin' &&
          !msg.readBySchool;

    if (isForCurrentUser) {
      relevant.push(msg);
    }
  }

  // First snapshot hydration establishes baseline only
  if (input.knownIds === null) {
    return { nextKnownIds, newestIncoming: null };
  }

  const unseen = relevant.filter((msg) => !input.knownIds!.has(msg.id));
  if (unseen.length === 0) {
    return { nextKnownIds, newestIncoming: null };
  }

  unseen.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  return {
    nextKnownIds,
    newestIncoming: unseen[unseen.length - 1] ?? null,
  };
}

export interface NotificationSnapshot {
  pendingRegIds: Set<string>;
  pendingProIds: Set<string>;
  ownAccountStateKey: string | null;
}

export function buildNotificationSnapshot(input: {
  accounts: SchoolAccount[];
  currentRole: UserRole;
  ownSchoolId?: string;
  nowMs?: number;
}): NotificationSnapshot {
  const nowMs = input.nowMs ?? Date.now();
  const pendingRegIds = new Set<string>();
  const pendingProIds = new Set<string>();
  let ownAccountStateKey: string | null = null;

  for (const acc of input.accounts) {
    if (!acc?.id) continue;
    if (acc.status === 'pending') {
      pendingRegIds.add(acc.id);
    }
    if (resolveAccountProStatus(acc, nowMs) === 'pending') {
      pendingProIds.add(acc.id);
    }
    if (input.currentRole === 'school_admin' && input.ownSchoolId === acc.id) {
      const effectivePro = resolveAccountProStatus(acc, nowMs);
      ownAccountStateKey = `${acc.status}:${effectivePro}`;
    }
  }

  return {
    pendingRegIds,
    pendingProIds,
    ownAccountStateKey,
  };
}

/**
 * Detects newly added pending registrations / Mode Pro verifications (Master Admin)
 * or meaningful account status/Pro transitions (School Admin), skipping initial load.
 */
export function detectNewNotificationAlert(input: {
  accounts: SchoolAccount[];
  previousSnapshot: NotificationSnapshot | null;
  currentRole: UserRole;
  ownSchoolId?: string;
  nowMs?: number;
}): {
  nextSnapshot: NotificationSnapshot;
  shouldPlay: boolean;
  reason: 'new_registration' | 'new_pro_request' | 'account_update' | null;
} {
  const nextSnapshot = buildNotificationSnapshot(input);

  if (input.previousSnapshot === null) {
    return { nextSnapshot, shouldPlay: false, reason: null };
  }

  if (input.currentRole === 'master_admin') {
    for (const id of nextSnapshot.pendingRegIds) {
      if (!input.previousSnapshot.pendingRegIds.has(id)) {
        return { nextSnapshot, shouldPlay: true, reason: 'new_registration' };
      }
    }
    for (const id of nextSnapshot.pendingProIds) {
      if (!input.previousSnapshot.pendingProIds.has(id)) {
        return { nextSnapshot, shouldPlay: true, reason: 'new_pro_request' };
      }
    }
    return { nextSnapshot, shouldPlay: false, reason: null };
  }

  // School Admin: notify when account approval/Pro status changes meaningfully
  if (
    nextSnapshot.ownAccountStateKey &&
    input.previousSnapshot.ownAccountStateKey &&
    nextSnapshot.ownAccountStateKey !== input.previousSnapshot.ownAccountStateKey
  ) {
    const [, nextPro] = nextSnapshot.ownAccountStateKey.split(':');
    const [prevStatus, prevPro] = input.previousSnapshot.ownAccountStateKey.split(':');
    const [nextStatus] = nextSnapshot.ownAccountStateKey.split(':');

    if (
      (prevStatus === 'pending' && nextStatus !== 'pending') ||
      (prevPro !== nextPro && (nextPro === 'active' || nextPro === 'expired'))
    ) {
      return { nextSnapshot, shouldPlay: true, reason: 'account_update' };
    }
  }

  return { nextSnapshot, shouldPlay: false, reason: null };
}
