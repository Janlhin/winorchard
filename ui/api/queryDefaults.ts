/** How TanStack Query treats everything the window asks Rust for. Used by `queries.ts`. */
export const QUERY_DEFAULTS = {
  // winget is slow and the list only changes when something is installed: refresh on demand, not on focus.
  // Rust answers without a connection too; by default TanStack Query would hold every question back until Windows is
  // online again, and "Check again" would do nothing.
  queries: { refetchOnWindowFocus: false, retry: false, staleTime: Infinity, networkMode: 'always' },
  mutations: { networkMode: 'always' },
} as const;
