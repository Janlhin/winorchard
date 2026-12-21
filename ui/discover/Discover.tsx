/** WinUI-style Discover search and results on the left, catalog details and Install on the right. */
import { diagnosticText, t } from '../i18n/language';
import { useState } from 'preact/hooks';
import type { Package } from '../api/client';
import { useInstalledIcons, useInstallPackage, usePackageDetails, useSearchPackages } from '../api/queries';
import { AppIcon } from '../components/AppIcon';
import { Button } from '../components/Button';
import { Glyph } from '../components/Glyph';
import { DetailsCard } from '../updates/UpdateDetail';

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
  get choose() {
    return t('Select an app to see its details.');
  },
  get available() {
    return t('Available');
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
  get installed() {
    return t('Installed.');
  },
  get restart() {
    return t('Installed. Restart Windows to finish.');
  },
};

export function useDiscover() {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Package | null>(null);
  const search = useSearchPackages(query);
  const install = useInstallPackage();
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

  return { icons, input, setInput, selected, setSelected, search, install, submit };
}

type DiscoverState = ReturnType<typeof useDiscover>;

export function DiscoverList({ state }: { state: DiscoverState }) {
  const { input, setInput, search, selected, setSelected, submit } = state;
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
      {search.isFetching && (
        <p role="status" class="px-3 text-sm text-muted">
          {TEXT.loading}
        </p>
      )}
      {search.isError && (
        <p role="alert" class="px-3 text-sm text-critical">
          {diagnosticText(search.error.message)}
        </p>
      )}
      {!search.isFetching && search.data?.length === 0 && (
        <p role="status" class="px-3 text-sm text-muted">
          {TEXT.empty}
        </p>
      )}
      <ul class="min-h-0 grow overflow-y-auto px-1 pb-2" aria-label={TEXT.query}>
        {search.data?.map((pkg) => (
          <li key={JSON.stringify([pkg.source, pkg.id])} class="py-[2px]">
            <button
              type="button"
              aria-pressed={samePackage(selected, pkg)}
              onClick={() => setSelected(pkg)}
              class="relative flex w-full items-center gap-3 rounded-control px-3 py-[9px] text-left hover:bg-subtle-hover aria-pressed:bg-subtle-selected"
            >
              {samePackage(selected, pkg) && <span class="absolute left-0 h-4 w-[3px] rounded-full bg-accent" />}
              <AppIcon name={pkg.name} id={pkg.id} icon={state.icons?.[pkg.id.toLowerCase()]} />
              <span class="min-w-0">
                <span class="block truncate">{pkg.name}</span>
                <span class="block truncate text-xs text-muted">
                  {pkg.id} · {pkg.source}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function samePackage(a: Package | null | undefined, b: Package): boolean {
  return a?.id === b.id && a.source === b.source;
}

export function DiscoverDetail({ state, busy }: { state: DiscoverState; busy: boolean }) {
  if (!state.selected) return <p class="m-auto p-6 text-center text-muted">{TEXT.choose}</p>;
  return (
    <CatalogEntry
      pkg={state.selected}
      install={state.install}
      busy={busy}
      icon={state.icons?.[state.selected.id.toLowerCase()]}
    />
  );
}

function CatalogEntry({
  pkg,
  install,
  busy,
  icon,
}: {
  pkg: Package;
  install: DiscoverState['install'];
  busy: boolean;
  icon?: string;
}) {
  const details = usePackageDetails(pkg);
  const same = samePackage(install.variables, pkg);
  const outcome = same ? install.data : undefined;
  const message = same ? (install.error?.message ?? installMessage(outcome)) : null;
  return (
    <article class="flex flex-col p-8 pt-4">
      <header class="flex items-center gap-4">
        <AppIcon name={pkg.name} id={pkg.id} size={64} icon={icon} />
        <div class="min-w-0">
          <h1 class="truncate text-[28px] leading-9 font-semibold">{pkg.name}</h1>
          {details.data?.publisher && <p class="truncate text-muted">{details.data.publisher}</p>}
        </div>
      </header>
      <dl class="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt class="text-muted">{TEXT.available}</dt>
        <dd class="font-semibold">{pkg.version}</dd>
      </dl>
      <p class="mt-1 text-muted">{pkg.source}</p>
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
      {message && (
        <p role="status" class="mt-4 rounded-card border border-line bg-card p-3">
          {message}
        </p>
      )}
      <h2 class="mt-8 mb-2 font-semibold">{TEXT.details}</h2>
      <DetailsCard pkg={pkg} details={details.data} loading={details.isPending} />
    </article>
  );
}

function installMessage(outcome: DiscoverState['install']['data']): string | null {
  if (!outcome) return null;
  if (!outcome.success) return outcome.message;
  return outcome.restartNeeded ? TEXT.restart : TEXT.installed;
}
