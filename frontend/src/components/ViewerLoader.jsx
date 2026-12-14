import { useState, useEffect, useLayoutEffect, useRef } from "react";

/**
 * Tracks a smooth 1-to-100 loading percentage while a database fetch or
 * document viewer load is active.
 *
 * - Activates when `active` is true and `isLoaded` is false.
 * - Advances asymptotically from 1 up to 94 while waiting, incorporating any
 *   real `externalProgress` (0-100) from axios download progress.
 * - Sweeps smoothly to 100 when `isLoaded` transitions to true, holds briefly
 *   so the user sees 100%, and then sets `showLoader` to false.
 */
export function useLoadingProgress({
  active = false,
  isLoaded = true,
  externalProgress = 0,
  sessionKey = 0,
} = {}) {
  const [showLoader, setShowLoader] = useState(false);
  const [progress, setProgress] = useState(1);
  const progressRef = useRef(1);
  const externalTargetRef = useRef(0);
  const wasWaitingRef = useRef(false);
  const lastSessionRef = useRef(sessionKey);

  const updateProgress = (nextVal) => {
    const clamped = Math.max(1, Math.min(100, Math.round(nextVal)));
    progressRef.current = clamped;
    setProgress(clamped);
  };

  // Start or reset loader before paint when active session begins or sessionKey changes
  useLayoutEffect(() => {
    const sessionChanged = lastSessionRef.current !== sessionKey;
    lastSessionRef.current = sessionKey;

    if (!active) {
      wasWaitingRef.current = false;
      externalTargetRef.current = 0;
      setShowLoader(false);
      updateProgress(1);
      return;
    }

    if (!isLoaded && (!wasWaitingRef.current || sessionChanged)) {
      wasWaitingRef.current = true;
      externalTargetRef.current = 0;
      setShowLoader(true);
      updateProgress(1);
    }
  }, [active, isLoaded, sessionKey]);

  // Track real network download progress as a target cap (never jumping abruptly)
  useEffect(() => {
    if (!active || isLoaded || !showLoader) return;
    if (typeof externalProgress === "number" && externalProgress > 0) {
      externalTargetRef.current = Math.min(94, Math.max(1, Math.round(externalProgress)));
    }
  }, [active, isLoaded, showLoader, externalProgress]);

  // Smooth, balanced progression while waiting, and gentle sweep to 100 on completion
  useEffect(() => {
    if (!active || !showLoader) return;

    if (!isLoaded) {
      const timer = setInterval(() => {
        const current = progressRef.current;
        if (current >= 94) return;
        let step = 1;
        if (externalTargetRef.current > current) {
          step = Math.min(3, externalTargetRef.current - current);
        } else if (current < 30) {
          step = 2;
        } else if (current < 65) {
          step = 2;
        } else if (current < 85) {
          step = 1;
        } else {
          step = Math.random() > 0.5 ? 1 : 0;
        }

        if (step > 0) {
          updateProgress(Math.min(94, current + step));
        }
      }, 130);

      return () => clearInterval(timer);
    }

    // isLoaded became true -> glide smoothly from current % to 100% (~0.9-1.2s total)
    let hideTimeout = null;
    const finishTimer = setInterval(() => {
      const current = progressRef.current;
      if (current >= 100) {
        clearInterval(finishTimer);
        hideTimeout = setTimeout(() => {
          wasWaitingRef.current = false;
          setShowLoader(false);
        }, 260);
        return;
      }
      const remaining = 100 - current;
      const step = Math.max(2, Math.ceil(remaining / 14));
      updateProgress(Math.min(100, current + step));
    }, 32);

    return () => {
      clearInterval(finishTimer);
      if (hideTimeout) clearTimeout(hideTimeout);
    };
  }, [active, isLoaded, showLoader]);

  return { showLoader: showLoader || (active && !isLoaded), progress };
}

/**
 * Reusable Loading Spinner + 1-to-100 Progress Bar for Viewer Tabs & Modals.
 */
export default function ViewerLoader({
  progress = 1,
  title = "Loading Document...",
  subtitle = "Fetching from database...",
  overlay = true,
}) {
  const safeProgress = Math.max(1, Math.min(100, Math.round(progress)));

  const statusLabel =
    safeProgress < 35
      ? "Connecting to database..."
      : safeProgress < 75
      ? "Fetching material..."
      : safeProgress < 100
      ? "Loading viewer..."
      : "Ready!";

  const wrapperClass = overlay
    ? "absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 px-6 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm transition-opacity duration-300"
    : "py-12 px-6 flex flex-col items-center justify-center gap-4";

  return (
    <div
      className={wrapperClass}
      role="status"
      aria-live="polite"
      aria-label={`${title} ${safeProgress}%`}
    >
      {/* Title & Subtitle */}
      <div className="text-center max-w-xs">
        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
          {title}
        </p>
      </div>

      {/* 1 to 100 Loading Progress Bar */}
      <div className="w-60 sm:w-72">
        <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden shadow-inner">
          <div
            className="h-full rounded-full bg-[#0284c7] transition-all duration-100 ease-out"
            style={{ width: `${safeProgress}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] font-semibold">
          <span className="text-slate-500 dark:text-slate-400">{statusLabel}</span>
          <span className="font-extrabold text-[#0284c7] tabular-nums">
            {safeProgress} / 100
          </span>
        </div>
      </div>
    </div>
  );
}
