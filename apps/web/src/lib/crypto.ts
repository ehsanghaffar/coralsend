/**
 * Cryptographic utilities for end-to-end encryption
 * Implements AES-GCM encryption for file chunks
 */

// Constants for encryption
const ALGORITHM = 'AES-GCM';
const KEY_LENGTH = 256;
const IV_LENGTH = 12; // 96 bits for GCM
const TAG_LENGTH = 128; // Authentication tag

/**
 * Generate a random encryption key
 */
export async function generateEncryptionKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    {
      name: ALGORITHM,
      length: KEY_LENGTH,
    },
    true, // extractable
    ['encrypt', 'decrypt']
  );
}

/**
 * Export key to raw bytes
 */
export async function exportKey(key: CryptoKey): Promise<Uint8Array> {
  const raw = await crypto.subtle.exportKey('raw', key);
  return new Uint8Array(raw);
}

/**
 * Import key from raw bytes
 */
export async function importKey(rawKey: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    rawKey.buffer as ArrayBuffer,
    { name: ALGORITHM },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Generate a random IV
 */
function generateIV(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(IV_LENGTH));
}

/**
 * Encrypt data using AES-GCM
 * Returns encrypted data with IV prepended
 */
export async function encrypt(
  data: ArrayBuffer,
  key: CryptoKey
): Promise<ArrayBuffer> {
  const iv = generateIV();

  const encrypted = await crypto.subtle.encrypt(
    {
      name: ALGORITHM,
      iv: iv.buffer as ArrayBuffer,
      tagLength: TAG_LENGTH,
    },
    key,
    data
  );

  // Prepend IV to encrypted data
  const result = new Uint8Array(iv.length + encrypted.byteLength);
  result.set(iv);
  result.set(new Uint8Array(encrypted), iv.length);

  return result.buffer;
}

/**
 * Decrypt data using AES-GCM
 * Expects IV prepended to encrypted data
 */
export async function decrypt(
  encryptedData: ArrayBuffer,
  key: CryptoKey
): Promise<ArrayBuffer> {
  const data = new Uint8Array(encryptedData);

  // Extract IV and ciphertext
  const iv = data.slice(0, IV_LENGTH);
  const ciphertext = data.slice(IV_LENGTH);

  return crypto.subtle.decrypt(
    {
      name: ALGORITHM,
      iv: iv.buffer as ArrayBuffer,
      tagLength: TAG_LENGTH,
    },
    key,
    ciphertext
  );
}

/**
 * Derive encryption key from password/room code
 * Uses PBKDF2 for key derivation
 */
export async function deriveKeyFromPassword(
  password: string,
  salt: Uint8Array
): Promise<CryptoKey> {
  // Encode password
  const encoder = new TextEncoder();
  const passwordData = encoder.encode(password);
  
  // Import password as key material
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passwordData,
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey']
  );
  
  // Derive key using PBKDF2
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: ALGORITHM, length: KEY_LENGTH },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Generate a random salt
 */
export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(16));
}

/**
 * Generate room encryption key from room ID and URL fragment
 * Creates a unique key for each room
 */
export async function generateRoomKey(
  roomId: string,
  keyFragment?: string
): Promise<{ key: CryptoKey; keyString: string }> {
  // If key fragment is provided in URL, use it
  if (keyFragment) {
    const keyData = base64ToArrayBuffer(keyFragment);
    const key = await importKey(new Uint8Array(keyData));
    return { key, keyString: keyFragment };
  }
  
  // Otherwise generate new key
  const key = await generateEncryptionKey();
  const keyBytes = await exportKey(key);
  const keyString = arrayBufferToBase64(keyBytes);
  
  return { key, keyString };
}

/**
 * Encrypt a file chunk
 */
export async function encryptChunk(
  chunk: ArrayBuffer,
  key: CryptoKey
): Promise<ArrayBuffer> {
  return encrypt(chunk, key);
}

/**
 * Decrypt a file chunk
 */
export async function decryptChunk(
  encryptedChunk: ArrayBuffer,
  key: CryptoKey
): Promise<ArrayBuffer> {
  return decrypt(encryptedChunk, key);
}

/**
 * Encrypt metadata
 */
export async function encryptMetadata(
  metadata: Record<string, unknown>,
  key: CryptoKey
): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(JSON.stringify(metadata));
  const encrypted = await encrypt(data.buffer, key);
  return arrayBufferToBase64(new Uint8Array(encrypted));
}

/**
 * Decrypt metadata
 */
export async function decryptMetadata(
  encryptedMetadata: string,
  key: CryptoKey
): Promise<Record<string, unknown>> {
  const encrypted = base64ToArrayBuffer(encryptedMetadata);
  const decrypted = await decrypt(encrypted, key);
  const decoder = new TextDecoder();
  const json = decoder.decode(decrypted);
  return JSON.parse(json);
}

/**
 * Convert ArrayBuffer to base64 string
 */
export function arrayBufferToBase64(buffer: Uint8Array): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * Convert base64 string to ArrayBuffer
 */
export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  // Restore padding
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normalized = base64.replace(/-/g, '+').replace(/_/g, '/') + padding;
  
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Calculate SHA-256 hash of data
 */
export async function calculateHash(data: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Verify data integrity using hash
 */
export async function verifyIntegrity(
  data: ArrayBuffer,
  expectedHash: string
): Promise<boolean> {
  const actualHash = await calculateHash(data);
  return actualHash === expectedHash;
}

/**
 * Generate secure random string for URL fragments
 */
export function generateSecureToken(length: number = 32): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return arrayBufferToBase64(bytes);
}

// Export all functions
export default {
  generateEncryptionKey,
  exportKey,
  importKey,
  encrypt,
  decrypt,
  deriveKeyFromPassword,
  generateSalt,
  generateRoomKey,
  encryptChunk,
  decryptChunk,
  encryptMetadata,
  decryptMetadata,
  arrayBufferToBase64,
  base64ToArrayBuffer,
  calculateHash,
  verifyIntegrity,
  generateSecureToken,
};
