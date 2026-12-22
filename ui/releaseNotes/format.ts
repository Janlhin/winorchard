/**
 * The release notes format (docs/RELEASING.md, "Release notes"), read here for the window and checked here for the
 * release: tools/release-notes.mjs refuses an entry of docs/CHANGELOG.md that breaks it. Pure logic.
 */

export type SectionKind = 'new' | 'improved' | 'fixed' | 'performance' | 'hood';

/** Every section a release may have, in the order they must appear. A new one also needs a color in ReleaseNotes.tsx. */
export const NOTE_SECTIONS: { kind: SectionKind; icon: string; name: string }[] = [
  { kind: 'new', icon: '✨', name: 'New' },
  { kind: 'improved', icon: '🛠', name: 'Improved' },
  { kind: 'fixed', icon: '🐛', name: 'Fixed' },
  { kind: 'performance', icon: '⚡', name: 'Performance' },
  { kind: 'hood', icon: '🧰', name: 'Under the hood' },
];

/** What follows this line on GitHub (which file to download) is of no use to someone who already has the app. */
export const END_OF_NOTES = '---';

export type NoteSection = { kind: SectionKind; icon: string; name: string; note: string; items: string[] };
export type Notes = { title: string; intro: string[]; sections: NoteSection[] };

/** A piece of a line: plain, bold, code, or a link. */
export type Piece = { text: string; style?: 'bold' | 'code'; url?: string };

const HEADING = /^#{1,6}\s+(.*)$/;
const TITLE = /^\*\*([^*]+)\*\*$/;
const ITEM = /^[-*]\s+(.*)$/;
/** Emoji may carry an invisible "show in color" mark (U+FE0F) or not; both mean the same icon. */
const COLOR_MARK = /\uFE0F/g;

/** "⚡ Performance — v1.1.0 vs v1.0.0" is Performance: what follows " — " is a free note. */
function sectionOf(heading: string) {
  const [name, note = ''] = heading.replace(COLOR_MARK, '').split(' — ');
  const section = NOTE_SECTIONS.find(({ icon, name: known }) => `${icon} ${known}` === name.trim());
  return section && { ...section, note: note.trim() };
}

function linesOf(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim());
}

/** Reads a release's text from GitHub. Sections it doesn't know are left out. */
export function parseNotes(body: string): Notes {
  const notes: Notes = { title: '', intro: [], sections: [] };
  let section: NoteSection | null = null;
  let known = true;
  for (const line of linesOf(body)) {
    if (line === END_OF_NOTES) break;
    if (!line) continue;
    const heading = HEADING.exec(line)?.[1];
    if (heading) {
      const found = sectionOf(heading);
      known = found !== undefined;
      section = found ? { ...found, items: [] } : null;
      if (section) notes.sections.push(section);
      continue;
    }
    const item = ITEM.exec(line)?.[1];
    const title = TITLE.exec(line)?.[1];
    if (section && item) section.items.push(item);
    else if (!section && known && title && !notes.title) notes.title = title;
    else if (!section && known) notes.intro.push(item ?? line);
  }
  return notes;
}

/** What is wrong with one changelog entry (empty: nothing). */
export function noteProblems(entry: string): string[] {
  const problems: string[] = [];
  let last = -1;
  for (const line of linesOf(entry)) {
    const heading = HEADING.exec(line)?.[1];
    if (!heading) continue;
    const section = sectionOf(heading);
    if (!section) {
      problems.push(`unknown section "${heading}"`);
      continue;
    }
    if (!/^###\s/.test(line)) problems.push(`write "${heading}" as ### ${heading}`);
    const index = NOTE_SECTIONS.findIndex(({ kind }) => kind === section.kind);
    if (index === last) problems.push(`"${section.name}" appears twice`);
    if (index < last) problems.push(`"${section.name}" must come before "${NOTE_SECTIONS[last].name}"`);
    last = Math.max(last, index);
  }
  if (last === -1) problems.push('it has no sections');
  return problems;
}

/** Splits a line at its **bold**, `code` and [links](https://…). Anything else stays as written. */
export function pieces(line: string): Piece[] {
  const marked = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g;
  const found: Piece[] = [];
  let end = 0;
  for (const match of line.matchAll(marked)) {
    if (match.index > end) found.push({ text: line.slice(end, match.index) });
    if (match[1]) found.push({ text: match[1], style: 'bold' });
    else if (match[2]) found.push({ text: match[2], style: 'code' });
    else found.push({ text: match[3], url: match[4] });
    end = match.index + match[0].length;
  }
  if (end < line.length) found.push({ text: line.slice(end) });
  return found;
}
