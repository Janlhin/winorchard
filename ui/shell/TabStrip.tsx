/**
 * The tabs above the list (Updates, Discover, System), drawn like WinUI's SelectorBar: plain text, with a short
 * accent bar under the selected one. Arrow keys move between tabs, as they do in WinUI.
 */
export type Tab = 'updates' | 'discover' | 'system';

const TEXT: Record<Tab, string> = {
  updates: 'Updates',
  discover: 'Discover',
  system: 'System',
};

const TABS: Tab[] = ['updates', 'discover', 'system'];

export function TabStrip({ current, onChange }: { current: Tab; onChange: (tab: Tab) => void }) {
  const moveBy = (step: number) => {
    const next = TABS[(TABS.indexOf(current) + step + TABS.length) % TABS.length];
    onChange(next);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') moveBy(1);
    if (event.key === 'ArrowLeft') moveBy(-1);
  };

  return (
    <div role="tablist" class="flex gap-1 px-2 pt-1" onKeyDown={onKeyDown}>
      {TABS.map((tab) => (
        <TabButton key={tab} tab={tab} selected={tab === current} onSelect={() => onChange(tab)} />
      ))}
    </div>
  );
}

function TabButton({ tab, selected, onSelect }: { tab: Tab; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      class={`relative rounded-control px-3 py-[6px] text-sm hover:bg-subtle-hover ${selected ? '' : 'text-muted'}`}
    >
      {TEXT[tab]}
      {selected && <span class="absolute bottom-0 left-1/2 h-[3px] w-4 -translate-x-1/2 rounded-full bg-accent" />}
    </button>
  );
}
