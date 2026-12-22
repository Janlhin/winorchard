/**
 * Decides when the release notes window is open: once by itself after an update, as soon as the notes have arrived
 * from GitHub, and whenever Settings asks for it. Without a connection after an update it stays away and tries again
 * at the next start.
 */
import { useQuery } from '@tanstack/react-query';
import { getVersion } from '@tauri-apps/api/app';
import { useEffect, useState } from 'preact/hooks';
import { fetchReleaseNotes } from '../api/releaseNotes';
import { readLastVersion, saveLastVersion, wasUpdated } from './seen';

export type NotesState = 'loading' | 'failed' | 'ready';

/** `usedBefore`: this copy of WinOrchard already had saved preferences when the window opened. */
export function useReleaseNotes(usedBefore: boolean) {
  const [version, setVersion] = useState('');
  const [updated, setUpdated] = useState(false);
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ['release-notes', version],
    queryFn: () => fetchReleaseNotes(version),
    enabled: version !== '' && (updated || open),
    retry: false,
    staleTime: Infinity,
  });

  useEffect(() => {
    void getVersion().then((running) => {
      setVersion(running);
      if (wasUpdated(readLastVersion(), running, usedBefore)) setUpdated(true);
      else saveLastVersion(running);
    });
  }, []);

  useEffect(() => {
    if (!updated || !query.isSuccess) return;
    saveLastVersion(version);
    setUpdated(false);
    if (query.data !== null) setOpen(true);
  }, [updated, query.isSuccess, query.data, version]);

  const state: NotesState = query.isSuccess ? 'ready' : query.isFetching ? 'loading' : 'failed';
  return {
    version,
    open,
    state,
    body: query.data ?? null,
    show: () => {
      setOpen(true);
      if (query.isError) void query.refetch();
    },
    close: () => setOpen(false),
    retry: () => void query.refetch(),
  };
}
