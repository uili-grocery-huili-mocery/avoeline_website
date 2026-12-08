/**
 * Bounded parallelism for independent I/O (database writes, provider calls).
 *
 * `Promise.all(items.map(fn))` fires every request at once — fine for 3, harmful for 500
 * (connection-pool exhaustion, provider rate limits). This runs at most `limit` at a
 * time, keeps result order, and rejects with the first error after in-flight work
 * settles (no unhandled rejections). Use it instead of `for … await` when the
 * iterations do not depend on each other.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  const width = Math.max(1, Math.min(Math.floor(limit) || 1, items.length));
  let next = 0;
  let firstError: unknown = null;
  let failed = false;

  async function worker() {
    while (!failed) {
      const i = next++;
      if (i >= items.length) return;
      try {
        results[i] = await fn(items[i], i);
      } catch (err) {
        if (!failed) {
          failed = true;
          firstError = err;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: width }, worker));
  if (failed) throw firstError;
  return results;
}

/** Default width for database writes from one request (well under the pool size). */
export const DB_PARALLEL = 8;
