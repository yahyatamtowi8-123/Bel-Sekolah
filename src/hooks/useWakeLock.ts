import { useCallback, useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

export function useWakeLock() {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const desiredRef = useRef(false);

  useEffect(() => {
    setSupported(typeof navigator !== 'undefined' && 'wakeLock' in navigator);
  }, []);

  const requestLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return false;
    }
    try {
      const wakeLock = (
        navigator as unknown as {
          wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        }
      ).wakeLock;
      const sentinel = await wakeLock.request('screen');
      sentinelRef.current = sentinel;
      desiredRef.current = true;
      setActive(true);

      sentinel.addEventListener?.('release', () => {
        if (!desiredRef.current) {
          setActive(false);
        }
      });
      return true;
    } catch {
      setActive(false);
      return false;
    }
  }, []);

  const releaseLock = useCallback(async () => {
    desiredRef.current = false;
    if (sentinelRef.current) {
      try {
        await sentinelRef.current.release();
      } catch {
        // ignore
      }
      sentinelRef.current = null;
    }
    setActive(false);
  }, []);

  const toggleWakeLock = useCallback(async () => {
    if (active) {
      await releaseLock();
    } else {
      await requestLock();
    }
  }, [active, releaseLock, requestLock]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && desiredRef.current) {
        void requestLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseLock();
    };
  }, [requestLock, releaseLock]);

  return {
    supported,
    active,
    toggleWakeLock,
  };
}
