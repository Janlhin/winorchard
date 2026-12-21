/**
 * The window's view of a batch. The batch runs in Rust (src-tauri/src/batch/) and reports each step as a
 * `BatchEvent`; this hook turns those events into what `BatchView` shows: each app's state, the title, whether
 * Windows' prompt was declined. One batch at a time; `BatchProvider` (in main.tsx) shares it with every screen.
 */
import { useQueryClient } from '@tanstack/react-query';
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useMemo, useReducer } from 'preact/hooks';
import { commands, events, type BatchEvent, type Outcome, type Package } from '../bindings';

export type ItemState = 'waiting' | 'running' | 'done' | 'restart' | 'failed' | 'notStarted';

export type BatchItem = { pkg: Package; state: ItemState; message: string };

export type Phase = 'idle' | 'asking' | 'running' | 'finished';

export type Batch = {
  phase: Phase;
  items: BatchItem[];
  adminDeclined: boolean;
  stopping: boolean;
  stopped: boolean;
};

type Action =
  | { type: 'prepare'; packages: Package[] }
  | { type: 'event'; event: BatchEvent }
  | { type: 'stopping' }
  | { type: 'reset' };

const IDLE: Batch = { phase: 'idle', items: [], adminDeclined: false, stopping: false, stopped: false };

function reduce(batch: Batch, action: Action): Batch {
  switch (action.type) {
    case 'prepare':
      return { ...IDLE, phase: 'running', items: action.packages.map((pkg) => waiting(pkg)) };
    case 'stopping':
      return { ...batch, stopping: true };
    case 'reset':
      return IDLE;
    case 'event':
      return applyEvent(batch, action.event);
  }
}

function applyEvent(batch: Batch, event: BatchEvent): Batch {
  switch (event.kind) {
    case 'started':
      return { ...batch, items: inOrder(batch.items, event.order), phase: event.askingForAdmin ? 'asking' : 'running' };
    case 'adminAnswer':
      return { ...batch, phase: 'running', adminDeclined: !event.granted };
    case 'itemStarted':
      return withItem(batch, event.id, { state: 'running', message: '' });
    case 'itemFinished':
      return withItem(batch, event.id, finishedState(event.outcome));
    case 'finished': {
      const notStarted = new Set(event.notStarted);
      const items = batch.items.map((item) =>
        notStarted.has(item.pkg.id) ? { ...item, state: 'notStarted' as const, message: '' } : item,
      );
      return { ...batch, items, phase: 'finished', stopping: false, stopped: event.stopped };
    }
  }
}

function waiting(pkg: Package): BatchItem {
  return { pkg, state: 'waiting', message: '' };
}

/** Rust may reorder (runtimes and PowerShell go last); show the apps in the order they'll run. */
function inOrder(items: BatchItem[], order: string[]): BatchItem[] {
  const byId = new Map(items.map((item) => [item.pkg.id, item]));
  return order.flatMap((id) => byId.get(id) ?? []);
}

function withItem(batch: Batch, id: string, change: Pick<BatchItem, 'state' | 'message'>): Batch {
  const items = batch.items.map((item) => (item.pkg.id === id ? { ...item, ...change } : item));
  return { ...batch, items };
}

function finishedState(outcome: Outcome): Pick<BatchItem, 'state' | 'message'> {
  if (!outcome.success) return { state: 'failed', message: outcome.message };
  return { state: outcome.restartNeeded ? 'restart' : 'done', message: '' };
}

export type BatchControls = {
  batch: Batch;
  start: (packages: Package[], elevate: boolean) => Promise<void>;
  stop: () => void;
  /** Forgets a finished batch, so the right pane can show something else. */
  reset: () => void;
};

function useBatchState(): BatchControls {
  const [batch, dispatch] = useReducer(reduce, IDLE);
  const client = useQueryClient();

  useEffect(() => {
    const unlisten = events.batchEvent.listen(({ payload }) => {
      dispatch({ type: 'event', event: payload });
      // When it's over, ask winget again: updated apps drop off the list.
      if (payload.kind === 'finished') client.invalidateQueries({ queryKey: ['updates'] });
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, [client]);

  return useMemo(
    () => ({
      batch,
      start: async (packages: Package[], elevate: boolean) => {
        dispatch({ type: 'prepare', packages });
        const result = await commands.startBatch(packages, elevate);
        if (result.status === 'error') dispatch({ type: 'reset' });
      },
      stop: () => {
        dispatch({ type: 'stopping' });
        commands.stopBatch();
      },
      reset: () => dispatch({ type: 'reset' }),
    }),
    [batch],
  );
}

const BatchContext = createContext<BatchControls | null>(null);

export function BatchProvider({ children }: { children: ComponentChildren }) {
  const controls = useBatchState();
  return <BatchContext.Provider value={controls}>{children}</BatchContext.Provider>;
}

export function useBatch(): BatchControls {
  const controls = useContext(BatchContext);
  if (!controls) throw new Error('useBatch needs a BatchProvider around the app');
  return controls;
}

/** True while a batch is running (or Windows is asking for permission). */
export function isBusy(batch: Batch): boolean {
  return batch.phase === 'asking' || batch.phase === 'running';
}
