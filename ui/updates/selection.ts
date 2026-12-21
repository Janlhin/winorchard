/**
 * Selecting apps in the list the way Windows lists work: a click selects one app, Ctrl+click adds or removes one,
 * Shift+click selects the range from the last clicked app. Pure functions, so they're tested on their own
 * (tests/ui/selection.test.ts).
 */
export type Selection = { ids: string[]; anchor: string | null };

export type Modifiers = { ctrl: boolean; shift: boolean };

export const EMPTY_SELECTION: Selection = { ids: [], anchor: null };

/** The selection after clicking `clicked`, with `order` the ids as the list shows them. */
export function clickSelection(current: Selection, clicked: string, order: string[], keys: Modifiers): Selection {
  if (keys.shift && current.anchor !== null && order.includes(current.anchor)) {
    return { ids: range(order, current.anchor, clicked), anchor: current.anchor };
  }
  if (keys.ctrl) {
    const ids = current.ids.includes(clicked) ? current.ids.filter((id) => id !== clicked) : [...current.ids, clicked];
    return { ids, anchor: clicked };
  }
  return { ids: [clicked], anchor: clicked };
}

/** Keeps only ids still in the list (after a refresh, updated apps drop off). */
export function keepListed(current: Selection, order: string[]): Selection {
  const ids = current.ids.filter((id) => order.includes(id));
  const anchor = current.anchor !== null && order.includes(current.anchor) ? current.anchor : null;
  return { ids, anchor };
}

function range(order: string[], from: string, to: string): string[] {
  const start = order.indexOf(from);
  const end = order.indexOf(to);
  const [low, high] = start <= end ? [start, end] : [end, start];
  return order.slice(low, high + 1);
}
