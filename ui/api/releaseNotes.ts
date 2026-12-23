/** Fetches a version's release notes from its GitHub release. Nothing about this PC is sent. */
import { REPOSITORY } from '../project';
import { readSavedNotes, saveNotes } from '../releaseNotes/seen';

const TIMEOUT_MS = 10_000;
const NOT_FOUND = 404;

/** The notes as GitHub has them (Markdown), or null when this version has no release, such as a development build. */
export async function fetchReleaseNotes(version: string): Promise<string | null> {
  const saved = readSavedNotes(version);
  if (saved !== null) return saved;
  const response = await fetch(`https://api.github.com/repos/${REPOSITORY}/releases/tags/v${version}`, {
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === NOT_FOUND) return null;
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  const release: { body?: string | null } = await response.json();
  const body = release.body?.trim();
  if (!body) return null;
  saveNotes(version, body);
  return body;
}
