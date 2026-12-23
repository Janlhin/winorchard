/**
 * What the window tells the Rust side about its work (src-tauri/src/background.rs): whether something is running,
 * and whether what just ended left something to read. That decides what closing the window does. Pure logic, used by
 * `useBackground.ts`; the queue's own answer is in queue/queueState.ts.
 */
/** What a run of Topgrade steps ended with. */
type ActionState = { status: string; data?: unknown };
type ActionResult = { success: boolean; restartNeeded?: boolean };

/** True when it threw, reported a failure, or needs a restart. */
export function actionNeedsAttention(action: ActionState | undefined): boolean {
  if (!action) return false;
  if (action.status === 'error') return true;
  if (action.status !== 'success') return false;
  const results = (Array.isArray(action.data) ? action.data : [action.data]) as ActionResult[];
  return results.some((result) => !result.success || result.restartNeeded === true);
}
