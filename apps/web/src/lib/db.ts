/**
 * IndexedDB wrapper for CoralSend
 * Handles caching of room history, transfers, and user preferences
 */

const DB_NAME = 'CoralSendDB';
const DB_VERSION = 1;

// Store names
export const STORES = {
  ROOMS: 'rooms',
  TRANSFERS: 'transfers',
  PREFERENCES: 'preferences',
  FILES: 'files',
} as const;

interface DBSchema {
  [STORES.ROOMS]: {
    key: string;
    value: {
      id: string;
      name?: string;
      joinedAt: number;
      lastAccessed: number;
    };
  };
  [STORES.TRANSFERS]: {
    key: string;
    value: {
      id: string;
      fileId: string;
      fileName: string;
      fileSize: number;
      status: 'pending' | 'in-progress' | 'completed' | 'failed';
      progress: number;
      roomId: string;
      timestamp: Date;
      chunksReceived?: number;
      totalChunks?: number;
    };
  };
  [STORES.PREFERENCES]: {
    key: string;
    value: unknown;
  };
  [STORES.FILES]: {
    key: string;
    value: {
      id: string;
      blob: Blob;
      metadata: {
        name: string;
        type: string;
        size: number;
      };
      timestamp: number;
    };
  };
}

class IndexedDBManager {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<void> | null = null;

  /**
   * Initialize the database
   */
  async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    
    this.initPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined') {
        reject(new Error('IndexedDB not available in server environment'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Rooms store
        if (!db.objectStoreNames.contains(STORES.ROOMS)) {
          const roomStore = db.createObjectStore(STORES.ROOMS, { keyPath: 'id' });
          roomStore.createIndex('lastAccessed', 'lastAccessed', { unique: false });
        }

        // Transfers store
        if (!db.objectStoreNames.contains(STORES.TRANSFERS)) {
          const transferStore = db.createObjectStore(STORES.TRANSFERS, { keyPath: 'id' });
          transferStore.createIndex('roomId', 'roomId', { unique: false });
          transferStore.createIndex('timestamp', 'timestamp', { unique: false });
        }

        // Preferences store
        if (!db.objectStoreNames.contains(STORES.PREFERENCES)) {
          db.createObjectStore(STORES.PREFERENCES, { keyPath: 'id' });
        }

        // Files store (for caching small files)
        if (!db.objectStoreNames.contains(STORES.FILES)) {
          const fileStore = db.createObjectStore(STORES.FILES, { keyPath: 'id' });
          fileStore.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };
    });

    return this.initPromise;
  }

  /**
   * Get a store transaction
   */
  private getStore<T extends keyof DBSchema>(
    storeName: T,
    mode: IDBTransactionMode = 'readonly'
  ): IDBObjectStore {
    if (!this.db) {
      throw new Error('Database not initialized. Call init() first.');
    }
    const transaction = this.db.transaction(storeName, mode);
    return transaction.objectStore(storeName);
  }

  /**
   * Add or update an item
   */
  async put<T extends keyof DBSchema>(
    storeName: T,
    value: DBSchema[T]['value']
  ): Promise<void> {
    await this.init();
    
    return new Promise((resolve, reject) => {
      const store = this.getStore(storeName, 'readwrite');
      const request = store.put(value);
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get an item by key
   */
  async get<T extends keyof DBSchema>(
    storeName: T,
    key: DBSchema[T]['key']
  ): Promise<DBSchema[T]['value'] | undefined> {
    await this.init();
    
    return new Promise((resolve, reject) => {
      const store = this.getStore(storeName);
      const request = store.get(key);
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete an item
   */
  async delete<T extends keyof DBSchema>(
    storeName: T,
    key: DBSchema[T]['key']
  ): Promise<void> {
    await this.init();
    
    return new Promise((resolve, reject) => {
      const store = this.getStore(storeName, 'readwrite');
      const request = store.delete(key);
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all items from a store
   */
  async getAll<T extends keyof DBSchema>(
    storeName: T
  ): Promise<DBSchema[T]['value'][]> {
    await this.init();
    
    return new Promise((resolve, reject) => {
      const store = this.getStore(storeName);
      const request = store.getAll();
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Query by index
   */
  async queryByIndex<T extends keyof DBSchema>(
    storeName: T,
    indexName: string,
    value: IDBValidKey
  ): Promise<DBSchema[T]['value'][]> {
    await this.init();
    
    return new Promise((resolve, reject) => {
      const store = this.getStore(storeName);
      const index = store.index(indexName);
      const request = index.getAll(value);
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear old items based on timestamp
   */
  async clearOldItems(
    storeName: keyof DBSchema,
    maxAge: number
  ): Promise<number> {
    await this.init();
    
    const cutoff = Date.now() - maxAge;
    const items = await this.getAll(storeName);
    let deletedCount = 0;

    for (const item of items) {
      const typedItem = item as Record<string, unknown> & { timestamp?: number; id?: string };
      if (typedItem.timestamp && typedItem.timestamp < cutoff) {
        await this.delete(storeName, typedItem.id as string);
        deletedCount++;
      }
    }

    return deletedCount;
  }

  /**
   * Close the database connection
   */
  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.initPromise = null;
    }
  }
}

// Export singleton instance
export const db = new IndexedDBManager();

/**
 * Room history operations
 */
export const roomHistory = {
  async add(room: { id: string; name?: string }): Promise<void> {
    await db.put(STORES.ROOMS, {
      ...room,
      joinedAt: Date.now(),
      lastAccessed: Date.now(),
    });
  },

  async updateAccessed(roomId: string): Promise<void> {
    const room = await db.get(STORES.ROOMS, roomId);
    if (room) {
      await db.put(STORES.ROOMS, {
        ...room,
        lastAccessed: Date.now(),
      });
    }
  },

  async getRecent(limit: number = 10): Promise<DBSchema[typeof STORES.ROOMS]['value'][]> {
    const rooms = await db.getAll(STORES.ROOMS);
    return rooms
      .sort((a, b) => b.lastAccessed - a.lastAccessed)
      .slice(0, limit);
  },

  async delete(roomId: string): Promise<void> {
    await db.delete(STORES.ROOMS, roomId);
  },

  async clearOld(maxAge: number = 30 * 24 * 60 * 60 * 1000): Promise<number> {
    return db.clearOldItems(STORES.ROOMS, maxAge);
  },
};

/**
 * Transfer tracking operations
 */
export const transferHistory = {
  async add(transfer: Omit<DBSchema[typeof STORES.TRANSFERS]['value'], 'timestamp'>): Promise<void> {
    await db.put(STORES.TRANSFERS, {
      ...transfer,
      timestamp: new Date(),
    });
  },

  async updateProgress(
    transferId: string,
    progress: number,
    status?: DBSchema[typeof STORES.TRANSFERS]['value']['status']
  ): Promise<void> {
    const transfer = await db.get(STORES.TRANSFERS, transferId);
    if (transfer) {
      await db.put(STORES.TRANSFERS, {
        ...transfer,
        progress,
        ...(status && { status }),
      });
    }
  },

  async getByRoom(roomId: string): Promise<DBSchema[typeof STORES.TRANSFERS]['value'][]> {
    return db.queryByIndex(STORES.TRANSFERS, 'roomId', roomId);
  },

  async clearOld(maxAge: number = 7 * 24 * 60 * 60 * 1000): Promise<number> {
    return db.clearOldItems(STORES.TRANSFERS, maxAge);
  },
};

/**
 * Preferences operations
 */
export const preferences = {
  async set<T>(key: string, value: T): Promise<void> {
    await db.put(STORES.PREFERENCES, { id: key, value });
  },

  async get<T>(key: string, defaultValue?: T): Promise<T | undefined> {
    const result = await db.get(STORES.PREFERENCES, key);
    return result as T ?? defaultValue;
  },

  async delete(key: string): Promise<void> {
    await db.delete(STORES.PREFERENCES, key);
  },
};

/**
 * File cache operations (for small files)
 */
export const fileCache = {
  async cacheFile(
    fileId: string,
    blob: Blob,
    metadata: { name: string; type: string; size: number }
  ): Promise<void> {
    // Only cache files smaller than 50MB
    if (blob.size > 50 * 1024 * 1024) {
      console.warn('[FileCache] File too large to cache:', metadata.name);
      return;
    }

    await db.put(STORES.FILES, {
      id: fileId,
      blob,
      metadata,
      timestamp: Date.now(),
    });
  },

  async getFile(fileId: string): Promise<{ blob: Blob; metadata: { name: string; type: string; size: number } } | undefined> {
    const result = await db.get(STORES.FILES, fileId);
    if (result) {
      return {
        blob: result.blob,
        metadata: result.metadata,
      };
    }
  },

  async deleteFile(fileId: string): Promise<void> {
    await db.delete(STORES.FILES, fileId);
  },

  async clearOld(maxAge: number = 24 * 60 * 60 * 1000): Promise<number> {
    return db.clearOldItems(STORES.FILES, maxAge);
  },

  async clear(): Promise<void> {
    const files = await db.getAll(STORES.FILES);
    for (const file of files) {
      await db.delete(STORES.FILES, file.id);
    }
  },
};

export default db;
