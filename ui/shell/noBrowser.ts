/**
 * Makes the window behave like an app, not a web page: no browser right-click menu (Back, Reload, Inspect…), and the
 * browser's own keys (reload, print, find, view source, zoom) do nothing. Pinch-zoom and swipe-back are switched
 * off in tauri.conf.json (`additionalBrowserArgs`). Text boxes keep their right-click menu for cut, copy and paste.
 * Development builds keep F12 / Ctrl+Shift+I for the developer tools.
 */
const BROWSER_KEYS = new Set(['f3', 'f5', 'f7', 'f12']);
/** Ctrl + these: reload, print, find, find next, view source, save, open, new window, zoom. */
const BROWSER_CTRL_KEYS = new Set(['r', 'p', 'f', 'g', 'u', 's', 'o', 'n', 'j', 'h', '+', '-', '=', '0']);
const DEVELOPER_KEYS = new Set(['f12', 'ctrl+shift+i']);

export function disableBrowserFeatures(): void {
  document.addEventListener('contextmenu', (event) => {
    if (!isTextBox(event.target)) event.preventDefault();
  });
  document.addEventListener('keydown', (event) => {
    if (isBrowserShortcut(event)) event.preventDefault();
  });
  // Ctrl + mouse wheel zooms the page in a browser.
  document.addEventListener('wheel', (event) => event.ctrlKey && event.preventDefault(), { passive: false });
}

function isBrowserShortcut(event: KeyboardEvent): boolean {
  const key = event.key.toLowerCase();
  const combo = `${event.ctrlKey ? 'ctrl+' : ''}${event.shiftKey ? 'shift+' : ''}${key}`;
  if (import.meta.env.DEV && DEVELOPER_KEYS.has(combo)) return false;
  if (BROWSER_KEYS.has(key)) return true;
  if (event.altKey && (key === 'arrowleft' || key === 'arrowright')) return true; // back / forward
  return event.ctrlKey && (BROWSER_CTRL_KEYS.has(key) || combo === 'ctrl+shift+i');
}

function isTextBox(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}
