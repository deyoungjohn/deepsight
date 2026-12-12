interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

/**
 * In-memory TTL cache with bounded LRU eviction and in-flight promise deduplication.
 * Prevents concurrent API requests for the same mint/key from double-hitting
 * upstream endpoints, matches CoinGecko's 60s cache cadence, and bounds heap growth.
 */
export class TtlCache<T = unknown> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly defaultTtlMs: number;
  private readonly maxEntries: number;

  constructor(defaultTtlMs = 60_000, maxEntries = 500) {
    this.defaultTtlMs = defaultTtlMs;
    this.maxEntries = Math.max(1, maxEntries);
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAtMs) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh recency for LRU ordering
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      // First sweep expired entries; if still at cap, evict least-recently-used
      const now = Date.now();
      for (const [k, entry] of this.store) {
        if (now > entry.expiresAtMs) {
          this.store.delete(k);
        }
        if (this.store.size < this.maxEntries) break;
      }
      if (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey !== undefined) this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAtMs: Date.now() + ttlMs,
    });
  }

  async getOrSet(key: string, loader: () => Promise<T>, ttlMs = this.defaultTtlMs): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) return cached;

    const existing = this.inFlight.get(key);
    if (existing) return existing;

    const promise = loader()
      .then((val) => {
        this.set(key, val, ttlMs);
        return val;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  /**
   * Re-fetches and atomically replaces a cache entry while keeping any existing
   * warm value readable during the background refresh.
   */
  async refresh(key: string, loader: () => Promise<T>, ttlMs = this.defaultTtlMs): Promise<T> {
    const existing = this.inFlight.get(key);
    if (existing) return existing;

    const promise = loader()
      .then((val) => {
        this.set(key, val, ttlMs);
        return val;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  clear(): void {
    this.store.clear();
    this.inFlight.clear();
  }

  size(): number {
    return this.store.size;
  }
}
