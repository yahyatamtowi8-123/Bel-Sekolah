import type { SchoolAccount, SupportChatMessage, UserRole } from '../types/bell';
import {
  SCHOOL_ACCOUNTS_STORAGE_KEY,
  SUPPORT_MESSAGES_STORAGE_KEY,
  loadSchoolAccounts,
  loadSupportMessages,
} from './storage';

const CHANNEL_NAME = 'bel_sekolah_realtime_sync_v1';

export type RealtimeSyncEvent =
  | { type: 'support_message'; message: SupportChatMessage }
  | { type: 'support_read'; schoolId: string; readerRole: UserRole }
  | { type: 'support_messages_sync'; messages: SupportChatMessage[] }
  | {
      type: 'support_deleted';
      schoolId: string;
      messageIds: string[];
      clearAll?: boolean;
    }
  | { type: 'school_accounts_updated'; accounts: SchoolAccount[] };

export function broadcastRealtimeEvent(event: RealtimeSyncEvent): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return;
  }
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage(event);
    ch.close();
  } catch {
    // Ignore restricted storage/channel environments
  }
}

export function subscribeRealtimeChannel(handlers: {
  onSupportMessages?: (messages: SupportChatMessage[]) => void;
  onSupportRead?: (schoolId: string, readerRole: UserRole) => void;
  onSupportDeleted?: (
    schoolId: string,
    messageIds: string[],
    clearAll?: boolean
  ) => void;
  onSchoolAccounts?: (accounts: SchoolAccount[]) => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = (ev: MessageEvent<RealtimeSyncEvent>) => {
        const data = ev.data;
        if (!data || typeof data !== 'object') return;
        if (data.type === 'support_message' && data.message) {
          handlers.onSupportMessages?.([data.message]);
        } else if (data.type === 'support_messages_sync' && Array.isArray(data.messages)) {
          handlers.onSupportMessages?.(data.messages);
        } else if (data.type === 'support_read' && data.schoolId) {
          handlers.onSupportRead?.(data.schoolId, data.readerRole);
        } else if (data.type === 'support_deleted' && data.schoolId) {
          handlers.onSupportDeleted?.(
            data.schoolId,
            Array.isArray(data.messageIds) ? data.messageIds : [],
            data.clearAll
          );
        } else if (data.type === 'school_accounts_updated' && Array.isArray(data.accounts)) {
          handlers.onSchoolAccounts?.(data.accounts);
        }
      };
    } catch {
      ch = null;
    }
  }

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === SUPPORT_MESSAGES_STORAGE_KEY) {
      handlers.onSupportMessages?.(loadSupportMessages());
    } else if (ev.key === SCHOOL_ACCOUNTS_STORAGE_KEY) {
      handlers.onSchoolAccounts?.(loadSchoolAccounts());
    }
  };

  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener('storage', onStorage);
    if (ch) {
      try {
        ch.close();
      } catch {
        // ignore
      }
    }
  };
}
