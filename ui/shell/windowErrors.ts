/** Writes errors in the window's own code to the log, so "Report a problem" can show them. */
import { commands } from '../bindings';
import { describeError } from './describeError';

/** A broken screen can fail again on every draw: this many are enough to find the cause. */
const MAX_LOGGED = 20;

export function logWindowErrors(): void {
  let logged = 0;
  const log = (error: unknown) => {
    if (logged >= MAX_LOGGED) return;
    logged += 1;
    void commands.logProblem(`window: ${describeError(error)}`);
  };
  window.addEventListener('error', (event) => log(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => log(event.reason));
}
