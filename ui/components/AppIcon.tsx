/** Installed application icon, with an initial tile when Windows has none. */
const TILE_COLORS = ['#4f8fd6', '#8a6fd1', '#3fa37a', '#d1803f', '#c2577a', '#4aa3a3'];

function colorFor(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TILE_COLORS[hash % TILE_COLORS.length];
}

export function AppIcon({ name, id, icon, size = 32 }: { name: string; id: string; icon?: string; size?: number }) {
  if (icon) {
    return (
      <img
        aria-hidden="true"
        alt=""
        class="shrink-0 object-contain"
        width={size}
        height={size}
        src={'data:image/png;base64,' + icon}
      />
    );
  }
  const letter = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <div
      aria-hidden="true"
      class="flex shrink-0 items-center justify-center rounded-control font-semibold text-white"
      style={{ width: `${size}px`, height: `${size}px`, background: colorFor(id), fontSize: `${size * 0.45}px` }}
    >
      {letter}
    </div>
  );
}
