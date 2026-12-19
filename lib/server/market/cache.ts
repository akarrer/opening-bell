/** A time-limited cache where many callers asking for the same key share one load. */
export class SharedCache<V> {
  private readonly values = new Map<string, { value: V; at: number }>();
  private readonly loading = new Map<string, Promise<V>>();
  private readonly now: () => number;
  private readonly maxEntries: number;

  constructor(now: () => number, maxEntries = 2000) {
    this.now = now;
    this.maxEntries = maxEntries;
  }

  /** The stored value, however old. */
  peek(key: string): V | undefined { return this.values.get(key)?.value; }

  set(key: string, value: V) {
    this.values.delete(key);
    this.values.set(key, { value, at: this.now() });
    if (this.values.size > this.maxEntries) this.values.delete(this.values.keys().next().value as string);
  }

  delete(key: string) { this.values.delete(key); }

  async get(key: string, ttlMs: number, load: () => Promise<V>): Promise<V> {
    const hit = this.values.get(key);
    if (hit && this.now() - hit.at < ttlMs) return hit.value;
    let pending = this.loading.get(key);
    if (!pending) {
      pending = load()
        .then((value) => { this.set(key, value); return value; })
        .finally(() => this.loading.delete(key));
      this.loading.set(key, pending);
    }
    return pending;
  }
}

/** Runs `work` over the items, a few at a time. */
export async function pooled<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await work(items[next++]);
  }));
}
