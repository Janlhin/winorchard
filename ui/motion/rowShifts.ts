/** Which list rows moved, and how far: the arithmetic behind useListMotion.ts. */

/** Each row's distance from the top of its list, by row id. */
export type RowTops = Map<string, number>;

/** For every row in both lists that moved: how many pixels below its new place it was (negative: above). */
export function rowShifts(before: RowTops, after: RowTops): Map<string, number> {
  const shifts = new Map<string, number>();
  for (const [id, top] of after) {
    const previous = before.get(id);
    if (previous !== undefined && previous !== top) shifts.set(id, previous - top);
  }
  return shifts;
}
