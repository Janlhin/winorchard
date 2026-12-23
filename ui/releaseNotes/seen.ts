/**
 * Which version ran last, so the release notes open by themselves once after an update, and the notes themselves, so
 * they can be read again without a connection. Both live in the web view's storage, next to the preferences.
 */
const VERSION_KEY = 'winorchard.lastVersion.v1';
const NOTES_KEY = 'winorchard.releaseNotes.v1';

/** `usedBefore` covers versions from before this was stored: they left preferences behind but no version. */
export function wasUpdated(lastVersion: string | null, version: string, usedBefore: boolean): boolean {
  if (lastVersion === null) return usedBefore;
  return lastVersion !== version;
}

export function readLastVersion(): string | null {
  return localStorage.getItem(VERSION_KEY);
}

export function saveLastVersion(version: string): void {
  localStorage.setItem(VERSION_KEY, version);
}

export function readSavedNotes(version: string): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(NOTES_KEY) ?? '{}');
    return saved.version === version && typeof saved.body === 'string' ? saved.body : null;
  } catch {
    return null;
  }
}

/** Keeps one version's notes: the running one. */
export function saveNotes(version: string, body: string): void {
  localStorage.setItem(NOTES_KEY, JSON.stringify({ version, body }));
}
