/**
 * The right pane when several apps are selected or a batch is running, laid out like the WinUI version: a title
 * that follows progress ("Updating 3 of 8…", "8 apps updated"), a progress bar, a notice when something needs
 * attention, the buttons, and every app with its own state. The batch itself is in useBatch.tsx.
 */
import type { Package } from '../api/client';
import { AppIcon } from '../components/AppIcon';
import { Button } from '../components/Button';
import { Glyph, type GlyphName } from '../components/Glyph';
import { InfoBar } from '../components/InfoBar';
import { versionText } from '../updates/versions';
import { isBusy, useBatch, type Batch, type BatchItem, type ItemState } from './useBatch';

const TEXT = {
  selected: (n: number) => `${n} apps selected`,
  ready: 'Updated one after another, with one Windows prompt for all. Runtimes go last.',
  update: (n: number) => `Update ${n} apps`,
  asking: 'Waiting for permission…',
  askingHint: 'Click Yes in the Windows prompt once to update these apps without asking again.',
  updating: (i: number, n: number) => `Updating ${i} of ${n}…`,
  oneAtATime: 'Apps are updated one at a time.',
  stopping: 'Stopping after the app that is updating now…',
  stop: 'Stop',
  allDone: (n: number) => `${n} ${n === 1 ? 'app' : 'apps'} updated`,
  someFailed: (ok: number, failed: number) => `${ok} updated · ${failed} failed`,
  stoppedBefore: (n: number) => `Stopped before ${n} apps.`,
  retry: (n: number) => `Retry failed (${n})`,
  declinedTitle: 'No administrator access',
  declinedMessage:
    'The Windows prompt was declined or closed, so each app that needs it will ask on its own. To get one prompt for all, press Stop and start the batch again.',
  restartTitle: (n: number) => (n === 1 ? '1 app needs a restart' : `${n} apps need a restart`),
  restartMessage: 'Restart your PC when it suits you to finish updating them.',
  interruptedTitle: "The last batch didn't finish",
  interruptedMessage: (n: number) =>
    `WinOrchard was closed while updating, probably by an installer that replaces files WinOrchard uses. The ${n} apps it didn't get to are selected: press Update to carry on.`,
  state: {
    waiting: 'Waiting',
    running: 'Updating…',
    done: 'Updated',
    restart: 'Restart needed',
    failed: 'Failed',
    notStarted: 'Not started',
  } satisfies Record<ItemState, string>,
};

type Props = { selected: Package[]; interrupted: boolean };

export function BatchView({ selected, interrupted }: Props) {
  const { batch, start, stop } = useBatch();
  const showingBatch = batch.phase !== 'idle';
  const items: BatchItem[] = showingBatch
    ? batch.items
    : selected.map((pkg) => ({ pkg, state: 'waiting', message: '' }));
  const failed = items.filter((item) => item.state === 'failed');
  const restarts = items.filter((item) => item.state === 'restart').length;

  return (
    <article class="flex min-h-0 grow flex-col p-8 pt-4">
      <Header batch={batch} count={items.length} />
      {batch.phase === 'running' && <Progress items={items} />}

      <div class="mt-4 flex flex-col gap-2 empty:hidden">
        {!showingBatch && interrupted && (
          <InfoBar title={TEXT.interruptedTitle} message={TEXT.interruptedMessage(items.length)} />
        )}
        {isBusy(batch) && batch.adminDeclined && (
          <InfoBar severity="caution" title={TEXT.declinedTitle} message={TEXT.declinedMessage} />
        )}
        {batch.phase === 'finished' && restarts > 0 && (
          <InfoBar title={TEXT.restartTitle(restarts)} message={TEXT.restartMessage} />
        )}
      </div>

      <div class="mt-4 flex gap-3">
        {!showingBatch && (
          <Button variant="accent" onClick={() => start(selected)}>
            {TEXT.update(items.length)}
          </Button>
        )}
        {isBusy(batch) && (
          <Button onClick={stop} disabled={batch.stopping}>
            {TEXT.stop}
          </Button>
        )}
        {batch.phase === 'finished' && failed.length > 0 && (
          <Button variant="accent" onClick={() => start(failed.map((item) => item.pkg))}>
            {TEXT.retry(failed.length)}
          </Button>
        )}
      </div>

      <ul class="mt-4 flex flex-col gap-1">
        {items.map((item) => (
          <Row key={item.pkg.id} item={item} />
        ))}
      </ul>
    </article>
  );
}

function Header({ batch, count }: { batch: Batch; count: number }) {
  const { title, subtitle, glyph } = describe(batch, count);
  return (
    <header>
      <h1 class="flex items-center gap-3 text-[28px] leading-9 font-semibold">
        {glyph && (
          <span class={glyph === 'check' ? 'text-success' : 'text-caution'}>
            <Glyph name={glyph} size={24} />
          </span>
        )}
        {title}
      </h1>
      {subtitle && <p class="mt-1 text-muted">{subtitle}</p>}
    </header>
  );
}

/** The title, subtitle and (when finished) the glyph for each moment of a batch. */
function describe(batch: Batch, count: number): { title: string; subtitle: string; glyph?: GlyphName } {
  const items = batch.items;
  switch (batch.phase) {
    case 'idle':
      return { title: TEXT.selected(count), subtitle: TEXT.ready };
    case 'asking':
      return { title: TEXT.asking, subtitle: TEXT.askingHint };
    case 'running': {
      const current = items.findIndex((item) => item.state === 'running');
      const position = current === -1 ? items.filter((i) => i.state !== 'waiting').length : current;
      return {
        title: TEXT.updating(Math.min(position + 1, count), count),
        subtitle: batch.stopping ? TEXT.stopping : TEXT.oneAtATime,
      };
    }
    case 'finished': {
      const ok = items.filter((item) => item.state === 'done' || item.state === 'restart').length;
      const failed = items.filter((item) => item.state === 'failed').length;
      const notStarted = items.filter((item) => item.state === 'notStarted').length;
      return {
        title: failed === 0 ? TEXT.allDone(ok) : TEXT.someFailed(ok, failed),
        subtitle: batch.stopped ? TEXT.stoppedBefore(notStarted) : '',
        glyph: failed === 0 ? 'check' : 'caution',
      };
    }
  }
}

function Progress({ items }: { items: BatchItem[] }) {
  const finished = items.filter((item) => item.state !== 'waiting' && item.state !== 'running').length;
  const percent = items.length === 0 ? 0 : (finished / items.length) * 100;
  return (
    <div
      class="mt-4 h-1 overflow-hidden rounded-full bg-control"
      role="progressbar"
      aria-valuenow={finished}
      aria-valuemax={items.length}
    >
      <div class="h-full rounded-full bg-accent transition-[width]" style={{ width: `${percent}%` }} />
    </div>
  );
}

const STATE_LOOK: Record<ItemState, { glyph: GlyphName | null; color: string }> = {
  waiting: { glyph: 'waiting', color: 'text-muted' },
  running: { glyph: null, color: 'text-text' },
  done: { glyph: 'check', color: 'text-success' },
  restart: { glyph: 'restart', color: 'text-caution' },
  failed: { glyph: 'failed', color: 'text-critical' },
  notStarted: { glyph: 'notStarted', color: 'text-faint' },
};

function Row({ item }: { item: BatchItem }) {
  const look = STATE_LOOK[item.state];
  const background = item.state === 'running' ? 'bg-subtle-hover' : '';
  return (
    <li class={`flex items-start gap-3 rounded-control px-2 py-[6px] ${background}`}>
      <AppIcon name={item.pkg.name} id={item.pkg.id} />
      <div class="min-w-0 grow">
        <p class="truncate">{item.pkg.name}</p>
        <p class="truncate text-xs text-muted">{`${versionText(item.pkg.version)}  →  ${item.pkg.available ?? ''}`}</p>
        {item.message && <p class="mt-1 text-xs text-critical select-text">{item.message}</p>}
      </div>
      <span class={`flex shrink-0 items-center gap-2 pt-[6px] text-sm ${look.color}`}>
        {look.glyph ? <Glyph name={look.glyph} size={14} /> : <Spinner />}
        {TEXT.state[item.state]}
      </span>
    </li>
  );
}

/** A small ring like WinUI's ProgressRing. */
function Spinner() {
  return (
    <span
      aria-hidden="true"
      class="size-[14px] animate-spin rounded-full border-2 border-accent border-t-transparent"
    />
  );
}
