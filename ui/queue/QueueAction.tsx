/**
 * The main button on an app's page, Update or Install, and below it how that is going. It follows the queue, so it is
 * the same whichever screen started it, and stays right after looking at another app.
 */
import type { ComponentChildren } from 'preact';
import type { Action, Package } from '../bindings';
import { BusyBar } from '../components/Busy';
import { Button } from '../components/Button';
import { diagnosticText, t } from '../i18n/language';
import { findItem } from './queueState';
import { useQueue } from './useQueue';

const TEXT = {
  get waiting() {
    return t('In the queue');
  },
  get updating() {
    return t('Updating…');
  },
  get installing() {
    return t('Installing…');
  },
  get updated() {
    return t('Updated.');
  },
  get installed() {
    return t('Installed.');
  },
  get restart() {
    return t('Done. Restart Windows to finish.');
  },
};

type Props = {
  pkg: Package;
  action: Action;
  text: string;
  label?: string;
  /** Something that can't run beside it is going on. */
  busy: boolean;
  /** More buttons beside the main one. */
  children?: ComponentChildren;
};

export function QueueAction({ pkg, action, text, label, busy, children }: Props) {
  const { queue, add } = useQueue();
  const item = findItem(queue, pkg);
  const state = item?.state;
  const working = action === 'install' ? TEXT.installing : TEXT.updating;
  const buttonText = state === 'waiting' ? TEXT.waiting : state === 'running' ? working : text;
  const canStart = !state || state === 'failed';
  return (
    <>
      <div class="mt-6 flex gap-3">
        <Button
          variant="accent"
          minWidth={120}
          label={canStart ? label : undefined}
          disabled={busy || !canStart}
          onClick={() => add([pkg], action)}
        >
          {buttonText}
        </Button>
        {children}
      </div>
      {state === 'running' && <BusyBar />}
      {state === 'done' && <Result color="text-success">{action === 'install' ? TEXT.installed : TEXT.updated}</Result>}
      {state === 'restart' && <Result color="text-caution">{TEXT.restart}</Result>}
      {state === 'failed' && <Result color="text-critical">{diagnosticText(item?.message ?? '')}</Result>}
    </>
  );
}

function Result({ color, children }: { color: string; children: string }) {
  return (
    <p role="status" class={`motion-rise mt-4 rounded-card border border-line bg-card p-3 ${color} select-text`}>
      {children}
    </p>
  );
}
