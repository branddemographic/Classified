interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  tenantId: string;
}

export interface CacheStats {
  hits: number;
  misses: number;
  entries: number;
  hitRatePct: number;
  avgReadLatencyMs: number;
}

export class TenantCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private maxEntries: number;
  private defaultTtlMs: number;
  private hits = 0;
  private misses = 0;
  private totalReadMs = 0;
  private totalReads = 0;

  constructor(maxEntries = 500, defaultTtlMs = 30_000) {
    this.maxEntries = maxEntries;
    this.defaultTtlMs = defaultTtlMs;
  }

  private buildKey(tenantId: string, key: string): string {
    return `tenant:${tenantId}:${key}`;
  }

  get<T>(tenantId: string, key: string): T | null {
    const fullKey = this.buildKey(tenantId, key);
    const entry = this.store.get(fullKey);
    if (!entry) {
      this.misses += 1;
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(fullKey);
      this.misses += 1;
      return null;
    }
    // Refresh LRU order
    this.store.delete(fullKey);
    this.store.set(fullKey, entry);
    this.hits += 1;
    return entry.value as T;
  }

  set<T>(tenantId: string, key: string, value: T, ttlMs = this.defaultTtlMs): void {
    const fullKey = this.buildKey(tenantId, key);
    if (this.store.size >= this.maxEntries && !this.store.has(fullKey)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(fullKey, {
      value,
      expiresAt: Date.now() + ttlMs,
      tenantId,
    });
  }

  invalidateTenant(tenantId: string): number {
    let removed = 0;
    const prefix = `tenant:${tenantId}:`;
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) {
        this.store.delete(k);
        removed += 1;
      }
    }
    return removed;
  }

  invalidatePrefix(tenantId: string, keyPrefix: string): number {
    let removed = 0;
    const prefix = `tenant:${tenantId}:${keyPrefix}`;
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) {
        this.store.delete(k);
        removed += 1;
      }
    }
    return removed;
  }

  async getOrLoad<T>(
    tenantId: string,
    key: string,
    loader: () => T | Promise<T>,
    ttlMs = this.defaultTtlMs
  ): Promise<{ data: T; cacheStatus: 'HIT' | 'MISS'; latencyMs: number }> {
    const start = performance.now();
    const cached = this.get<T>(tenantId, key);
    if (cached !== null) {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      this.totalReads += 1;
      this.totalReadMs += latencyMs;
      return { data: cached, cacheStatus: 'HIT', latencyMs };
    }

    const data = await loader();
    this.set(tenantId, key, data, ttlMs);
    const latencyMs = Number((performance.now() - start).toFixed(2));
    this.totalReads += 1;
    this.totalReadMs += latencyMs;
    return { data, cacheStatus: 'MISS', latencyMs };
  }

  getStats(): CacheStats {
    const total = this.hits + this.misses;
    return {
      hits: this.hits,
      misses: this.misses,
      entries: this.store.size,
      hitRatePct: total === 0 ? 0 : Number(((this.hits / total) * 100).toFixed(1)),
      avgReadLatencyMs:
        this.totalReads === 0 ? 0 : Number((this.totalReadMs / this.totalReads).toFixed(2)),
    };
  }

  clear(): void {
    this.store.clear();
    this.hits = 0;
    this.misses = 0;
    this.totalReadMs = 0;
    this.totalReads = 0;
  }
}
