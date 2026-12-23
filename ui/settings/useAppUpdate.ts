/**
 * WinOrchard's own updates. A check only finds out whether there is one; choosing it does the rest in one go:
 * download, install without showing the installer, and start again (docs/RELEASING.md). While other apps are being
 * updated it waits with the last two, so no installer is cut off.
 */
import { check, type Update } from '@tauri-apps/plugin-updater';
import { useEffect, useRef, useState } from 'preact/hooks';
import { commands } from '../bindings';
import { describeError } from '../shell/describeError';
import { looksSame, type DownloadSize } from './downloadSize';

const CHECK_TIMEOUT_MS = 30_000;
const DOWNLOAD_TIMEOUT_MS = 300_000;
const NOTHING_YET: DownloadSize = { received: 0, total: 0 };

export type AppUpdateStatus =
  'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'downloaded' | 'installing' | 'error';

/** `busy`: other apps are being updated or installed. */
export function useAppUpdate(busy: boolean) {
  const enabled = import.meta.env.VITE_WINORCHARD_UPDATER === '1';
  const update = useRef<Update | null>(null);
  const canceled = useRef(false);
  const [version, setVersion] = useState('');
  const [progress, setProgress] = useState(NOTHING_YET);
  const [status, setStatus] = useState<AppUpdateStatus>('idle');
  const active = status === 'downloading' || status === 'downloaded' || status === 'installing';

  /** `step`: what WinOrchard was doing, for the log. */
  function fail(step: string, error: unknown) {
    setStatus('error');
    void commands.logProblem(`WinOrchard's own update, ${step}: ${describeError(error)}`);
  }

  async function find() {
    if (!enabled || active || status === 'checking') return;
    setStatus('checking');
    try {
      const found = await check({ timeout: CHECK_TIMEOUT_MS });
      await update.current?.close().catch(() => undefined);
      update.current = found;
      setVersion(found?.version ?? '');
      setStatus(found ? 'available' : 'current');
    } catch (error) {
      fail('check', error);
    }
  }

  async function start() {
    if (!update.current || active) return;
    canceled.current = false;
    setProgress(NOTHING_YET);
    setStatus('downloading');
    try {
      await download(update.current, setProgress);
      setStatus(canceled.current ? 'available' : 'downloaded');
    } catch (error) {
      fail('download', error);
    }
  }

  useEffect(() => {
    if (status !== 'downloaded' || busy) return;
    setStatus('installing');
    // Ends this process; the new version starts by itself.
    update.current?.install({ restartAfterInstall: true }).catch((error) => fail('install', error));
  }, [status, busy]);

  /** Used when quitting: a download that is still going on ends without installing. */
  function cancel() {
    canceled.current = true;
    if (status === 'downloaded') setStatus('available');
  }

  return { enabled, status, version, progress, active, find, start, cancel };
}

async function download(update: Update, onProgress: (size: DownloadSize) => void): Promise<void> {
  let shown = NOTHING_YET;
  let total = 0;
  let received = 0;
  await update.download(
    (event) => {
      if (event.event === 'Started') total = event.data.contentLength ?? 0;
      if (event.event === 'Progress') received += event.data.chunkLength;
      const size = { received, total };
      if (looksSame(shown, size)) return;
      shown = size;
      onProgress(size);
    },
    { timeout: DOWNLOAD_TIMEOUT_MS },
  );
}
