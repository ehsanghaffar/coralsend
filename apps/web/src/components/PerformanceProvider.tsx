'use client';

import { useEffect } from 'react';
import { initPerformanceMonitoring } from '@/lib/performance';

/**
 * Provider component that initializes performance monitoring
 * Tracks Core Web Vitals and custom metrics
 */
export function PerformanceProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Initialize Core Web Vitals monitoring
    initPerformanceMonitoring();
    
    // Log navigation timing in development
    if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
      window.addEventListener('load', () => {
        setTimeout(() => {
          const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
          if (navigation) {
            console.log('[Performance] Navigation Timing:', {
              dns: `${(navigation.domainLookupEnd - navigation.domainLookupStart).toFixed(0)}ms`,
              tcp: `${(navigation.connectEnd - navigation.connectStart).toFixed(0)}ms`,
              ttfb: `${(navigation.responseStart - navigation.startTime).toFixed(0)}ms`,
              dom: `${(navigation.domComplete - navigation.responseEnd).toFixed(0)}ms`,
              total: `${(navigation.loadEventEnd - navigation.startTime).toFixed(0)}ms`,
            });
          }
        }, 0);
      });
    }
  }, []);

  return <>{children}</>;
}

export default PerformanceProvider;
