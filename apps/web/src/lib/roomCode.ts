/**
 * Generate a random room code (6 alphanumeric characters).
 * Excludes ambiguous chars (0, O, 1, I, L) for readability.
 * Single source of truth for room ID generation across app and future library.
 */
import { generateSecureToken } from './crypto';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

/** Check if a string is a valid room code (6 alphanumeric) or UUID */
export function isValidRoomId(value: string): boolean {
  const trimmed = value.trim().toUpperCase();
  return /^[A-Z0-9]{6}$/.test(trimmed) || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

/**
 * Generate an encryption key for the room
 * Returns a base64url-encoded key for URL fragment
 */
export function generateRoomEncryptionKey(): string {
  return generateSecureToken(32);
}

/**
 * Build room URL with optional encryption key in fragment
 */
export function buildRoomUrl(
  roomId: string,
  baseUrl: string,
  encryptionKey?: string
): string {
  const url = new URL(`/room/${roomId}`, baseUrl);
  
  if (encryptionKey) {
    // Add encryption key to URL fragment (not sent to server)
    url.hash = `key=${encryptionKey}`;
  }
  
  return url.toString();
}

/**
 * Extract encryption key from URL fragment
 */
export function extractEncryptionKey(url: string): string | null {
  try {
    const urlObj = new URL(url);
    const params = new URLSearchParams(urlObj.hash.slice(1));
    return params.get('key');
  } catch {
    return null;
  }
}

/**
 * Extract room ID from URL
 */
export function extractRoomIdFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url);
    const match = urlObj.pathname.match(/\/room\/([A-Z0-9]{6}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

/**
 * Generate complete room data with E2EE
 */
export function generateSecureRoom(baseUrl: string): {
  roomId: string;
  encryptionKey: string;
  shareUrl: string;
} {
  const roomId = generateRoomCode();
  const encryptionKey = generateRoomEncryptionKey();
  const shareUrl = buildRoomUrl(roomId, baseUrl, encryptionKey);
  
  return {
    roomId,
    encryptionKey,
    shareUrl,
  };
}
