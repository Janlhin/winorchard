/**
 * What the window tells the Rust side about its work (src-tauri/src/background.rs): whether something is running,
 * and whether what just ended left something to read. That decides what closing the window does. Pure logic, used by
 * `useBackground.ts`.
 */
import type { Batch } from '../batch/useBatch';

/** What an update, an install or a run of Topgrade steps ended with. */
type ActionState = { status: string; data?: unknown };
type ActionResult = { success: boolean; restartNeeded?: boolean };

/** True when a finished batch has a failure or a restart to show. */
export function batchNeedsAttention(batch: Pick<Batch, 'phase'> & { items: { state: string }[] }): boolean {
  return batch.phase === 'finished' && batch.items.some((item) => item.state === 'failed' || item.state === 'restart');
}

/** The same for a single action: it threw, reported a failure, or needs a restart. */
export function actionNeedsAttention(action: ActionState | undefined): boolean {
  if (!action) return false;
  if (action.status === 'error') return true;
  if (action.status !== 'success') return false;
  const results = (Array.isArray(action.data) ? action.data : [action.data]) as ActionResult[];
  return results.some((result) => !result.success || result.restartNeeded === true);
}
