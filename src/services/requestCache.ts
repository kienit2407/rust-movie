// Tab-memory only. Coalesce concurrent reads; rejected requests and expired entries are never reused.
export function createRequestCache<T>(max: number, ttlMs: number, canCache: (value: T) => boolean = () => true) {
  const entries = new Map<string, { promise: Promise<T>; expires: number }>();

  const request = (key: string, load: () => Promise<T>, fresh = false): Promise<T> => {
    const hit = entries.get(key);
    if (!fresh && hit && Date.now() < hit.expires) return hit.promise;
    entries.delete(key);
    if (entries.size >= max) {
      const oldest = entries.keys().next().value;
      if (oldest !== undefined) entries.delete(oldest);
    }

    const promise = load();
    const entry = { promise, expires: Infinity };
    entries.set(key, entry);
    void promise.then(value => {
      if (entries.get(key) !== entry) return;
      if (canCache(value)) entry.expires = Date.now() + ttlMs;
      else entries.delete(key);
    }, () => {
      if (entries.get(key) === entry) entries.delete(key);
    });
    return promise;
  };

  return Object.assign(request, {
    clear: () => entries.clear(),
    size: () => {
      const now = Date.now();
      let count = 0;
      for (const [key, entry] of entries) {
        if (entry.expires <= now) entries.delete(key);
        else if (entry.expires !== Infinity) count++;
      }
      return count;
    },
  });
}
