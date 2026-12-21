/**
 * The right pane of the Updates tab: the selected app, its installed and new version, and the Update button.
 * After an update it says how it went in plain words (the Rust side translates winget's codes, see winget/errors.rs).
 */
import type { Package } from '../api/client';
import { useUpdatePackage } from '../api/queries';
import { AppIcon } from '../components/AppIcon';
import { Button } from '../components/Button';

const TEXT = {
  installed: 'Installed',
  available: 'Available',
  update: 'Update',
  updating: 'Updating…',
  done: 'Updated.',
  restart: 'Updated. Restart Windows to finish.',
  empty: "Select an app to see what's new.",
};

export function UpdateDetail({ pkg }: { pkg: Package | null }) {
  if (!pkg) {
    return <p class="m-auto text-sm text-muted">{TEXT.empty}</p>;
  }
  return <Detail key={pkg.id} pkg={pkg} />;
}

/** Keyed by app id, so the result of one app's update doesn't show on the next app. */
function Detail({ pkg }: { pkg: Package }) {
  const update = useUpdatePackage();
  const outcome = update.data;

  return (
    <article class="flex flex-col gap-5 p-6">
      <header class="flex items-center gap-4">
        <AppIcon name={pkg.name} id={pkg.id} size={48} />
        <h1 class="text-2xl font-semibold">{pkg.name}</h1>
      </header>

      <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        <dt class="text-muted">{TEXT.installed}</dt>
        <dd>{pkg.version}</dd>
        <dt class="text-muted">{TEXT.available}</dt>
        <dd class="font-semibold">{pkg.available}</dd>
      </dl>

      <div>
        <Button variant="accent" disabled={update.isPending} onClick={() => update.mutate(pkg)}>
          {update.isPending ? TEXT.updating : TEXT.update}
        </Button>
      </div>

      {outcome && <Result success={outcome.success} restart={outcome.restartNeeded} message={outcome.message} />}
      {update.isError && <Result success={false} restart={false} message={update.error.message} />}
    </article>
  );
}

function Result({ success, restart, message }: { success: boolean; restart: boolean; message: string }) {
  const text = success ? (restart ? TEXT.restart : TEXT.done) : message;
  const color = success ? 'text-success' : 'text-critical';
  return (
    <p role="status" class={`rounded-card bg-surface p-3 text-sm ${color}`}>
      {text}
    </p>
  );
}
