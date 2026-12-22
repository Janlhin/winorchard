/**
 * Signs that something is going on, like WinUI's ProgressRing and indeterminate ProgressBar. Decorative: the text
 * beside them says what is happening. Only show them while work runs, so nothing moves when the app is idle.
 */
export function BusyRing() {
  return (
    <span
      aria-hidden="true"
      class="inline-block size-[14px] shrink-0 animate-spin rounded-full border-2 border-accent border-t-transparent"
    />
  );
}

export function BusyBar() {
  return (
    <div aria-hidden="true" class="mt-4 h-1 overflow-hidden rounded-full bg-control">
      <div class="motion-busy h-full w-2/5 rounded-full bg-accent" />
    </div>
  );
}
