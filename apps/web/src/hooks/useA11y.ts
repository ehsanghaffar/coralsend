'use client';

import { useEffect, useRef } from 'react';
import { createFocusTrap } from '@/lib/a11y';

/**
 * Hook to trap focus within an element (for modals, dialogs)
 */
export function useFocusTrap(isActive: boolean) {
  const containerRef = useRef<HTMLDivElement>(null);
  const trapRef = useRef<ReturnType<typeof createFocusTrap> | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    if (isActive) {
      trapRef.current = createFocusTrap(containerRef.current);
      trapRef.current.activate();
    } else {
      trapRef.current?.deactivate();
    }

    return () => {
      trapRef.current?.deactivate();
    };
  }, [isActive]);

  return containerRef;
}

/**
 * Hook to announce messages to screen readers
 */
export function useAnnouncer() {
  const announce = (message: string, priority: 'polite' | 'assertive' = 'polite') => {
    if (typeof window === 'undefined') return;
    
    const announcement = document.createElement('div');
    announcement.setAttribute('role', 'status');
    announcement.setAttribute('aria-live', priority);
    announcement.setAttribute('aria-atomic', 'true');
    announcement.className = 'sr-only';
    announcement.textContent = message;
    
    document.body.appendChild(announcement);
    
    setTimeout(() => {
      document.body.removeChild(announcement);
    }, 1000);
  };

  return { announce };
}

/**
 * Hook to handle keyboard shortcuts
 */
export function useKeyboardShortcuts(
  shortcuts: Record<string, () => void>,
  options: { disabled?: boolean } = {}
) {
  const { disabled = false } = options;

  useEffect(() => {
    if (disabled || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key;
      
      // Don't trigger shortcuts when typing in inputs
      if (e.target instanceof HTMLInputElement || 
          e.target instanceof HTMLTextAreaElement) {
        return;
      }

      const handler = shortcuts[key];
      if (handler) {
        e.preventDefault();
        handler();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [shortcuts, disabled]);
}

/**
 * Hook to manage focus on mount
 */
export function useAutoFocus<T extends HTMLElement>(
  shouldFocus: boolean = true
) {
  const ref = useRef<T>(null);

  useEffect(() => {
    if (shouldFocus && ref.current) {
      ref.current.focus();
    }
  }, [shouldFocus]);

  return ref;
}

export default useFocusTrap;
