'use client';

import { Suspense, lazy } from 'react';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

// Dynamically import the heavy QR scanner component
const QRScannerComponent = lazy(() => import('./QRScannerImpl'));

interface QRScannerProps {
  onScan: (data: string) => void;
  onError?: (error: string) => void;
  className?: string;
}

// Loading fallback component
function ScannerLoading() {
  return (
    <div className="relative bg-slate-900 rounded-xl overflow-hidden aspect-square flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="w-8 h-8 text-teal-400 animate-spin" />
        <span className="text-slate-400 text-sm">Initializing camera...</span>
      </div>
    </div>
  );
}

/**
 * Lazy-loaded QR Scanner component
 * Only loads the heavy html5-qrcode library when needed
 */
export function QRScanner({ onScan, onError, className }: QRScannerProps) {
  return (
    <div className={cn('relative', className)}>
      <Suspense fallback={<ScannerLoading />}>
        <QRScannerComponent onScan={onScan} onError={onError} />
      </Suspense>
      
      {/* Instructions */}
      <p className="text-center text-slate-400 text-sm mt-3">
        Point your camera at the QR code
      </p>
    </div>
  );
}

export default QRScanner;
