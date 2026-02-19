/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sun, Moon } from 'lucide-react';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'coralsend_theme';

type Theme = 'light' | 'dark' | 'system';

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function getStoredTheme(): Theme {
  if (typeof window === 'undefined') return 'system';
  const stored = localStorage.getItem(STORAGE_KEY) as Theme | null;
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

function getResolvedTheme(): 'light' | 'dark' {
  const stored = getStoredTheme();
  if (stored === 'light') return 'light';
  if (stored === 'dark') return 'dark';
  return getSystemTheme();
}

function applyTheme(stored: Theme, resolved: 'light' | 'dark') {
  document.documentElement.classList.remove('light', 'dark');
  if (stored === 'light' || stored === 'dark') {
    document.documentElement.classList.add(stored);
  }
}

export function ThemeToggle({ className }: { className?: string }) {
  const [resolved, setResolved] = useState<'light' | 'dark'>(() => {
    // Initialize state on server or first render
    if (typeof window === 'undefined') return 'dark';
    return getResolvedTheme();
  });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Sync with actual stored theme on mount
    const stored = getStoredTheme();
    const resolvedTheme = stored === 'system' ? getSystemTheme() : stored;
    setResolved(resolvedTheme);
    applyTheme(stored, resolvedTheme);
  }, []);

  // Mount effect - runs after paint
  useLayoutEffect(() => {
    setMounted(true);
    
    // Set up listener for system theme changes
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handler = () => {
      const currentStored = getStoredTheme();
      if (currentStored === 'system') {
        const systemTheme = getSystemTheme();
        setResolved(systemTheme);
        applyTheme('system', systemTheme);
      }
    };
    mq.addEventListener('change', handler);

    return () => mq.removeEventListener('change', handler);
  }, []);

  const cycle = () => {
    const stored = getStoredTheme();
    let next: Theme;
    if (stored === 'system') next = 'light';
    else if (stored === 'light') next = 'dark';
    else next = 'system';

    localStorage.setItem(STORAGE_KEY, next);
    const resolvedNext = next === 'system' ? getSystemTheme() : next;
    setResolved(resolvedNext);
    applyTheme(next, resolvedNext);
  };

  if (!mounted) {
    return (
      <div className={cn('w-9 h-9 rounded-lg', className)} aria-hidden />
    );
  }

  return (
    <button
      type="button"
      onClick={cycle}
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-lg',
        'glass border border-[var(--border-soft)]',
        'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
        'hover:bg-[var(--surface-glass-strong)] transition-colors',
        'focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 focus:ring-offset-[var(--bg-base)]',
        className
      )}
      aria-label={`Theme: ${resolved}. Click to cycle`}
      title={`Theme: ${resolved}. Click to cycle`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {resolved === 'dark' ? (
          <motion.div
            key="moon"
            initial={{ opacity: 0, rotate: -90, scale: 0.5 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: 90, scale: 0.5 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <Moon className="w-4 h-4" />
          </motion.div>
        ) : (
          <motion.div
            key="sun"
            initial={{ opacity: 0, rotate: 90, scale: 0.5 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: -90, scale: 0.5 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <Sun className="w-4 h-4" />
          </motion.div>
        )}
      </AnimatePresence>
    </button>
  );
}
