/** Hold a verified update in memory until the user chooses to restart. */
import { check, type Update } from '@tauri-apps/plugin-updater';
import { useRef, useState } from 'preact/hooks';

export function useAppUpdate() {
  const enabled = import.meta.env.VITE_WINORCHARD_UPDATER === '1';
  const inFlight = useRef(false);
  const [ready, setReady] = useState<Update | null>(null);
  const [status, setStatus] = useState<'idle' | 'checking' | 'downloading' | 'current' | 'installing' | 'error'>(
    'idle',
  );

  async function download() {
    if (!enabled || inFlight.current || ready) return;
    inFlight.current = true;
    setStatus('checking');
    let update: Update | null = null;
    try {
      update = await check({ timeout: 30_000 });
      if (!update) {
        setStatus('current');
        return;
      }
      setStatus('downloading');
      await update.download(undefined, { timeout: 120_000 });
      setReady(update);
      setStatus('idle');
    } catch {
      await update?.close().catch(() => undefined);
      setStatus('error');
    } finally {
      inFlight.current = false;
    }
  }

  async function install() {
    if (!ready || inFlight.current) return;
    inFlight.current = true;
    setStatus('installing');
    try {
      await ready.install({ restartAfterInstall: true });
    } catch {
      setStatus('error');
    } finally {
      inFlight.current = false;
    }
  }

  return { enabled, ready: ready !== null, status, download, install };
}
