/**
 * Keeps the notification area icon in step with the window: its menu's language, its progress tooltip, and whether
 * the window may be freed when it's closed (src-tauri/src/background.rs decides). Also handles Quit during an update:
 * returns what `QuitPrompt` shows, or null when there is nothing to ask.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'preact/hooks';
import { describe } from '../batch/BatchView';
import { isBusy, type Batch } from '../batch/useBatch';
import { commands, events } from '../bindings';
import { t, type Language } from '../i18n/language';
import { actionNeedsAttention, batchNeedsAttention } from './activity';

type Quit = 'no' | 'asking' | 'afterStep';

export type QuitQuestion = { quitting: boolean; onKeepRunning: () => void; onStopAndQuit: () => void };

export function useBackground(
  batch: Batch,
  acting: boolean,
  updatingItself: boolean,
  language: Language,
  stopWork: () => void,
): QuitQuestion | null {
  const [quit, setQuit] = useState<Quit>('no');
  const working = isBusy(batch) || acting || updatingItself;
  const needsAttention = useNeedsAttention(batch, acting);
  const status = statusText(batch, working, needsAttention);

  useEffect(() => {
    void commands.setTrayLabels(t('Open WinOrchard'), t('Quit'));
  }, [language]);

  useEffect(() => {
    const unlisten = events.quitRequested.listen(() => setQuit((now) => (now === 'no' ? 'asking' : now)));
    return () => {
      void unlisten.then((stop) => stop());
    };
  }, []);

  useEffect(() => {
    async function report() {
      await commands.reportActivity({ working, needsAttention, status });
      if (working || quit === 'no') return;
      setQuit('no');
      // Only after the report arrived: Rust asks again for as long as it believes something is running.
      if (quit === 'afterStep') await commands.quitApp();
    }
    void report();
  }, [working, needsAttention, status, quit]);

  if (quit === 'no' || !working) return null;
  return {
    quitting: quit === 'afterStep',
    onKeepRunning: () => setQuit('no'),
    onStopAndQuit: () => {
      stopWork();
      setQuit('afterStep');
    },
  };
}

/** Looks only at the work that ran last; an older failure was on screen already. */
function useNeedsAttention(batch: Batch, acting: boolean): boolean {
  const client = useQueryClient();
  const last = useRef<'batch' | 'action'>('batch');
  if (isBusy(batch)) last.current = 'batch';
  else if (acting) last.current = 'action';
  if (last.current === 'batch') return batchNeedsAttention(batch);
  return !acting && actionNeedsAttention(client.getMutationCache().getAll().slice(-1)[0]?.state);
}

function statusText(batch: Batch, working: boolean, needsAttention: boolean): string {
  if (needsAttention) return t('Something needs your attention');
  if (!working) return '';
  return isBusy(batch) ? describe(batch, batch.items.length).title : t('Working…');
}
