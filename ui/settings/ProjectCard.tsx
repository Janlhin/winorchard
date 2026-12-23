/** The top of Settings: what WinOrchard is, its version and own update, and its home on GitHub. */
import { openUrl } from '@tauri-apps/plugin-opener';
import type { ComponentChildren } from 'preact';
import logo from '../../docs/images/logo.svg';
import { Button } from '../components/Button';
import { GitHubMark } from '../components/GitHubMark';
import { t } from '../i18n/language';
import { REPOSITORY, REPOSITORY_URL } from '../project';
import { downloadText } from './downloadSize';
import type { useAppUpdate } from './useAppUpdate';

const TEXT = {
  name: 'WinOrchard',
  get about() {
    return t('Free and open source. All your Windows apps, kept up to date.');
  },
  get check() {
    return t('Check for updates');
  },
  get updateNow() {
    return t('Update now');
  },
  get whatsNew() {
    return t("What's new");
  },
  get github() {
    return t('View on GitHub');
  },
  get report() {
    return t('Report a problem');
  },
};

type AppUpdate = ReturnType<typeof useAppUpdate>;
type Props = { version: string; appUpdate: AppUpdate; onShowNotes: () => void };

export function ProjectCard({ version, appUpdate, onShowNotes }: Props) {
  const status = updateStatus(appUpdate);
  return (
    <section class="flex items-start gap-4 rounded-card border border-line bg-card p-4">
      <img src={logo} alt="" class="size-12 shrink-0" />
      <div class="grow">
        <h2 class="text-base font-semibold">
          {TEXT.name} <span class="font-normal text-muted">{version}</span>
        </h2>
        <p class="text-muted">{TEXT.about}</p>
        <p class="mt-2 flex flex-wrap gap-x-5 gap-y-1">
          <Link label={`${TEXT.github}: ${REPOSITORY}`} onClick={() => openUrl(REPOSITORY_URL)}>
            <GitHubMark />
            {REPOSITORY}
          </Link>
          <Link onClick={onShowNotes}>{TEXT.whatsNew}</Link>
          <Link onClick={() => openUrl(`${REPOSITORY_URL}/issues/new`)}>{TEXT.report}</Link>
        </p>
      </div>
      <div class="flex max-w-48 shrink-0 flex-col items-end gap-2 text-right">
        <Button
          disabled={!appUpdate.enabled || appUpdate.active || appUpdate.status === 'checking'}
          onClick={appUpdate.version ? appUpdate.start : appUpdate.find}
        >
          {appUpdate.version ? TEXT.updateNow : TEXT.check}
        </Button>
        <p role="status" class="text-xs text-muted tabular-nums">
          {status}
        </p>
      </div>
    </section>
  );
}

function Link({ label, onClick, children }: { label?: string; onClick: () => void; children: ComponentChildren }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      class="inline-flex items-center gap-1.5 text-accent hover:underline"
    >
      {children}
    </button>
  );
}

/** Nothing to say until someone checks, or an update is found. */
function updateStatus({ enabled, status, version, progress }: AppUpdate): string {
  if (!enabled) return t('Only released versions update themselves.');
  if (status === 'checking') return t('Checking…');
  if (status === 'downloading') return downloadText(progress);
  if (status === 'downloaded') return t('Restarts when the updates finish');
  if (status === 'installing') return t('Restarting…');
  if (status === 'error') return t('That did not work. Try again.');
  if (version) return t('Version {0} is out.', version);
  if (status === 'current') return t('You have the latest version.');
  return '';
}
