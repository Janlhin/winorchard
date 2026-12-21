/** Debug-only controls and on-demand local log viewer, based on the WinUI Developer section. */
import { t } from '../i18n/language';
import { useIsFetching } from '@tanstack/react-query';
import { useEffect, useState } from 'preact/hooks';
import { queryClient, showCachedUpdates } from '../api/queries';
import { commands } from '../bindings';
import { Button } from '../components/Button';

const KEY = 'winorchard.developer.v1';
type Options = { sample: boolean; failures: boolean };

export function developerOptions(): Options {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { sample: saved.sample === true, failures: saved.failures === true };
  } catch {
    return { sample: false, failures: false };
  }
}

export function reportSampleMode(active: boolean) {
  document.documentElement.dataset.sampleMode = String(active);
}

export async function initDeveloperMode() {
  const options = developerOptions();
  const result = await commands.developerConfigure(options.sample, options.failures);
  if (result.status === 'ok') reportSampleMode(result.data);
}

const TEXT = {
  get title() {
    return t('Developer');
  },
  get description() {
    return t('These tools are available only in development builds.');
  },
  get sample() {
    return t('Use sample data');
  },
  get sampleDescription() {
    return t('Updates and installs are simulated. No system updates run in this mode.');
  },
  get failures() {
    return t('Make sample operations fail');
  },
  get clear() {
    return t('Clear all caches');
  },
  get cleared() {
    return t('Saved update list and in-memory caches cleared.');
  },
  get reset() {
    return t('Reset settings');
  },
  get resetDone() {
    return t('Settings restored to defaults.');
  },
  get open() {
    return t('Open log file');
  },
  get refresh() {
    return t('Check for updates now');
  },
  get admin() {
    return t('Test administrator prompt');
  },
  get log() {
    return t('Log');
  },
  get refreshLog() {
    return t('Refresh log');
  },
  get emptyLog() {
    return t('No log entries.');
  },
  get sampleLocked() {
    return t('Sample mode is forced for this session by --sample.');
  },
};

type Props = { busy: boolean; resetSettings: () => void };

export function Developer({ busy, resetSettings }: Props) {
  const [options, setOptions] = useState(developerOptions);
  const [forced, setForced] = useState(document.documentElement.dataset.sampleMode === 'true' && !options.sample);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');
  const refreshInProgress = useIsFetching({ queryKey: ['updates'] }) > 0;
  const [log, setLog] = useState('');

  async function refreshLog() {
    const result = await commands.developerLog();
    setLog(result.status === 'ok' ? result.data : result.error);
  }

  useEffect(() => {
    void refreshLog();
  }, []);

  async function task(action: () => Promise<void>) {
    if (running) return;
    setRunning(true);
    setMessage('');
    try {
      await action();
      await refreshLog();
    } catch (error) {
      setMessage(String(error));
    } finally {
      setRunning(false);
    }
  }

  async function change(next: Options) {
    await queryClient.cancelQueries();
    const result = await commands.developerConfigure(next.sample, next.failures);
    if (result.status === 'error') throw new Error(result.error);
    localStorage.setItem(KEY, JSON.stringify(next));
    setOptions(next);
    setForced(result.data && !next.sample);
    reportSampleMode(result.data);
    if (options.sample !== next.sample) {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'updates' });
      queryClient.setQueryData(['updates'], []);
      await showCachedUpdates(true);
      window.dispatchEvent(new Event('winorchard:sample-mode'));
    }
  }

  async function clear() {
    const result = await commands.developerClearCache();
    if (result.status === 'error') throw new Error(result.error);
    await queryClient.cancelQueries();
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'updates' });
    queryClient.setQueryData(['updates'], []);
    setMessage(TEXT.cleared);
  }

  const disabled = busy || running;
  return (
    <section class="space-y-1 pt-4" aria-label={TEXT.title}>
      <h2 class="font-semibold">{TEXT.title}</h2>
      <p class="pb-1 text-xs text-muted">{TEXT.description}</p>
      <div class="space-y-3 rounded-card border border-line bg-card p-4">
        <label class="flex items-center justify-between gap-4">
          <span>
            {TEXT.sample}
            <span class="block text-xs text-muted">{TEXT.sampleDescription}</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-label={TEXT.sample}
            checked={options.sample || forced}
            disabled={disabled || forced}
            onChange={(event) => {
              const sample = event.currentTarget.checked;
              void task(() => change({ ...options, sample }));
            }}
          />
        </label>
        {forced && <p class="text-xs text-caution">{TEXT.sampleLocked}</p>}
        <label class="flex items-center justify-between gap-4">
          {TEXT.failures}
          <input
            type="checkbox"
            role="switch"
            aria-label={TEXT.failures}
            checked={options.failures}
            disabled={disabled}
            onChange={(event) => {
              const failures = event.currentTarget.checked;
              void task(() => change({ ...options, failures }));
            }}
          />
        </label>
      </div>
      <div class="flex flex-wrap gap-2 rounded-card border border-line bg-card p-4">
        <Button disabled={disabled || refreshInProgress} onClick={() => task(clear)}>
          {TEXT.clear}
        </Button>
        <Button
          disabled={disabled}
          onClick={() =>
            task(async () => {
              await change({ sample: false, failures: false });
              resetSettings();
              setMessage(TEXT.resetDone);
            })
          }
        >
          {TEXT.reset}
        </Button>
        <Button
          disabled={running}
          onClick={() =>
            task(async () => {
              const result = await commands.developerOpenLog();
              if (result.status === 'error') throw new Error(result.error);
            })
          }
        >
          {TEXT.open}
        </Button>
        <Button disabled={disabled} onClick={() => task(() => showCachedUpdates(true))}>
          {TEXT.refresh}
        </Button>
        <Button
          disabled={disabled || options.sample || forced}
          onClick={() =>
            task(async () => {
              const result = await commands.developerAdminPrompt();
              if (result.status === 'error') throw new Error(result.error);
              setMessage(result.data);
            })
          }
        >
          {TEXT.admin}
        </Button>
      </div>
      {message && (
        <p class="p-2 text-sm" role="status">
          {message}
        </p>
      )}
      <div class="rounded-card border border-line bg-card p-4">
        <header class="mb-2 flex items-center justify-between">
          <h3 class="font-semibold">{TEXT.log}</h3>
          <Button disabled={running} onClick={refreshLog}>
            {TEXT.refreshLog}
          </Button>
        </header>
        <pre tabIndex={0} class="max-h-64 overflow-auto text-xs select-text" aria-label={TEXT.log}>
          {log || TEXT.emptyLog}
        </pre>
      </div>
    </section>
  );
}
