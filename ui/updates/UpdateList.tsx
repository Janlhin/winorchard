/**
 * The left pane of the Updates tab: how many updates there are, a refresh button, and one row per app.
 * Selecting a row shows it in the detail pane (`UpdateDetail.tsx`). Data comes from `useUpdates` in api/queries.ts.
 */
import type { Package } from '../api/client';
import { useUpdates } from '../api/queries';
import { AppIcon } from '../components/AppIcon';
import { Button } from '../components/Button';

const TEXT = {
  checking: 'Checking for updates…',
  count: (n: number) => (n === 1 ? '1 update' : `${n} updates`),
  refresh: 'Check again',
  failed: "Couldn't check for updates",
  none: 'Everything is up to date',
  listLabel: 'Apps with updates',
};

type Props = { selectedId: string | null; onSelect: (pkg: Package) => void };

export function UpdateList({ selectedId, onSelect }: Props) {
  const updates = useUpdates();
  const packages = updates.data ?? [];

  return (
    <section class="flex min-h-0 flex-col">
      <header class="flex items-center gap-2 px-4 py-3">
        <span class="grow text-sm text-muted">{updates.isFetching ? TEXT.checking : TEXT.count(packages.length)}</span>
        <Button square label={TEXT.refresh} disabled={updates.isFetching} onClick={() => updates.refetch()}>
          <RefreshGlyph />
        </Button>
      </header>

      {updates.isError && <p class="px-4 text-sm text-critical">{`${TEXT.failed}: ${updates.error.message}`}</p>}
      {updates.isSuccess && packages.length === 0 && <p class="px-4 text-sm text-muted">{TEXT.none}</p>}

      <ul class="min-h-0 grow overflow-y-auto px-2 pb-2" aria-label={TEXT.listLabel}>
        {packages.map((pkg) => (
          <UpdateRow key={pkg.id} pkg={pkg} selected={pkg.id === selectedId} onSelect={onSelect} />
        ))}
      </ul>
    </section>
  );
}

function UpdateRow({ pkg, selected, onSelect }: { pkg: Package; selected: boolean; onSelect: (p: Package) => void }) {
  const background = selected ? 'bg-selected' : 'hover:bg-surface';
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(pkg)}
        class={`flex w-full items-center gap-3 rounded-control px-2 py-2 text-left ${background}`}
      >
        <AppIcon name={pkg.name} id={pkg.id} />
        <span class="min-w-0">
          <span class="block truncate">{pkg.name}</span>
          <span class="block truncate text-xs text-faint">{`${pkg.version}  →  ${pkg.available ?? ''}`}</span>
        </span>
      </button>
    </li>
  );
}

/** Segoe Fluent Icons' refresh arrow, at the size Windows uses inside a 32 px button. */
function RefreshGlyph() {
  return (
    <span aria-hidden="true" class="font-['Segoe_Fluent_Icons','Segoe_MDL2_Assets'] text-[14px] leading-none">
      {'\uE72C'}
    </span>
  );
}
