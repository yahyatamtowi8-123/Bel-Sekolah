import { useEffect, useRef } from 'react';

/**
 * Precision 1-second ticker backed by an inline Web Worker so browsers do not
 * throttle or freeze scheduled bell ticks when the tab is minimized, switched,
 * or running in the background while the screen is not in standby.
 */
export function usePrecisionTicker(onTick: () => void): void {
  const callbackRef = useRef(onTick);
  callbackRef.current = onTick;

  useEffect(() => {
    let worker: Worker | null = null;
    let blobUrl: string | null = null;
    let fallbackTimer: number | null = null;

    const handleVisibilityOrFocus = () => {
      callbackRef.current();
    };

    if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
      try {
        const workerCode = `
          let timer = null;
          self.onmessage = function(e) {
            if (e.data === 'start') {
              if (timer) clearInterval(timer);
              timer = setInterval(function() { self.postMessage('tick'); }, 1000);
            } else if (e.data === 'stop') {
              if (timer) clearInterval(timer);
              timer = null;
            }
          };
        `;
        const blob = new Blob([workerCode], { type: 'application/javascript' });
        blobUrl = URL.createObjectURL(blob);
        worker = new Worker(blobUrl);
        worker.onmessage = () => {
          callbackRef.current();
        };
        worker.postMessage('start');
      } catch {
        worker = null;
      }
    }

    if (!worker && typeof window !== 'undefined') {
      fallbackTimer = window.setInterval(() => {
        callbackRef.current();
      }, 1000);
    }

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      if (worker) {
        worker.postMessage('stop');
        worker.terminate();
      }
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
      if (fallbackTimer !== null) {
        window.clearInterval(fallbackTimer);
      }
    };
  }, []);
}
