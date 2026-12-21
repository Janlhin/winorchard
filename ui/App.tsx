/**
 * The window's layout, matching the WinUI version: the title bar across the top; the tabs and the list of apps on
 * the left, straight on the Mica backdrop; the right pane on a slightly lighter layer with a rounded top-left corner
 * (WinUI's content layer). The right pane shows the batch while one runs or after it ends, several selected apps as
 * a batch to start, or one app's details.
 */
import { useEffect, useState } from 'preact/hooks';
import type { Package } from './api/client';
import { useUpdates } from './api/queries';
import { BatchView } from './batch/BatchView';
import { isBusy, useBatch } from './batch/useBatch';
import { commands } from './bindings';
import { TabStrip, type Tab } from './shell/TabStrip';
import { TitleBar } from './shell/TitleBar';
import { clickSelection, EMPTY_SELECTION, keepListed, type Modifiers, type Selection } from './updates/selection';
import { UpdateDetail } from './updates/UpdateDetail';
import { UpdateList } from './updates/UpdateList';

const TEXT = {
  notYet: 'This part of WinOrchard is still being moved to the new version.',
};

/** The left pane's width, as in the WinUI version. */
const LIST_WIDTH = 360;

export function App() {
  const [tab, setTab] = useState<Tab>('updates');
  const updates = useUpdates();
  const packages = updates.data ?? [];
  const { batch, start, reset } = useBatch();
  const [selection, setSelection] = useState<Selection>(EMPTY_SELECTION);
  const interrupted = useInterruptedBatch(packages, setSelection);

  // After a refresh, apps that were updated leave the list, and the selection.
  useEffect(
    () =>
      setSelection((current) =>
        keepListed(
          current,
          packages.map((p) => p.id),
        ),
      ),
    [packages],
  );

  const select = (pkg: Package, keys: Modifiers) => {
    if (isBusy(batch)) return; // the batch stays on screen until it ends
    if (batch.phase === 'finished') reset();
    setSelection((current) =>
      clickSelection(
        current,
        pkg.id,
        packages.map((p) => p.id),
        keys,
      ),
    );
  };
  const updateAll = (all: Package[]) => {
    setSelection({ ids: all.map((p) => p.id), anchor: null });
    start(all);
  };

  const selected = packages.filter((p) => selection.ids.includes(p.id));
  const showBatch = batch.phase !== 'idle' || selected.length > 1;

  return (
    <div class="flex h-full flex-col">
      <TitleBar onSettings={() => undefined} />
      <div class="grid min-h-0 grow" style={{ gridTemplateColumns: `${LIST_WIDTH}px 1fr` }}>
        <aside class="flex min-h-0 flex-col">
          <TabStrip current={tab} onChange={setTab} />
          {tab === 'updates' ? (
            <UpdateList selectedIds={selection.ids} onClick={select} onUpdateAll={updateAll} busy={isBusy(batch)} />
          ) : (
            <p class="p-4 text-muted">{TEXT.notYet}</p>
          )}
        </aside>
        <main class="flex min-h-0 flex-col overflow-y-auto rounded-tl-card border-t border-l border-line bg-layer">
          {tab === 'updates' &&
            (showBatch ? (
              <BatchView selected={selected} interrupted={interrupted} />
            ) : (
              <UpdateDetail pkg={selected[0] ?? null} />
            ))}
        </main>
      </div>
    </div>
  );
}

/**
 * Once the first list of updates arrives, selects the apps a cut-off batch didn't get to (if they still need
 * updating) and returns true, so the batch view can say what happened.
 */
function useInterruptedBatch(packages: Package[], setSelection: (s: Selection) => void): boolean {
  const [checked, setChecked] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  useEffect(() => {
    if (checked || packages.length === 0) return;
    setChecked(true);
    commands.interruptedBatch().then((left) => {
      const ids = left.map((app) => app.id).filter((id) => packages.some((p) => p.id === id));
      if (ids.length < 2) return;
      setSelection({ ids, anchor: null });
      setInterrupted(true);
    });
  }, [packages, checked]);
  return interrupted;
}
