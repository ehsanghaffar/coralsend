import { useCallback, useRef, useState, useEffect } from 'react';
import {
  generateRoomKey,
  encryptChunk,
  decryptChunk,
  encryptMetadata,
  decryptMetadata,
  calculateHash,
  arrayBufferToBase64,
  type generateEncryptionKey,
} from '@/lib/crypto';

interface EncryptionState {
  isEnabled: boolean;
  key: CryptoKey | null;
  keyString: string | null;
}

interface UseEncryptionOptions {
  autoGenerate?: boolean;
}

/**
 * Hook for managing end-to-end encryption
 */
export function useEncryption(options: UseEncryptionOptions = {}) {
  const { autoGenerate = true } = options;
  const [state, setState] = useState<EncryptionState>({
    isEnabled: false,
    key: null,
    keyString: null,
  });
  
  const keyRef = useRef<CryptoKey | null>(null);

  // Keep ref in sync with state
  useEffect(() => {
    keyRef.current = state.key;
  }, [state.key]);

  /**
   * Initialize encryption for a room
   */
  const initializeEncryption = useCallback(async (
    roomId: string,
    keyFragment?: string
  ): Promise<string> => {
    try {
      const { key, keyString } = await generateRoomKey(roomId, keyFragment);
      
      setState({
        isEnabled: true,
        key,
        keyString,
      });
      
      return keyString;
    } catch (error) {
      console.error('[useEncryption] Failed to initialize:', error);
      throw error;
    }
  }, []);

  /**
   * Disable encryption
   */
  const disableEncryption = useCallback(() => {
    setState({
      isEnabled: false,
      key: null,
      keyString: null,
    });
    keyRef.current = null;
  }, []);

  /**
   * Encrypt a chunk
   */
  const encrypt = useCallback(async (chunk: ArrayBuffer): Promise<ArrayBuffer> => {
    if (!keyRef.current) {
      throw new Error('Encryption not initialized');
    }
    return encryptChunk(chunk, keyRef.current);
  }, []);

  /**
   * Decrypt a chunk
   */
  const decrypt = useCallback(async (encryptedChunk: ArrayBuffer): Promise<ArrayBuffer> => {
    if (!keyRef.current) {
      throw new Error('Encryption not initialized');
    }
    return decryptChunk(encryptedChunk, keyRef.current);
  }, []);

  /**
   * Encrypt file metadata
   */
  const encryptMeta = useCallback(async (
    metadata: Record<string, unknown>
  ): Promise<string> => {
    if (!keyRef.current) {
      throw new Error('Encryption not initialized');
    }
    return encryptMetadata(metadata, keyRef.current);
  }, []);

  /**
   * Decrypt file metadata
   */
  const decryptMeta = useCallback(async (
    encryptedMetadata: string
  ): Promise<Record<string, unknown>> => {
    if (!keyRef.current) {
      throw new Error('Encryption not initialized');
    }
    return decryptMetadata(encryptedMetadata, keyRef.current);
  }, []);

  /**
   * Calculate hash for integrity check
   */
  const hash = useCallback(async (data: ArrayBuffer): Promise<string> => {
    return calculateHash(data);
  }, []);

  /**
   * Get shareable key string
   */
  const getShareableKey = useCallback((): string | null => {
    return state.keyString;
  }, [state.keyString]);

  /**
   * Check if encryption is ready
   */
  const isReady = useCallback((): boolean => {
    return state.isEnabled && keyRef.current !== null;
  }, [state.isEnabled]);

  return {
    isEnabled: state.isEnabled,
    keyString: state.keyString,
    initializeEncryption,
    disableEncryption,
    encrypt,
    decrypt,
    encryptMeta,
    decryptMeta,
    hash,
    getShareableKey,
    isReady,
  };
}

export default useEncryption;
