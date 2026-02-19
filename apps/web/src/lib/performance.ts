/**
 * Performance monitoring utilities for CoralSend
 * Tracks Core Web Vitals and custom metrics
 */

// Types for performance metrics
type MetricName = 'LCP' | 'FID' | 'CLS' | 'FCP' | 'TTFB' | 'INP';

interface Metric {
  name: MetricName;
  value: number;
  rating: 'good' | 'needs-improvement' | 'poor';
  delta?: number;
  entries?: PerformanceEntry[];
}

type MetricHandler = (metric: Metric) => void;

// Thresholds based on Core Web Vitals
const THRESHOLDS: Record<MetricName, { good: number; poor: number }> = {
  LCP: { good: 2500, poor: 4000 },
  FID: { good: 100, poor: 300 },
  CLS: { good: 0.1, poor: 0.25 },
  FCP: { good: 1800, poor: 3000 },
  TTFB: { good: 800, poor: 1800 },
  INP: { good: 200, poor: 500 },
};

/**
 * Get rating based on metric value and thresholds
 */
function getRating(name: MetricName, value: number): Metric['rating'] {
  const thresholds = THRESHOLDS[name];
  if (value <= thresholds.good) return 'good';
  if (value <= thresholds.poor) return 'needs-improvement';
  return 'poor';
}

/**
 * Report metric to console and optionally to analytics
 */
function reportMetric(metric: Metric): void {
  // Log to console in development
  if (process.env.NODE_ENV === 'development') {
    console.log(`[Performance] ${metric.name}: ${metric.value.toFixed(2)} (${metric.rating})`);
  }
  
  // Send to analytics in production
  if (process.env.NODE_ENV === 'production' && typeof window !== 'undefined') {
    // Send to Vercel Analytics or custom endpoint
    if ('gtag' in window) {
      const gtag = (window as Record<string, unknown>).gtag as ((...args: unknown[]) => void) | undefined;
      gtag?.('event', 'web_vitals', {
        event_category: 'Web Vitals',
        event_label: metric.name,
        value: Math.round(metric.value),
        custom_parameter_1: metric.rating,
      });
    }
  }
}

/**
 * Measure Largest Contentful Paint (LCP)
 */
export function measureLCP(callback?: MetricHandler): void {
  if (typeof window === 'undefined') return;
  
  try {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const lastEntry = entries[entries.length - 1];
      const metric: Metric = {
        name: 'LCP',
        value: lastEntry.startTime,
        rating: getRating('LCP', lastEntry.startTime),
        entries,
      };
      reportMetric(metric);
      callback?.(metric);
    });
    
    observer.observe({ entryTypes: ['largest-contentful-paint'] });
  } catch (e) {
    console.warn('LCP measurement not supported');
  }
}

/**
 * Measure First Input Delay (FID) / Interaction to Next Paint (INP)
 */
export function measureFID(callback?: MetricHandler): void {
  if (typeof window === 'undefined') return;
  
  try {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      entries.forEach((entry) => {
        const delay = (entry as PerformanceEventTiming).processingStart - entry.startTime;
        const metric: Metric = {
          name: 'FID',
          value: delay,
          rating: getRating('FID', delay),
          entries: [entry],
        };
        reportMetric(metric);
        callback?.(metric);
      });
    });
    
    observer.observe({ entryTypes: ['first-input'] });
  } catch (e) {
    console.warn('FID measurement not supported');
  }
}

/**
 * Measure Cumulative Layout Shift (CLS)
 */
export function measureCLS(callback?: MetricHandler): void {
  if (typeof window === 'undefined') return;

  let clsValue = 0;
  const clsEntries: PerformanceEntry[] = [];

  try {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      entries.forEach((entry) => {
        // Only count if the shift was not recent input
        const layoutShiftEntry = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
        if (!layoutShiftEntry.hadRecentInput) {
          clsValue += layoutShiftEntry.value ?? 0;
          clsEntries.push(entry);
        }
      });

      const metric: Metric = {
        name: 'CLS',
        value: clsValue,
        rating: getRating('CLS', clsValue),
        entries: clsEntries,
      };
      reportMetric(metric);
      callback?.(metric);
    });
    
    observer.observe({ entryTypes: ['layout-shift'] });
  } catch (e) {
    console.warn('CLS measurement not supported');
  }
}

/**
 * Measure First Contentful Paint (FCP)
 */
export function measureFCP(callback?: MetricHandler): void {
  if (typeof window === 'undefined') return;

  try {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      entries.forEach((entry) => {
        const paintEntry = entry as PerformanceEntry & { name?: string };
        if (paintEntry.name === 'first-contentful-paint') {
          const metric: Metric = {
            name: 'FCP',
            value: entry.startTime,
            rating: getRating('FCP', entry.startTime),
            entries: [entry],
          };
          reportMetric(metric);
          callback?.(metric);
        }
      });
    });

    observer.observe({ entryTypes: ['paint'] });
  } catch (e) {
    console.warn('FCP measurement not supported');
  }
}

/**
 * Measure Time to First Byte (TTFB)
 */
export function measureTTFB(callback?: MetricHandler): void {
  if (typeof window === 'undefined') return;
  
  try {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    if (navigation) {
      const value = navigation.responseStart - navigation.startTime;
      const metric: Metric = {
        name: 'TTFB',
        value,
        rating: getRating('TTFB', value),
        entries: [navigation],
      };
      reportMetric(metric);
      callback?.(metric);
    }
  } catch (e) {
    console.warn('TTFB measurement not supported');
  }
}

/**
 * Custom performance marks for WebRTC operations
 */
export const marks = {
  /**
   * Start timing a WebRTC operation
   */
  start(markName: string): void {
    if (typeof performance !== 'undefined') {
      performance.mark(`${markName}-start`);
    }
  },
  
  /**
   * End timing and measure duration
   */
  end(markName: string): number | undefined {
    if (typeof performance !== 'undefined') {
      performance.mark(`${markName}-end`);
      performance.measure(markName, `${markName}-start`, `${markName}-end`);
      const measure = performance.getEntriesByName(markName)[0];
      return measure?.duration;
    }
  },
  
  /**
   * Clear marks
   */
  clear(markName?: string): void {
    if (typeof performance !== 'undefined') {
      if (markName) {
        performance.clearMarks(`${markName}-start`);
        performance.clearMarks(`${markName}-end`);
        performance.clearMeasures(markName);
      } else {
        performance.clearMarks();
        performance.clearMeasures();
      }
    }
  },
};

/**
 * Measure file transfer performance
 */
export function measureTransfer(fileId: string, bytes: number, duration: number): void {
  const speedMbps = (bytes * 8) / (duration / 1000) / 1_000_000;
  
  if (process.env.NODE_ENV === 'development') {
    console.log(`[Transfer] ${fileId}: ${(bytes / 1024 / 1024).toFixed(2)} MB in ${(duration / 1000).toFixed(2)}s (${speedMbps.toFixed(2)} Mbps)`);
  }
  
  // Report to analytics
  if (typeof window !== 'undefined' && 'gtag' in window) {
    const gtag = (window as Record<string, unknown>).gtag as ((...args: unknown[]) => void) | undefined;
    gtag?.('event', 'file_transfer', {
      event_category: 'Transfer',
      event_label: fileId,
      value: Math.round(duration),
      custom_parameter_1: speedMbps,
      custom_parameter_2: bytes,
    });
  }
}

/**
 * Initialize all Core Web Vitals monitoring
 */
export function initPerformanceMonitoring(): void {
  if (typeof window === 'undefined') return;
  
  // Wait for page to be fully loaded
  if (document.readyState === 'complete') {
    initMetrics();
  } else {
    window.addEventListener('load', initMetrics);
  }
  
  function initMetrics() {
    measureLCP();
    measureFID();
    measureCLS();
    measureFCP();
    measureTTFB();
  }
}

/**
 * Get navigation timing information
 */
export function getNavigationTiming(): Record<string, number> | null {
  if (typeof window === 'undefined') return null;
  
  try {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    if (!navigation) return null;
    
    return {
      dns: navigation.domainLookupEnd - navigation.domainLookupStart,
      tcp: navigation.connectEnd - navigation.connectStart,
      tls: navigation.secureConnectionStart > 0 
        ? navigation.connectEnd - navigation.secureConnectionStart 
        : 0,
      ttfb: navigation.responseStart - navigation.startTime,
      download: navigation.responseEnd - navigation.responseStart,
      domProcessing: navigation.domComplete - navigation.responseEnd,
      total: navigation.loadEventEnd - navigation.startTime,
    };
  } catch (e) {
    return null;
  }
}
