/**
 * An app's icon. For now a tile with the app's first letter in a color picked from its id, so the same app always
 * gets the same color; real icons (from the installed app or the winget catalog) come later.
 */
const TILE_COLORS = ['#4f8fd6', '#8a6fd1', '#3fa37a', '#d1803f', '#c2577a', '#4aa3a3'];

function colorFor(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TILE_COLORS[hash % TILE_COLORS.length];
}

export function AppIcon({ name, id, size = 32 }: { name: string; id: string; size?: number }) {
  const letter = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <div
      aria-hidden="true"
      class="flex shrink-0 items-center justify-center rounded-control font-semibold text-white"
      style={{ width: size, height: size, background: colorFor(id), fontSize: size * 0.45 }}
    >
      {letter}
    </div>
  );
}
