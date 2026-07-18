'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';


interface StartupStateProps {
  /** Called automatically every `intervalMs` ms until cancelled */
  onRetry: () => void;
  /** Auto-retry interval in ms (default 4000) */
  intervalMs?: number;
  /** Optional label override */
  label?: string;
}

/**
 * Shown whenever a 503 / isStarting error is received.
 * Auto-retries every `intervalMs` ms so the user doesn't have to click.
 */
export function StartupState({
  onRetry,
  intervalMs = 4000,
  label = 'Optimus AI is starting up…',
}: StartupStateProps) {
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    timerRef.current = setInterval(() => {
      onRetry();
    }, intervalMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [onRetry, intervalMs]);

  return (
    <div className="flex flex-col items-center gap-5 py-14">
      {/* Logo */}
      <Image
        src="/assets/images/app_logo_128.png"
        alt="Optimus AI"
        width={56}
        height={56}
        style={{ borderRadius: '14px' }}
        priority
      />
      {/* Animated ring */}
      <div className="relative w-14 h-14">
        <div
          className="absolute inset-0 rounded-full border-2 border-transparent animate-spin"
          style={{
            borderTopColor: '#4A7FA5',
            borderRightColor: 'rgba(74,127,165,0.3)',
          }}
        />
        <div
          className="absolute inset-2 rounded-full flex items-center justify-center"
          style={{ background: 'rgba(74,127,165,0.08)' }}
        >
          {/* Pulse dot */}
          <div
            className="w-3 h-3 rounded-full animate-pulse"
            style={{ background: '#4A7FA5' }}
          />
        </div>
      </div>

      <div className="text-center">
        <p className="text-sm font-bold" style={{ color: '#1B2B4B' }}>
          {label}
        </p>
        <p className="text-[11px] mt-1 font-medium" style={{ color: '#9AAFC0' }}>
          This usually takes 1–2 minutes. Retrying automatically…
        </p>
      </div>

      {/* Manual retry button */}
      <button
        onClick={onRetry}
        className="text-xs font-bold px-4 py-2 rounded-xl transition-all hover:scale-105 active:scale-95"
        style={{
          background: 'rgba(74,127,165,0.1)',
          color: '#4A7FA5',
          border: '1px solid rgba(74,127,165,0.18)',
        }}
      >
        Retry now
      </button>
    </div>
  );
}
