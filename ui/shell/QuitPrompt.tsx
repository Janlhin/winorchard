/** Shown under the title bar when the user quits during an update: keep running, or quit after the current step. */
import { Button } from '../components/Button';
import { t } from '../i18n/language';
import type { QuitQuestion } from './useBackground';

const TEXT = {
  get title() {
    return t('An update is still running');
  },
  get message() {
    return t('WinOrchard can quit once the current step is done, so no installer is cut off halfway.');
  },
  get quitting() {
    return t('Quitting after the current step…');
  },
  get keep() {
    return t('Keep running');
  },
  get stop() {
    return t('Stop and quit');
  },
};

export function QuitPrompt({ quitting, onKeepRunning, onStopAndQuit }: QuitQuestion) {
  return (
    <div
      role="alert"
      class="motion-rise mx-3 mb-2 flex items-center gap-4 rounded-card border border-line bg-card px-4 py-3"
    >
      <div class="grow">
        <p class="font-semibold">{TEXT.title}</p>
        <p class="text-xs text-muted">{quitting ? TEXT.quitting : TEXT.message}</p>
      </div>
      {!quitting && (
        <div class="flex shrink-0 gap-2">
          <Button variant="accent" onClick={onKeepRunning}>
            {TEXT.keep}
          </Button>
          <Button onClick={onStopAndQuit}>{TEXT.stop}</Button>
        </div>
      )}
    </div>
  );
}
