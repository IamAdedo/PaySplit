import type { Ref } from 'react';

/** Writes an element to a callback or object ref (for forwarding one element to several refs). */
export function assignRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (typeof ref === 'function') ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}
