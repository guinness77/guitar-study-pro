/**
 * Guitar Study Pro - Persistence Module
 * IndexedDB-based session and audio caching
 */

const DB_NAME = 'GuitarStudyDB';
const DB_VERSION = 1;
const SESSION_KEY = 'current_session';
const MAX_CACHE_SIZE = 500 * 1024 * 1024; // 500MB

class PersistenceManager {
  constructor() {
    this.db = null;
    this.isReady = false;
  }

  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      
      request.onerror = () => {
        console.error('[Persistence] IndexedDB error:', request.error);
        reject(request.error);
      };
      
      request.onsuccess = () => {
        this.db = request.result;
        this.isReady = true;
        console.log('[Persistence] Database ready');
        resolve();
      };
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        
        // Sessions store
        if (!db.objectStoreNames.contains('sessions')) {
          const sessionStore = db.createObjectStore('sessions', { keyPath: 'id' });
          sessionStore.createIndex('lastUpdated', 'lastUpdated');
        }
        
        // Audio cache store
        if (!db.objectStoreNames.contains('audioCache')) {
          const cacheStore = db.createObjectStore('audioCache', { keyPath: 'id' });
          cacheStore.createIndex('createdAt', 'createdAt');
          cacheStore.createIndex('songId', 'songId');
        }
        
        // Songs metadata store
        if (!db.objectStoreNames.contains('songs')) {
          const songsStore = db.createObjectStore('songs', { keyPath: 'id' });
          songsStore.createIndex('uploadDate', 'uploadDate');
        }
        
        console.log('[Persistence] Database schema created');
      };
    });
  }

  // === SESSION MANAGEMENT ===
  
  async saveSession(session) {
    if (!this.isReady) await this.init();
    
    const sessionData = {
      id: SESSION_KEY,
      lastUpdated: Date.now(),
      ...session
    };
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['sessions'], 'readwrite');
      const store = tx.objectStore('sessions');
      const request = store.put(sessionData);
      
      request.onsuccess = () => {
        console.log('[Persistence] Session saved');
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async loadSession() {
    if (!this.isReady) await this.init();
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['sessions'], 'readonly');
      const store = tx.objectStore('sessions');
      const request = store.get(SESSION_KEY);
      
      request.onsuccess = () => {
        const session = request.result;
        console.log('[Persistence] Session loaded:', session ? 'found' : 'none');
        resolve(session || null);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async clearSession() {
    if (!this.isReady) await this.init();
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['sessions'], 'readwrite');
      const store = tx.objectStore('sessions');
      const request = store.delete(SESSION_KEY);
      
      request.onsuccess = () => {
        console.log('[Persistence] Session cleared');
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async hasSession() {
    const session = await this.loadSession();
    return session && session.currentSong;
  }

  // === AUDIO CACHE MANAGEMENT ===

  async cacheAudio(songId, type, data) {
    if (!this.isReady) await this.init();
    
    // Check cache size before adding
    await this.manageCacheSize(data.byteLength || 0);
    
    const cacheEntry = {
      id: `${songId}_${type}`,
      songId,
      type, // 'original', 'guitar', 'bass', 'drums', 'other'
      data,
      size: data.byteLength,
      createdAt: Date.now()
    };
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['audioCache'], 'readwrite');
      const store = tx.objectStore('audioCache');
      const request = store.put(cacheEntry);
      
      request.onsuccess = () => {
        console.log(`[Persistence] Audio cached: ${type} (${(data.byteLength / 1024 / 1024).toFixed(2)}MB)`);
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getCachedAudio(songId, type) {
    if (!this.isReady) await this.init();
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['audioCache'], 'readonly');
      const store = tx.objectStore('audioCache');
      const request = store.get(`${songId}_${type}`);
      
      request.onsuccess = () => {
        resolve(request.result || null);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async manageCacheSize(newDataSize) {
    const totalSize = await this.getCacheSize();
    const targetSize = MAX_CACHE_SIZE * 0.8; // Clean when at 80%
    
    if (totalSize + newDataSize > MAX_CACHE_SIZE) {
      console.log('[Persistence] Cache limit reached, cleaning old entries...');
      
      const entries = await this.getAllCacheEntries();
      entries.sort((a, b) => a.createdAt - b.createdAt);
      
      let freedSpace = 0;
      const toDelete = [];
      
      for (const entry of entries) {
        if (totalSize - freedSpace + newDataSize <= targetSize) break;
        toDelete.push(entry.id);
        freedSpace += entry.size;
      }
      
      // Delete old entries
      for (const id of toDelete) {
        await this.deleteCacheEntry(id);
      }
      
      console.log(`[Persistence] Freed ${(freedSpace / 1024 / 1024).toFixed(2)}MB`);
    }
  }

  async getCacheSize() {
    if (!this.isReady) await this.init();
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['audioCache'], 'readonly');
      const store = tx.objectStore('audioCache');
      const request = store.getAll();
      
      request.onsuccess = () => {
        const total = request.result.reduce((sum, entry) => sum + (entry.size || 0), 0);
        resolve(total);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getAllCacheEntries() {
    if (!this.isReady) await this.init();
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['audioCache'], 'readonly');
      const store = tx.objectStore('audioCache');
      const request = store.getAll();
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async deleteCacheEntry(id) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['audioCache'], 'readwrite');
      const store = tx.objectStore('audioCache');
      const request = store.delete(id);
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async clearAudioCache() {
    if (!this.isReady) await this.init();
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['audioCache'], 'readwrite');
      const store = tx.objectStore('audioCache');
      const request = store.clear();
      
      request.onsuccess = () => {
        console.log('[Persistence] Audio cache cleared');
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  // === SONGS METADATA ===

  async saveSongMetadata(song) {
    if (!this.isReady) await this.init();
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['songs'], 'readwrite');
      const store = tx.objectStore('songs');
      const request = store.put(song);
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getSongMetadata(id) {
    if (!this.isReady) await this.init();
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['songs'], 'readonly');
      const store = tx.objectStore('songs');
      const request = store.get(id);
      
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  async getAllSongs() {
    if (!this.isReady) await this.init();
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['songs'], 'readonly');
      const store = tx.objectStore('songs');
      const request = store.getAll();
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
}

// Singleton instance
const persistence = new PersistenceManager();

// Auto-save manager with debounce
class AutoSaveManager {
  constructor(persistence) {
    this.persistence = persistence;
    this.saveTimeout = null;
    this.debounceMs = 1000;
    this.pendingState = null;
  }

  update(state) {
    this.pendingState = state;
    
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }
    
    this.saveTimeout = setTimeout(() => {
      this.save();
    }, this.debounceMs);
  }

  async save() {
    if (!this.pendingState) return;
    
    try {
      await this.persistence.saveSession(this.pendingState);
      console.log('[AutoSave] State saved');
    } catch (error) {
      console.error('[AutoSave] Error:', error);
    }
  }

  async forceSave() {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }
    await this.save();
  }
}

const autoSave = new AutoSaveManager(persistence);

// Export for use in other modules
window.PersistenceManager = PersistenceManager;
window.persistence = persistence;
window.autoSave = autoSave;
