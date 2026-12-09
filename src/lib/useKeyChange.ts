"use client";

import { useState } from "react";

const UNSET = Symbol("unset");

function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  }
  return Object.is(a, b);
}

/**
 * True on the render where `key` differs from the previous render's key.
 *
 * React's recommended way to reset or re-sync local state when a prop changes is
 * to adjust it during render, not in an effect (an effect paints once with stale
 * values, then renders again): https://react.dev/learn/you-might-not-need-an-effect
 *
 *   const changed = useKeyChange(filters.q);
 *   if (changed) setQ(filters.q);
 *
 * Pass an array to watch several values (compared one by one with Object.is,
 * like effect dependencies). `onMount: true` also reports the first render.
 */
export function useKeyChange<T>(key: T, opts: { onMount?: boolean } = {}): boolean {
  const [prev, setPrev] = useState<T | typeof UNSET>(() => (opts.onMount ? UNSET : key));
  if (prev === UNSET || !same(prev, key)) {
    setPrev(key);
    return true;
  }
  return false;
}
