/**
 * The Discover tab, WinUI-style: search and results on the left, the catalog entry on the right. Apps that are already
 * installed (from the list Rust keeps after each check, `useInstalledApps`) say so, and offer Update when a newer
 * version exists, instead of offering to install them again.
 */
import { diagnosticText, t } from '../i18n/language';
import { useState } from 'preact/hooks';
import type { Outcome, Package } from '../api/client';
import {
  useInstalledApps,
  useInstalledIcons,
  useInstallPackage,
  usePackageDetails,
  useSearchPackages,
  useUpdatePackage,
} from '../api/queries';
import { AppIcon } from '../components/AppIcon';
import { BusyBar, BusyRing } from '../components/Busy';
import { Button } from '../components/Button';
import { Glyph } from '../components/Glyph';
import { DetailsCard } from '../updates/UpdateDetail';
import { versionText } from '../updates/versions';

const TEXT = {
  get search() {
    return t('Search');
  },
  get query() {
    return t('Search apps to install');
  },
  get loading() {
    return t('Searching…');
  },
  get empty() {
    return t('No apps found.');
  },
  get start() {
    return t('Search the winget catalog by name, like VLC or 7-Zip, then pick an app to install it.');
  },
  get choose() {
    return t('Select an app to see its details.');
  },
  get installedLabel() {
    return t('Installed');
  },
  get available() {
    return t('Available');
  },
  get source() {
    return t('Source');
  },
  get store() {
    return t('Microsoft Store');
  },
  get details() {
    return t('Details');
  },
  get install() {
    return t('Install');
  },
  get installing() {
    return t('Installing…');
  },
  get upToDate() {
    return t('Installed and up to date');
  },
  updateTo: (version: string) => t('Update to {0}', version),
  get updating() {
    return t('Updating…');
  },
  get installed() {
    return t('Installed.');
  },
  get updated() {
    return t('Updated.');
  },
  get restart() {
    return t('Done. Restart Windows to finish.');
  },
};

export function useDiscover() {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Package | null>(null);
  const search = useSearchPackages(query);
  const install = useInstallPackage();
  const installedApps = useInstalledApps().data;
  const icons = useInstalledIcons(search.data ?? []).data;

  function submit(event?: SubmitEvent) {
    event?.preventDefault();
    const term = input.trim();
    if (!term) return;
    if (query === term) {
      void search.refetch();
    } else {
      setSelected(null);
      setQuery(term);
    }
  }

  return { icons, installedApps, input, setInput, query, selected, setSelected, search, install, submit };
}

type DiscoverState = ReturnType<typeof useDiscover>;

/** The installed copy of a catalog app, if there is one (winget ids are case-insensitive). */
function installedCopy(state: DiscoverState, pkg: Package): Package | undefined {
  return state.installedApps?.get(pkg.id.toLowerCase());
}

export function DiscoverList({ state }: { state: DiscoverState }) {
  const { input, setInput, search, submit } = state;
  return (
    <section class="flex min-h-0 grow flex-col">
      <form class="flex gap-2 px-3 py-2" onSubmit={submit}>
        <input
          type="search"
          aria-label={TEXT.query}
          placeholder={TEXT.query}
          value={input}
          onInput={(event) => setInput(event.currentTarget.value)}
          class="min-w-0 flex-1 rounded-control border border-control-line bg-control px-2 text-sm"
        />
        <Button square label={TEXT.search} onClick={() => submit()} disabled={!input.trim()}>
          <Glyph name="search" size={14} />
        </Button>
      </form>
      <SearchStatus state={state} />
      <ul class="min-h-0 grow overflow-y-auto px-1 pb-2" aria-label={TEXT.query}>
        {search.data?.map((pkg) => (
          <ResultRow key={JSON.stringify([pkg.source, pkg.id])} pkg={pkg} state={state} />
        ))}
      </ul>
    </section>
  );
}

function SearchStatus({ state }: { state: DiscoverState }) {
  const { search, query } = state;
  if (!query) return <p class="px-4 pt-2 text-sm text-muted">{TEXT.start}</p>;
  if (search.isFetching) {
    return (
      <p role="status" class="flex items-center gap-2 px-4 text-sm text-muted">
        <BusyRing />
        {TEXT.loading}
      </p>
    );
  }
  if (search.isError) {
    return (
      <p role="alert" class="px-4 text-sm text-critical">
        {diagnosticText(search.error.message)}
      </p>
    );
  }
  if (search.data?.length === 0) {
    return (
      <p role="status" class="px-4 text-sm text-muted">
        {TEXT.empty}
      </p>
    );
  }
  return null;
}

function ResultRow({ pkg, state }: { pkg: Package; state: DiscoverState }) {
  const selected = samePackage(state.selected, pkg);
  const installed = installedCopy(state, pkg);
  return (
    <li class="motion-rise py-[2px]">
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => state.setSelected(pkg)}
        class="relative flex w-full items-center gap-3 rounded-control px-3 py-[9px] text-left hover:bg-subtle-hover aria-pressed:bg-subtle-selected"
      >
        {selected && <span class="motion-grow-y absolute left-0 h-4 w-[3px] rounded-full bg-accent" />}
        <AppIcon name={pkg.name} id={pkg.id} icon={state.icons?.[pkg.id.toLowerCase()]} />
        <span class="min-w-0 grow">
          <span class="block truncate">{pkg.name}</span>
          <span class="block truncate text-xs text-muted">{rowDetail(pkg)}</span>
        </span>
        {installed && <span class="shrink-0 text-xs text-muted">{TEXT.installedLabel}</span>}
      </button>
    </li>
  );
}

/** The id, plus the store when it isn't winget's own catalog (most results are, so saying it each time is noise). */
function rowDetail(pkg: Package): string {
  return pkg.source === 'msstore' ? `${pkg.id} · ${TEXT.store}` : pkg.id;
}

function samePackage(a: Package | null | undefined, b: Package): boolean {
  return a?.id === b.id && a.source === b.source;
}

export function DiscoverDetail({ state, busy }: { state: DiscoverState; busy: boolean }) {
  if (!state.selected) {
    if (!state.search.data?.length) return null;
    return <p class="m-auto p-6 text-center text-muted">{TEXT.choose}</p>;
  }
  const pkg = state.selected;
  return (
    <CatalogEntry
      key={JSON.stringify([pkg.source, pkg.id])}
      pkg={pkg}
      installed={installedCopy(state, pkg)}
      install={state.install}
      busy={busy}
      icon={state.icons?.[pkg.id.toLowerCase()]}
    />
  );
}

type EntryProps = {
  pkg: Package;
  installed: Package | undefined;
  install: DiscoverState['install'];
  busy: boolean;
  icon?: string;
};

/** Keyed by app, so one app's update result doesn't show on the next. */
function CatalogEntry({ pkg, installed, install, busy, icon }: EntryProps) {
  const details = usePackageDetails(pkg);
  return (
    <article class="motion-rise-inside flex flex-col p-8 pt-4">
      <header class="flex items-center gap-4">
        <AppIcon name={pkg.name} id={pkg.id} size={64} icon={icon} />
        <div class="min-w-0">
          <h1 class="truncate text-[28px] leading-9 font-semibold">{pkg.name}</h1>
          {details.data?.publisher && <p class="truncate text-muted">{details.data.publisher}</p>}
        </div>
      </header>
      <dl class="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {installed && (
          <>
            <dt class="text-muted">{TEXT.installedLabel}</dt>
            <dd>{versionText(installed.version, true)}</dd>
          </>
        )}
        <dt class="text-muted">{TEXT.available}</dt>
        <dd class="font-semibold">{installed?.available ?? pkg.version}</dd>
        <dt class="text-muted">{TEXT.source}</dt>
        <dd>{pkg.source === 'msstore' ? TEXT.store : pkg.source}</dd>
      </dl>
      {installed ? (
        <InstalledAction installed={installed} busy={busy} />
      ) : (
        <InstallAction pkg={pkg} install={install} busy={busy} />
      )}
      <h2 class="mt-8 mb-2 font-semibold">{TEXT.details}</h2>
      <DetailsCard pkg={pkg} details={details.data} loading={details.isPending} />
    </article>
  );
}

function InstallAction({ pkg, install, busy }: { pkg: Package; install: DiscoverState['install']; busy: boolean }) {
  const same = samePackage(install.variables, pkg);
  const outcome = same ? install.data : undefined;
  const message = same ? (install.error?.message ?? resultMessage(outcome, TEXT.installed)) : null;
  return (
    <>
      <div class="mt-6">
        <Button
          variant="accent"
          minWidth={120}
          label={t('Install {0}', pkg.name)}
          disabled={busy || install.isPending || outcome?.success}
          onClick={() => install.mutate(pkg)}
        >
          {same && install.isPending ? TEXT.installing : TEXT.install}
        </Button>
      </div>
      {same && install.isPending && <BusyBar />}
      {message && <ResultNote message={message} />}
    </>
  );
}

/** Up to date: a plain note. A newer version: Update, as on the Updates tab. */
function InstalledAction({ installed, busy }: { installed: Package; busy: boolean }) {
  const update = useUpdatePackage();
  const updated = update.data?.success === true;
  const message = update.error?.message ?? resultMessage(update.data, TEXT.updated);
  if (!installed.available || updated) {
    return (
      <>
        <p class="mt-6 flex items-center gap-2 text-success">
          <Glyph name="check" size={14} />
          {TEXT.upToDate}
        </p>
        {message && <ResultNote message={message} />}
      </>
    );
  }
  return (
    <>
      <div class="mt-6">
        <Button
          variant="accent"
          minWidth={120}
          disabled={busy || update.isPending}
          onClick={() => update.mutate(installed)}
        >
          {update.isPending ? TEXT.updating : TEXT.updateTo(installed.available)}
        </Button>
      </div>
      {update.isPending && <BusyBar />}
      {message && <ResultNote message={message} />}
    </>
  );
}

function ResultNote({ message }: { message: string }) {
  return (
    <p role="status" class="motion-rise mt-4 rounded-card border border-line bg-card p-3 select-text">
      {diagnosticText(message)}
    </p>
  );
}

function resultMessage(outcome: Outcome | undefined, success: string): string | null {
  if (!outcome) return null;
  if (!outcome.success) return outcome.message;
  return outcome.restartNeeded ? TEXT.restart : success;
}
