import { useCallback, useEffect, useRef } from 'react';

/**
 * Keeps the device screen always awake (preventing auto-dim / screen lock)
 * via the Screen Wake Lock API, with a silent looping 2x2 canvas-stream video
 * fallback for older mobile browsers/WebViews that do not expose wakeLock.
 */
export function useWakeLock(enabled: boolean): { requestNow: () => void } {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const fallbackVideoRef = useRef<HTMLVideoElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const stopFallbackVideo = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    const video = fallbackVideoRef.current;
    if (video) {
      try {
        video.pause();
        const stream = video.srcObject as MediaStream | null;
        stream?.getTracks().forEach((t) => t.stop());
        video.srcObject = null;
        video.remove();
      } catch {
        // Ignore cleanup errors on restricted webviews
      }
      fallbackVideoRef.current = null;
    }
    fallbackCanvasRef.current = null;
  }, []);

  const startFallbackVideo = useCallback(() => {
    if (fallbackVideoRef.current || !mountedRef.current) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 2;
      canvas.height = 2;
      const ctx = canvas.getContext('2d');
      if (!ctx || typeof canvas.captureStream !== 'function') return;

      let flip = false;
      const drawTick = () => {
        flip = !flip;
        ctx.fillStyle = flip ? '#010205' : '#020306';
        ctx.fillRect(0, 0, 2, 2);
      };
      drawTick();
      fallbackTimerRef.current = window.setInterval(drawTick, 4000);

      const video = document.createElement('video');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.setAttribute('muted', '');
      video.setAttribute('loop', '');
      video.setAttribute('aria-hidden', 'true');
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.style.position = 'fixed';
      video.style.width = '1px';
      video.style.height = '1px';
      video.style.opacity = '0';
      video.style.pointerEvents = 'none';
      video.style.bottom = '0';
      video.style.right = '0';
      video.srcObject = canvas.captureStream(1);
      document.body.appendChild(video);

      fallbackCanvasRef.current = canvas;
      fallbackVideoRef.current = video;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Will succeed once invoked inside a user gesture
        });
      }
    } catch {
      stopFallbackVideo();
    }
  }, [stopFallbackVideo]);

  const requestNow = useCallback(() => {
    if (!enabled || !mountedRef.current) return;
    if (document.visibilityState !== 'visible') return;

    if (typeof navigator !== 'undefined' && navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
      if (sentinelRef.current && !sentinelRef.current.released) return;
      navigator.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (!mountedRef.current || !enabled) {
            sentinel.release().catch(() => {});
            return;
          }
          sentinelRef.current = sentinel;
          stopFallbackVideo();
          const onRelease = () => {
            sentinel.removeEventListener('release', onRelease);
            if (sentinelRef.current === sentinel) {
              sentinelRef.current = null;
            }
          };
          sentinel.addEventListener('release', onRelease);
        })
        .catch(() => {
          // Blocked (e.g. iframe policy or battery saver) -> engage silent video fallback
          startFallbackVideo();
        });
    } else {
      startFallbackVideo();
    }
  }, [enabled, startFallbackVideo, stopFallbackVideo]);

  useEffect(() => {
    mountedRef.current = true;
    if (!enabled) return;

    requestNow();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestNow();
      }
    };
    const onFocus = () => requestNow();
    const onPointerGesture = () => requestNow();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pageshow', onFocus);
    window.addEventListener('pointerdown', onPointerGesture, { passive: true });

    // Periodic safety check in case mobile OS silently dropped the lock
    const watchdog = window.setInterval(() => {
      if (document.visibilityState === 'visible' && (!sentinelRef.current || sentinelRef.current.released)) {
        requestNow();
      }
    }, 15000);

    return () => {
      mountedRef.current = false;
      window.clearInterval(watchdog);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pageshow', onFocus);
      window.removeEventListener('pointerdown', onPointerGesture);
      if (sentinelRef.current) {
        sentinelRef.current.release().catch(() => {});
        sentinelRef.current = null;
      }
      stopFallbackVideo();
    };
  }, [enabled, requestNow, stopFallbackVideo]);

  return { requestNow };
}
