/**
 * A raw row (or nested JSON) read through `supabaseAdmin`, which is created without
 * the generated Database types. Mappers in the services and models turn these into
 * typed domain objects (`EventModel`, `BookingData`, …), reading fields loosely and
 * coercing them (`String(...)`, `Number(...)`).
 *
 * This is the one sanctioned loose type in the app: use it only at that DB/JSON
 * boundary, never for component props or function results. New code should type
 * the select instead.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the DB/JSON boundary (see above)
export type DbRow = Record<string, any>;

/** A value inside such a row (nested object, array element, unknown JSON). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the DB/JSON boundary (see above)
export type DbValue = any;
