/**
 * Data the window shows, through TanStack Query: it caches results, tracks loading and errors, and refreshes what
 * an action made stale (after an update, the list of updates). One hook per kind of data; screens use only these.
 */
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { commands } from '../bindings';
import { api, type Package } from './client';

export const queryClient = new QueryClient({
  defaultOptions: {
    // winget is slow and the list only changes when something is installed: refresh on demand, not on focus.
    queries: { refetchOnWindowFocus: false, retry: false, staleTime: Infinity },
  },
});

const keys = {
  updates: ['updates'] as const,
  details: (pkg: Package) => ['details', pkg.source, pkg.id] as const,
};

/**
 * At startup: show the last known list at once (from the cache Rust keeps) and check winget behind it, so the
 * window never sits empty for the ~5 seconds a winget check takes.
 */
export async function showCachedUpdates(): Promise<void> {
  const cached = await commands.cachedUpdates();
  if (cached.length > 0) queryClient.setQueryData(keys.updates, cached);
  queryClient.fetchQuery({ queryKey: keys.updates, queryFn: api.listUpdates, staleTime: 0 });
}

export function useUpdates() {
  return useQuery({ queryKey: keys.updates, queryFn: api.listUpdates });
}

/** Publisher, links and description from the catalog; null when winget has none. Kept for the session. */
export function usePackageDetails(pkg: Package) {
  return useQuery({ queryKey: keys.details(pkg), queryFn: () => api.packageDetails(pkg.id, pkg.source) });
}

/** Updates one app; when it worked, the list of updates is fetched again so the app drops off it. */
export function useUpdatePackage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (pkg: Package) => api.updatePackage(pkg.id, pkg.source),
    onSuccess: (outcome) => {
      if (outcome.success) client.invalidateQueries({ queryKey: keys.updates });
    },
  });
}
