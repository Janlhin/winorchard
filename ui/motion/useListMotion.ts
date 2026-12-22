/**
 * Lets the rows of a list glide to their new places when one leaves or arrives, as WinUI's ListView does, so an app
 * that was updated doesn't make the list jump. Give the returned ref to the <ul>; its rows must be in `ids` order.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { rowShifts, type RowTops } from './rowShifts';

/** The same length and curve as --motion-slow and --motion-ease in styles/motion.css. */
const GLIDE_MS = 250;
const GLIDE_EASING = 'cubic-bezier(0, 0, 0, 1)';

export function useListMotion(ids: string[]) {
  const list = useRef<HTMLUListElement>(null);
  const tops = useRef<RowTops>(new Map());

  useLayoutEffect(() => {
    if (!list.current) return;
    const rows = [...list.current.children] as HTMLElement[];
    const before = tops.current;
    tops.current = isHidden(list.current) ? new Map() : new Map(rows.map((row, i) => [ids[i], row.offsetTop]));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const [id, shift] of rowShifts(before, tops.current)) {
      const from = { transform: `translateY(${shift}px)` };
      rows[ids.indexOf(id)].animate([from, { transform: 'none' }], { duration: GLIDE_MS, easing: GLIDE_EASING });
    }
  }, [ids.join('\n')]);

  return list;
}

/** Behind the Settings page the list has no layout, so its rows have no real positions to remember. */
function isHidden(element: HTMLElement): boolean {
  return element.offsetParent === null;
}
