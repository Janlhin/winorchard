/**
 * The left pane of the Updates tab, laid out like the WinUI version: the count, a refresh button and "Update all"
 * on one line, then one row per app with WinUI's list look (a pill marks the selected row).
 * Selecting a row shows it in the detail pane (`UpdateDetail.tsx`). Data comes from `useUpdates` in api/queries.ts.
 */
import type { Package } from '../api/client';
import { useUpdates } from '../api/queries';
import { AppIcon } from '../components/AppIcon';
import { Button } from '../components/Button';
import { Glyph } from '../components/Glyph';
import { versionText } from './versions';

const TEXT = {
  checking: 'Checking…',
  count: (n: number) => (n === 1 ? '1 update' : `${n} updates`),
  refresh: 'Check again',
  updateAll: 'Update all',
  updateAllSoon: 'Updating several apps with one Windows prompt is the next step of the Tauri version.',
  failed: "Couldn't check for updates",
  none: 'Everything is up to date',
  listLabel: 'Apps with updates',
};

type Props = { selectedId: string | null; onSelect: (pkg: Package) => void };

export function UpdateList({ selectedId, onSelect }: Props) {
  const updates = useUpdates();
  const packages = updates.data ?? [];

  return (
    <section class="flex min-h-0 grow flex-col">
      <div class="flex items-center gap-2 py-3 pr-3 pl-4">
        <span class="grow">{updates.isFetching ? TEXT.checking : TEXT.count(packages.length)}</span>
        <Button square label={TEXT.refresh} disabled={updates.isFetching} onClick={() => updates.refetch()}>
          <Glyph name="refresh" size={14} />
        </Button>
        <Button variant="accent" disabled tooltip={TEXT.updateAllSoon}>
          {TEXT.updateAll}
        </Button>
      </div>

      {updates.isError && <p class="px-4 text-sm text-critical">{`${TEXT.failed}: ${updates.error.message}`}</p>}
      {updates.isSuccess && packages.length === 0 && <p class="px-4 text-muted">{TEXT.none}</p>}

      <ul class="min-h-0 grow overflow-y-auto px-1 pb-2" aria-label={TEXT.listLabel}>
        {packages.map((pkg) => (
          <UpdateRow key={pkg.id} pkg={pkg} selected={pkg.id === selectedId} onSelect={onSelect} />
        ))}
      </ul>
    </section>
  );
}

type RowProps = { pkg: Package; selected: boolean; onSelect: (p: Package) => void };

function UpdateRow({ pkg, selected, onSelect }: RowProps) {
  const background = selected ? 'bg-subtle-selected hover:bg-subtle-hover' : 'hover:bg-subtle-hover';
  return (
    <li class="py-[2px]">
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(pkg)}
        class={`relative flex w-full items-center gap-3 rounded-control px-3 py-[9px] text-left ${background}`}
      >
        {selected && <span class="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent" />}
        <AppIcon name={pkg.name} id={pkg.id} />
        <span class="min-w-0">
          <span class="block truncate">{pkg.name}</span>
          <span class="block truncate text-xs text-muted">
            {`${versionText(pkg.version)}  →  ${pkg.available ?? ''}`}
          </span>
        </span>
      </button>
    </li>
  );
}
