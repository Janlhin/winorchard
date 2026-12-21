/**
 * The window's layout: the list of apps on the left, the selected app on the right (Pearcleaner-style split).
 * Only the Updates tab exists so far; Discover, System and Settings follow (see docs/ARCHITECTURE.md).
 */
import { useState } from 'preact/hooks';
import type { Package } from './api/client';
import { UpdateDetail } from './updates/UpdateDetail';
import { UpdateList } from './updates/UpdateList';

export function App() {
  const [selected, setSelected] = useState<Package | null>(null);

  return (
    <div class="grid h-full grid-cols-[340px_1fr]">
      <aside class="flex min-h-0 flex-col border-r border-line bg-pane">
        <UpdateList selectedId={selected?.id ?? null} onSelect={setSelected} />
      </aside>
      <main class="flex min-h-0 flex-col overflow-y-auto">
        <UpdateDetail pkg={selected} />
      </main>
    </div>
  );
}
