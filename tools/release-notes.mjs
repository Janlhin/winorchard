// Prints one version's entry from docs/CHANGELOG.md as GitHub release notes; the release workflow publishes them, and
// the app shows them after the update.
//   node tools/release-notes.mjs 1.0.0
// Fails when the version has no entry or the entry breaks the format (ui/releaseNotes/format.ts, docs/RELEASING.md).
import { readFileSync } from 'node:fs';
import { END_OF_NOTES, noteProblems } from '../ui/releaseNotes/format.ts';

const KEPT = 'Your settings and saved lists are kept.';
const download = (version) =>
  `**Download:** \`WinOrchard_${version}_x64-setup.exe\` below, for Windows 10 and 11 (64-bit). You don't need the ` +
  `other files: they are for the app's own updates and for developers.`;

/** Every entry of the changelog: "## v1.0.0 — title" and what follows it. */
export function entries(changelog) {
  const parts = changelog.replace(/\r/g, '').split(/^## /m).slice(1);
  return parts.map((part) => {
    const [title, ...body] = part.split('\n');
    return { version: /^v(\S+)/.exec(title)?.[1], title: title.trim(), body: body.join('\n').trim() };
  });
}

export function releaseNotes(changelog, version) {
  const entry = entries(changelog).find((candidate) => candidate.version === version);
  if (!entry) throw new Error(`docs/CHANGELOG.md has no entry for v${version}. Add one first.`);
  const problems = noteProblems(entry.body);
  if (problems.length > 0) throw new Error(`docs/CHANGELOG.md, v${version}: ${problems.join('; ')}`);
  return [`**${entry.title}**`, entry.body, KEPT, END_OF_NOTES, download(version)].join('\n\n') + '\n';
}

if (import.meta.main) {
  const changelog = readFileSync(new URL('../docs/CHANGELOG.md', import.meta.url), 'utf8');
  try {
    process.stdout.write(releaseNotes(changelog, process.argv[2]));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
