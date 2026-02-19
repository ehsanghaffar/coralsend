import { describe, it, expect } from 'vitest';
import {
  generateRoomCode,
  isValidRoomId,
  generateRoomEncryptionKey,
  buildRoomUrl,
  extractEncryptionKey,
  extractRoomIdFromUrl,
  generateSecureRoom,
} from '../roomCode';

describe('roomCode utilities', () => {
  describe('generateRoomCode', () => {
    it('should generate a 6-character code', () => {
      const code = generateRoomCode();
      expect(code).toHaveLength(6);
    });

    it('should only contain valid characters', () => {
      const code = generateRoomCode();
      expect(code).toMatch(/^[A-Z0-9]{6}$/);
    });

    it('should not contain ambiguous characters', () => {
      const code = generateRoomCode();
      expect(code).not.toMatch(/[0O1IL]/);
    });

    it('should generate unique codes', () => {
      const codes = new Set();
      for (let i = 0; i < 100; i++) {
        codes.add(generateRoomCode());
      }
      expect(codes.size).toBe(100);
    });
  });

  describe('isValidRoomId', () => {
    it('should validate 6-character codes', () => {
      expect(isValidRoomId('ABC123')).toBe(true);
      expect(isValidRoomId('XYZ789')).toBe(true);
    });

    it('should validate UUIDs', () => {
      expect(isValidRoomId('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    });

    it('should reject invalid codes', () => {
      expect(isValidRoomId('ABC12')).toBe(false);
      expect(isValidRoomId('ABC1234')).toBe(false);
      expect(isValidRoomId('ABC!23')).toBe(false);
    });
  });

  describe('generateRoomEncryptionKey', () => {
    it('should generate a key string', () => {
      const key = generateRoomEncryptionKey();
      expect(typeof key).toBe('string');
      expect(key.length).toBeGreaterThan(0);
    });

    it('should generate different keys', () => {
      const key1 = generateRoomEncryptionKey();
      const key2 = generateRoomEncryptionKey();
      expect(key1).not.toBe(key2);
    });
  });

  describe('buildRoomUrl', () => {
    it('should build URL without key', () => {
      const url = buildRoomUrl('ABC123', 'https://example.com');
      expect(url).toBe('https://example.com/room/ABC123');
    });

    it('should build URL with key', () => {
      const url = buildRoomUrl('ABC123', 'https://example.com', 'mykey123');
      expect(url).toBe('https://example.com/room/ABC123#key=mykey123');
    });
  });

  describe('extractEncryptionKey', () => {
    it('should extract key from URL', () => {
      const url = 'https://example.com/room/ABC123#key=mysecretkey';
      expect(extractEncryptionKey(url)).toBe('mysecretkey');
    });

    it('should return null for URL without key', () => {
      const url = 'https://example.com/room/ABC123';
      expect(extractEncryptionKey(url)).toBeNull();
    });
  });

  describe('extractRoomIdFromUrl', () => {
    it('should extract room ID from URL', () => {
      const url = 'https://example.com/room/ABC123';
      expect(extractRoomIdFromUrl(url)).toBe('ABC123');
    });

    it('should extract UUID from URL', () => {
      const url = 'https://example.com/room/550e8400-e29b-41d4-a716-446655440000';
      expect(extractRoomIdFromUrl(url)).toBe('550e8400-e29b-41d4-a716-446655440000');
    });
  });

  describe('generateSecureRoom', () => {
    it('should generate room data with all fields', () => {
      const room = generateSecureRoom('https://example.com');
      expect(room).toHaveProperty('roomId');
      expect(room).toHaveProperty('encryptionKey');
      expect(room).toHaveProperty('shareUrl');
      expect(room.roomId).toHaveLength(6);
      expect(typeof room.encryptionKey).toBe('string');
      expect(room.shareUrl).toContain(room.roomId);
    });
  });
});
