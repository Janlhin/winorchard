/**
 * How the update of one app is going. It is found by the app's id among the actions TanStack Query keeps for the whole
 * window, not in the pane that started it, so progress and results are still there after looking at another app or
 * tab. Used by `useUpdatePackage` in queries.ts.
 */
import type { Outcome, Package } from '../bindings';

type RunState = { status: string; data?: unknown; error: Error | null };

export type UpdateRun = { isPending: boolean; data?: Outcome; error: Error | null };

/** Names this app's updates; `exact` keeps other apps' out. */
export function updateRunFilter(pkg: Pick<Package, 'source' | 'id'>) {
  return { mutationKey: ['update', pkg.source, pkg.id], exact: true };
}

/** The newest run counts: pressing Update again replaces an earlier failure. */
export function latestRun(runs: RunState[]): UpdateRun {
  const run = runs[runs.length - 1];
  if (!run) return { isPending: false, error: null };
  return { isPending: run.status === 'pending', data: run.data as Outcome | undefined, error: run.error };
}
