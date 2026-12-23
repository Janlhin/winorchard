/** The title bar's button for WinOrchard's own update: one click downloads it, installs it and starts it. */
import { t } from '../i18n/language';
import { downloadText } from '../settings/downloadSize';
import type { useAppUpdate } from '../settings/useAppUpdate';

const TEXT = {
  get available() {
    return t('Update WinOrchard');
  },
  get waiting() {
    return t('Restarts when the updates finish');
  },
  get installing() {
    return t('Restarting…');
  },
};

export function UpdateButton({ update }: { update: ReturnType<typeof useAppUpdate> }) {
  if (!update.active && !(update.version && update.status !== 'checking')) return null;
  return (
    <button
      type="button"
      disabled={update.active}
      onClick={update.start}
      title={update.version}
      class="motion-rise px-3 tabular-nums text-xs text-accent enabled:hover:bg-subtle-hover"
    >
      {label(update)}
    </button>
  );
}

function label({ status, progress }: ReturnType<typeof useAppUpdate>): string {
  if (status === 'downloading') return downloadText(progress);
  if (status === 'downloaded') return TEXT.waiting;
  if (status === 'installing') return TEXT.installing;
  return TEXT.available;
}
