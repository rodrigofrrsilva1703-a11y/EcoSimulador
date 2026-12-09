import React, { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';

/**
 * Safely attempts to lock screen orientation to landscape on mobile browsers
 * that support the Screen Orientation API (Android Chrome/Edge/PWA).
 * Silently no-ops on iOS Safari or desktop browsers without throwing errors.
 */
export function tryLockLandscape(): void {
  if (typeof window === 'undefined') return;
  try {
    const isTouch =
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches) ||
      navigator.maxTouchPoints > 0;
    if (!isTouch) return;

    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
      | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      orientation.lock('landscape').catch(() => {
        // Ignore NotSupportedError / SecurityError when not fullscreen or on iOS
      });
    }
  } catch {
    // Silent fallback
  }
}

function isMobilePortraitNow(): boolean {
  if (typeof window === 'undefined') return false;
  const isTouch =
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches) ||
    navigator.maxTouchPoints > 0;
  if (!isTouch) return false;

  const w = window.innerWidth;
  const h = window.innerHeight;
  const shortestSide = Math.min(w, h);
  // Mobile phone (not large desktop touchscreen): shortest side <= 620px and currently portrait (w < h)
  return shortestSide <= 620 && w < h;
}

export const RotateDeviceOverlay: React.FC = () => {
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() => isMobilePortraitNow());
  const [dismissed, setDismissed] = useState<boolean>(false);
  const wasPortraitRef = useRef<boolean>(isPortraitMobile);

  useEffect(() => {
    let settleTimer: number | null = null;

    const checkOrientation = () => {
      const portraitNow = isMobilePortraitNow();
      setIsPortraitMobile(portraitNow);

      // When user rotates from portrait -> landscape, fire resize passes so Three.js fills 100% cleanly
      if (wasPortraitRef.current && !portraitNow) {
        window.dispatchEvent(new Event('resize'));
        if (settleTimer !== null) window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => {
          window.dispatchEvent(new Event('resize'));
        }, 160);
      }
      wasPortraitRef.current = portraitNow;
    };

    const handleOrientationChange = () => {
      checkOrientation();
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(checkOrientation, 180);
    };

    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', handleOrientationChange);
    window.screen?.orientation?.addEventListener?.('change', handleOrientationChange);

    return () => {
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', handleOrientationChange);
      window.screen?.orientation?.removeEventListener?.('change', handleOrientationChange);
    };
  }, []);

  if (!isPortraitMobile || dismissed) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center p-6 bg-[#060b16]/96 text-center select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rotate-device-title"
    >
      <div className="max-w-xs w-full flex flex-col items-center gap-5">
        {/* Animated Rotating Smartphone Graphic */}
        <div className="relative w-24 h-24 flex items-center justify-center">
          <div className="absolute inset-2 rounded-full bg-sky-500/12 border border-sky-400/25" />
          <div className="animate-rotate-phone relative flex items-center justify-center">
            <svg
              viewBox="0 0 64 96"
              className="w-12 h-[72px] text-sky-300 drop-shadow-[0_0_16px_rgba(56,189,248,0.35)]"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="6"
                y="4"
                width="52"
                height="88"
                rx="11"
                fill="#0b1529"
                stroke="currentColor"
                strokeWidth="3.5"
              />
              <line
                x1="24"
                y1="12"
                x2="40"
                y2="12"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeOpacity="0.65"
              />
              <rect
                x="13"
                y="20"
                width="38"
                height="56"
                rx="4"
                fill="#0f2544"
                stroke="#38bdf8"
                strokeOpacity="0.4"
                strokeWidth="1.5"
              />
              {/* Tiny isometric diamond representing the 3D island */}
              <polygon
                points="32,36 44,44 32,52 20,44"
                fill="#38bdf8"
                fillOpacity="0.65"
              />
              <polygon points="32,29 38,33 32,37 26,33" fill="#fbbf24" />
              <circle cx="32" cy="84" r="3" fill="currentColor" fillOpacity="0.65" />
            </svg>
          </div>
          <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-slate-900 border border-sky-400/50 flex items-center justify-center text-sky-300 shadow-lg">
            <RotateCw className="w-3.5 h-3.5" />
          </span>
        </div>

        {/* Clear Copy */}
        <div className="space-y-2">
          <h2 id="rotate-device-title" className="text-lg font-bold text-white tracking-tight">
            Gire o celular na horizontal para jogar
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            O mapa 3D e os controles funcionam melhor com a tela deitada
          </p>
        </div>

        {/* Optional Quick Dismiss Link */}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="mt-2 text-[11px] font-medium text-slate-400 hover:text-sky-300 underline underline-offset-4 transition-colors cursor-pointer py-1 px-2"
        >
          Jogar em pé mesmo assim
        </button>
      </div>
    </div>
  );
};
