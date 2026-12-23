import { useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';

export type ResolvedTheme = 'light' | 'dark';
export type StoredScheme = 'light' | 'dark' | null;

const STORAGE_KEY = 'color-scheme';
const FALLBACK_TRANSITION_MS = 300;

interface ViewTransitionLike {
  finished: Promise<void>;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransitionLike;
};

function getSystemScheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredScheme(): StoredScheme {
  if (typeof localStorage === 'undefined') return null;
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function syncMetaColorScheme(stored: StoredScheme) {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', stored ?? 'light dark');
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Mengelola tema gelap/terang berbasis <meta name="color-scheme"> dan CSS light-dark().
 * Mengikuti preferensi sistem secara default; override disimpan di localStorage hanya jika berbeda dari sistem.
 */
export function useTheme() {
  const [systemScheme, setSystemScheme] = useState<ResolvedTheme>(getSystemScheme);
  const [storedScheme, setStoredScheme] = useState<StoredScheme>(readStoredScheme);
  const transitionSeqRef = useRef(0);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resolvedTheme: ResolvedTheme = storedScheme ?? systemScheme;

  useEffect(() => {
    syncMetaColorScheme(storedScheme);
  }, [storedScheme]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = (e: MediaQueryListEvent) => {
      setSystemScheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', handleMediaChange);

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null;
        setStoredScheme(next);
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      mq.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorageChange);
      if (fallbackTimerRef.current !== null) {
        clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  const toggleTheme = useCallback(() => {
    const currentSystem = getSystemScheme();
    const currentResolved = readStoredScheme() ?? currentSystem;
    const target: ResolvedTheme = currentResolved === 'dark' ? 'light' : 'dark';

    let nextStored: StoredScheme = null;
    if (target !== currentSystem) {
      nextStored = target;
      try {
        localStorage.setItem(STORAGE_KEY, target);
      } catch {}
    } else {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }

    const applyThemeUpdate = (syncState: boolean) => {
      syncMetaColorScheme(nextStored);
      if (syncState) {
        flushSync(() => {
          setStoredScheme(nextStored);
        });
      } else {
        setStoredScheme(nextStored);
      }
    };

    if (typeof document === 'undefined' || prefersReducedMotion()) {
      applyThemeUpdate(false);
      return;
    }

    const root = document.documentElement;
    const seq = ++transitionSeqRef.current;

    if (fallbackTimerRef.current !== null) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }

    const docWithVT = document as DocumentWithViewTransition;
    if (typeof docWithVT.startViewTransition === 'function') {
      root.classList.remove('theme-fallback-transition');
      // Matikan sementara CSS transition per-elemen agar snapshot View Transition serempak tanpa lag/glitch
      root.classList.add('theme-transitioning');

      const cleanup = () => {
        if (transitionSeqRef.current === seq) {
          root.classList.remove('theme-transitioning');
        }
      };

      try {
        const transition = docWithVT.startViewTransition(() => {
          applyThemeUpdate(true);
        });
        transition.finished.then(cleanup, cleanup);
      } catch {
        root.classList.remove('theme-transitioning');
        applyThemeUpdate(false);
      }
      return;
    }

    // Fallback untuk browser tanpa View Transitions API: sinkronkan durasi transisi seluruh elemen
    root.classList.add('theme-fallback-transition');
    void root.offsetWidth;
    applyThemeUpdate(false);
    fallbackTimerRef.current = setTimeout(() => {
      if (transitionSeqRef.current === seq) {
        root.classList.remove('theme-fallback-transition');
      }
    }, FALLBACK_TRANSITION_MS);
  }, []);

  return {
    theme: resolvedTheme,
    isDark: resolvedTheme === 'dark',
    toggleTheme,
  };
}
