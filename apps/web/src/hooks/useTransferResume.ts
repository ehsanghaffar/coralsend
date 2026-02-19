import { useCallback, useRef } from 'react';
import { transferHistory, fileCache } from '@/lib/db';
import { marks } from '@/lib/performance';

interface TransferState {
  fileId: string;
  fileName: string;
  fileSize: number;
  chunksReceived: number;
  totalChunks: number;
  chunks: ArrayBuffer[];
  timestamp: Date;
}

/**
 * Hook for managing transfer state with resume capability
 */
export function useTransferResume() {
  const activeTransfers = useRef<Map<string, TransferState>>(new Map());

  /**
   * Initialize a new transfer
   */
  const initTransfer = useCallback(async (
    fileId: string,
    fileName: string,
    fileSize: number,
    totalChunks: number
  ): Promise<void> => {
    const state: TransferState = {
      fileId,
      fileName,
      fileSize,
      chunksReceived: 0,
      totalChunks,
      chunks: new Array(totalChunks),
      timestamp: new Date(),
    };

    activeTransfers.current.set(fileId, state);

    // Persist to IndexedDB
    await transferHistory.add({
      id: fileId,
      fileId,
      fileName,
      fileSize,
      status: 'in-progress',
      progress: 0,
      roomId: '', // Will be set by caller
      chunksReceived: 0,
      totalChunks,
    });

    // Start performance measurement
    marks.start(`transfer-${fileId}`);
  }, []);

  /**
   * Store a received chunk
   */
  const storeChunk = useCallback(async (
    fileId: string,
    chunkIndex: number,
    chunk: ArrayBuffer
  ): Promise<void> => {
    const state = activeTransfers.current.get(fileId);
    if (!state) return;

    state.chunks[chunkIndex] = chunk;
    state.chunksReceived++;

    // Update progress in IndexedDB every 10 chunks
    if (state.chunksReceived % 10 === 0) {
      const progress = (state.chunksReceived / state.totalChunks) * 100;
      await transferHistory.updateProgress(fileId, progress, 'in-progress');
    }
  }, []);

  /**
   * Check if transfer is complete
   */
  const isComplete = useCallback((fileId: string): boolean => {
    const state = activeTransfers.current.get(fileId);
    if (!state) return false;
    return state.chunksReceived === state.totalChunks;
  }, []);

  /**
   * Get missing chunk indices for resume
   */
  const getMissingChunks = useCallback((fileId: string): number[] => {
    const state = activeTransfers.current.get(fileId);
    if (!state) return [];

    const missing: number[] = [];
    for (let i = 0; i < state.totalChunks; i++) {
      if (!state.chunks[i]) {
        missing.push(i);
      }
    }
    return missing;
  }, []);

  /**
   * Assemble complete file from chunks
   */
  const assembleFile = useCallback(async (fileId: string): Promise<Blob | null> => {
    const state = activeTransfers.current.get(fileId);
    if (!state || !isComplete(fileId)) return null;

    // End performance measurement
    const duration = marks.end(`transfer-${fileId}`);
    if (duration) {
      const { measureTransfer } = await import('@/lib/performance');
      measureTransfer(fileId, state.fileSize, duration);
    }

    // Create blob from chunks
    const blob = new Blob(state.chunks, { type: 'application/octet-stream' });

    // Cache in IndexedDB for quick access
    await fileCache.cacheFile(fileId, blob, {
      name: state.fileName,
      type: blob.type,
      size: state.fileSize,
    });

    // Update transfer status
    await transferHistory.updateProgress(fileId, 100, 'completed');

    // Clean up memory
    activeTransfers.current.delete(fileId);

    return blob;
  }, [isComplete]);

  /**
   * Cancel and cleanup a transfer
   */
  const cancelTransfer = useCallback(async (fileId: string): Promise<void> => {
    activeTransfers.current.delete(fileId);
    marks.clear(`transfer-${fileId}`);
    await transferHistory.updateProgress(fileId, 0, 'failed');
  }, []);

  /**
   * Resume a transfer from stored state
   */
  const resumeTransfer = useCallback(async (fileId: string): Promise<TransferState | null> => {
    const transfer = await transferHistory.getByRoom(fileId);
    if (!transfer || transfer.length === 0) return null;

    const lastTransfer = transfer[transfer.length - 1];
    if (lastTransfer.status === 'completed') return null;

    // Check if transfer is not too old (max 24 hours)
    const maxAge = 24 * 60 * 60 * 1000;
    if (Date.now() - lastTransfer.timestamp.getTime() > maxAge) return null;

    // Restore state
    const state: TransferState = {
      fileId: lastTransfer.fileId,
      fileName: lastTransfer.fileName,
      fileSize: lastTransfer.fileSize,
      chunksReceived: lastTransfer.chunksReceived || 0,
      totalChunks: lastTransfer.totalChunks || 0,
      chunks: new Array(lastTransfer.totalChunks || 0),
      timestamp: lastTransfer.timestamp,
    };

    activeTransfers.current.set(fileId, state);

    // Restart performance measurement
    marks.start(`transfer-${fileId}`);

    return state;
  }, []);

  /**
   * Clear old transfers
   */
  const clearOldTransfers = useCallback(async (maxAge: number = 7 * 24 * 60 * 60 * 1000): Promise<number> => {
    return transferHistory.clearOld(maxAge);
  }, []);

  return {
    initTransfer,
    storeChunk,
    isComplete,
    getMissingChunks,
    assembleFile,
    cancelTransfer,
    resumeTransfer,
    clearOldTransfers,
  };
}

export default useTransferResume;
