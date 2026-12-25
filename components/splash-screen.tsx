'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';

const SPLASH_KEY = 'aidol:splash-shown';

export function SplashScreen() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SPLASH_KEY)) return;
      sessionStorage.setItem(SPLASH_KEY, '1');
      setVisible(true);
      const timer = window.setTimeout(() => setVisible(false), 5000);
      return () => window.clearTimeout(timer);
    } catch {
      setVisible(true);
      const timer = window.setTimeout(() => setVisible(false), 5000);
      return () => window.clearTimeout(timer);
    }
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-base"
    >
      <Image src="/logo.png" alt="ENGLISH AIdol" width={192} height={96} className="h-24 w-auto object-contain" />
      <p className="text-sm font-medium text-content-muted">Loading your learning space…</p>
      <div className="h-1.5 w-40 overflow-hidden rounded-full bg-base-sunken">
        <div className="h-full w-1/3 animate-pulse rounded-full bg-emerald-500" />
      </div>
    </div>
  );
}