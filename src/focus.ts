import type { RefObject } from 'react';
import { useEffect, useRef } from 'react';

/**
 * Moves focus after an item of a list is removed: to the item that took its place, or
 * to the one before it, or to the field for a new item. Call the returned function with
 * the item's index just before removing it.
 */
export function useFocusAfterRemoval(
  root: RefObject<HTMLElement | null>,
  count: number,
  itemSelector: string,
  newItemSelector: string,
): (index: number) => void {
  const pending = useRef<number | undefined>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the list changes
  useEffect(() => {
    const index = pending.current;
    pending.current = undefined;
    const element = root.current;
    if (index === undefined || !element) {
      return;
    }
    const items = element.querySelectorAll<HTMLElement>(itemSelector);
    const target =
      items[Math.min(index, items.length - 1)] ??
      element.querySelector<HTMLElement>(newItemSelector);
    target?.focus();
  }, [count]);
  return (index) => {
    pending.current = index;
  };
}
