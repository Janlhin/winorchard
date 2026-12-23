/**
 * Which way a key scrolls the release notes. The browser only scrolls what has the focus, and here that is the whole
 * dialog or one of its buttons, so `ReleaseNotes.tsx` does it for them.
 */
const LINE = 40;
/** A page keeps a little of the previous one in view, to read on from. */
const PAGE = 0.85;

/** How far to scroll, in pixels, in an area `height` tall; undefined for any other key. */
export function scrollDistance(key: string, shift: boolean, height: number): number | undefined {
  switch (key) {
    case 'ArrowDown':
      return LINE;
    case 'ArrowUp':
      return -LINE;
    case 'PageDown':
      return height * PAGE;
    case 'PageUp':
      return -height * PAGE;
    case ' ':
      return height * (shift ? -PAGE : PAGE);
    case 'End':
      return Number.MAX_SAFE_INTEGER;
    case 'Home':
      return -Number.MAX_SAFE_INTEGER;
  }
}
