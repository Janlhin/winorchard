/**
 * The window's view of the queue of updates and installs. The queue lives in Rust (src-tauri/src/queue/), which sends
 * the whole of it after every change; nothing is worked out here, so a window that is opened again shows the same.
 * `QueueProvider` (in main.tsx) shares it with every screen.
 */
import { useQueryClient } from '@tanstack/react-query';
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { commands, events, type Action, type Package, type QueueItem, type QueueView } from '../bindings';
import { EMPTY_QUEUE, newer } from './queueState';

export type QueueControls = {
  queue: QueueView;
  /** Whether the card shows its list. */
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  add: (packages: Package[], action: Action) => void;
  retry: (items: QueueItem[]) => void;
  remove: (pkg: Package) => void;
  /** Lets the running app finish and drops the rest. */
  stop: () => void;
  clearFinished: () => void;
};

/** `elevate`: the setting for one administrator prompt, read when apps are added. */
function useQueueState(elevate: () => boolean): QueueControls {
  const [queue, setQueue] = useState(EMPTY_QUEUE);
  const [expanded, setExpanded] = useState(false);
  useRefreshWhenDone(queue.running);

  useEffect(() => {
    const show = (next: QueueView) => setQueue((current) => newer(current, next));
    const unlisten = events.queueChanged.listen(({ payload }) => show(payload));
    // Only once it listens, so no change can fall in between.
    void unlisten.then(() => commands.queue()).then(show);
    return () => {
      void unlisten.then((stop) => stop());
    };
  }, []);

  const empty = queue.items.length === 0;
  useEffect(() => {
    if (empty) setExpanded(false);
  }, [empty]);

  return useMemo(() => {
    const add = (packages: Package[], action: Action) => {
      if (packages.length > 1) setExpanded(true);
      void commands.addToQueue(packages, action, elevate());
    };
    return {
      queue,
      expanded,
      setExpanded,
      add,
      retry: (items) => {
        for (const action of ['update', 'install'] as const) {
          const packages = items.filter((item) => item.action === action).map((item) => item.pkg);
          if (packages.length > 0) add(packages, action);
        }
      },
      remove: (pkg) => void commands.removeFromQueue(pkg.id, pkg.source),
      stop: () => void commands.stopQueue(),
      clearFinished: () => void commands.clearFinished(),
    };
  }, [queue, expanded, elevate]);
}

/** When the queue is through, asks winget again: updated apps drop off the list, installed ones are marked. */
function useRefreshWhenDone(running: boolean) {
  const client = useQueryClient();
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) {
      void client.invalidateQueries({ queryKey: ['updates'] });
      void client.invalidateQueries({ queryKey: ['installed'] });
      void client.invalidateQueries({ queryKey: ['topgrade-available'] });
    }
    wasRunning.current = running;
  }, [running, client]);
}

const QueueContext = createContext<QueueControls | null>(null);

export function QueueProvider({ elevate, children }: { elevate: () => boolean; children: ComponentChildren }) {
  return <QueueContext.Provider value={useQueueState(elevate)}>{children}</QueueContext.Provider>;
}

export function useQueue(): QueueControls {
  const controls = useContext(QueueContext);
  if (!controls) throw new Error('useQueue needs a QueueProvider around the app');
  return controls;
}
