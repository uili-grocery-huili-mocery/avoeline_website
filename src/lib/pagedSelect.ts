/**
 * PostgREST returns at most 1,000 rows per request (Supabase `max_rows`). A plain
 * `.select()` silently drops everything after that — the dashboard showed "999
 * registrations" for an event with 1,003. Use this for any read that must see every row.
 */
export const PAGE_ROWS = 1000;

/**
 * Reads every page of a query. `page(from, to)` must apply a stable order (usually
 * `.order("id")`) and `.range(from, to)`; the loop stops at the first short page.
 *
 *   const rows = await selectAllPages((from, to) =>
 *     supabaseAdmin.from(T).select("id").eq("event_id", id).order("id").range(from, to));
 */
export async function selectAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize: number = PAGE_ROWS,
): Promise<T[]> {
  const size = Math.max(1, Math.floor(pageSize));
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < size) return rows;
  }
}
