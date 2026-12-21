/**
 * The window's layout, matching the WinUI version: the title bar across the top; the tabs and the list of apps on
 * the left, straight on the Mica backdrop; the selected app on the right, on a slightly lighter layer with a rounded
 * top-left corner (WinUI's content layer). Discover, System and Settings are still to be built.
 */
import { useState } from 'preact/hooks';
import type { Package } from './api/client';
import { TabStrip, type Tab } from './shell/TabStrip';
import { TitleBar } from './shell/TitleBar';
import { UpdateDetail } from './updates/UpdateDetail';
import { UpdateList } from './updates/UpdateList';

const TEXT = {
  notYet: 'This part of WinOrchard is still being moved to the new version.',
};

/** The left pane's width, as in the WinUI version. */
const LIST_WIDTH = 360;

export function App() {
  const [tab, setTab] = useState<Tab>('updates');
  const [selected, setSelected] = useState<Package | null>(null);

  return (
    <div class="flex h-full flex-col">
      <TitleBar onSettings={() => undefined} />
      <div class="grid min-h-0 grow" style={{ gridTemplateColumns: `${LIST_WIDTH}px 1fr` }}>
        <aside class="flex min-h-0 flex-col">
          <TabStrip current={tab} onChange={setTab} />
          {tab === 'updates' ? (
            <UpdateList selectedId={selected?.id ?? null} onSelect={setSelected} />
          ) : (
            <p class="p-4 text-muted">{TEXT.notYet}</p>
          )}
        </aside>
        <main class="flex min-h-0 flex-col overflow-y-auto rounded-tl-card border-t border-l border-line bg-layer">
          {tab === 'updates' && <UpdateDetail pkg={selected} />}
        </main>
      </div>
    </div>
  );
}
