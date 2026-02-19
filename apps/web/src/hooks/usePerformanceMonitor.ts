'use client';

import { useEffect, useCallback } from 'react';
import { 
  initPerformanceMonitoring, 
  measureLCP, 
  measureCLS, 
  measureFID, 
  measureFCP,
  measureTTFB,
  marks,
  measureTransfer,
  getNavigationTiming 
} from '@/lib/performance';

interface UsePerformanceMonitorOptions {
  enabled?: boolean;
  onMetric?: (metric: { name: string; value: number; rating: string }) => void;
}

/**
 * Hook to initialize performance monitoring
 */
export function usePerformanceMonitor(options: UsePerformanceMonitorOptions = {}) {
  const { enabled = true, onMetric } = options;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    // Initialize all Core Web Vitals monitoring
    const cleanupFns: Array<() => void> = [];

    // Set up metric callbacks
    const handleMetric = (metric: { name: string; value: number; rating: string }) => {
      onMetric?.(metric);
    };

    // Measure all Core Web Vitals
    measureLCP(handleMetric);
    measureCLS(handleMetric);
    measureFID(handleMetric);
    measureFCP(handleMetric);
    measureTTFB(handleMetric);

    return () => {
      cleanupFns.forEach(cleanup => cleanup());
    };
  }, [enabled, onMetric]);
}

/**
 * Hook to measure component render time
 */
export function useComponentPerformance(componentName: string) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      marks.start(`render-${componentName}`);
      
      return () => {
        const duration = marks.end(`render-${componentName}`);
        if (duration) {
          console.log(`[Performance] ${componentName} rendered in ${duration.toFixed(2)}ms`);
        }
      };
    }
  }, [componentName]);
}

/**
 * Hook to measure WebRTC connection establishment
 */
export function useWebRTCPerformance() {
  const startConnection = useCallback((peerId: string) => {
    marks.start(`webrtc-connect-${peerId}`);
  }, []);

  const endConnection = useCallback((peerId: string) => {
    const duration = marks.end(`webrtc-connect-${peerId}`);
    if (duration && process.env.NODE_ENV === 'development') {
      console.log(`[WebRTC] Connection to ${peerId} established in ${duration.toFixed(2)}ms`);
    }
    return duration;
  }, []);

  const measureFileTransfer = useCallback((fileId: string, bytes: number, duration: number) => {
    measureTransfer(fileId, bytes, duration);
  }, []);

  return {
    startConnection,
    endConnection,
    measureFileTransfer,
  };
}

/**
 * Hook to get navigation timing information
 */
export function useNavigationTiming() {
  return getNavigationTiming();
}

export default usePerformanceMonitor;
