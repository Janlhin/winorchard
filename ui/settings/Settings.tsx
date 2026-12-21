/** WinUI-style Settings cards grouped by the same tasks as the prototype. */
import { t } from '../i18n/language';
import { getVersion } from '@tauri-apps/api/app';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { useTopgradeAvailable } from '../api/queries';
import { commands } from '../bindings';
import { Button } from '../components/Button';
import { Developer, turnOffDeveloperOptions } from './Developer';
import { DEFAULT_PREFERENCES, type Preferences } from './preferences';
import type { useAppUpdate } from './useAppUpdate';

const TEXT = {
  get title() {
    return t('Settings');
  },
  get back() {
    return t('Back');
  },
  get appTheme() {
    return t('App theme');
  },
  get windows() {
    return t('Use Windows setting');
  },
  get light() {
    return t('Light');
  },
  get dark() {
    return t('Dark');
  },
  get launch() {
    return t('Check for updates when WinOrchard opens');
  },
  get elevate() {
    return t('One administrator prompt per batch');
  },
  get unknown() {
    return t('Show apps with an unknown version');
  },
  get system() {
    return t('Show the System tab');
  },
  get autoUpdate() {
    return t('Check for WinOrchard updates at launch');
  },
  get check() {
    return t('Check for updates');
  },
  get restart() {
    return t('Update available');
  },
  get developer() {
    return t('Developer mode');
  },
  get folder() {
    return t('Open data folder');
  },
  get unskip() {
    return t('Unskip');
  },
  get noSkipped() {
    return t('No skipped updates.');
  },
};

type Props = {
  preferences: Preferences;
  onChange: (value: Preferences) => void;
  onClose: () => void;
  appUpdate: ReturnType<typeof useAppUpdate>;
  busy: boolean;
};

export function Settings({ preferences, onChange, onClose, appUpdate, busy }: Props) {
  const topgrade = useTopgradeAvailable(true);
  const [version, setVersion] = useState('');
  const [folderError, setFolderError] = useState('');

  useEffect(() => {
    void getVersion().then(setVersion);
  }, []);

  function toggle(
    key: 'checkOnLaunch' | 'elevateBatches' | 'showUnknownVersions' | 'showSystemTab' | 'checkAppUpdates',
  ) {
    onChange({ ...preferences, [key]: !preferences[key] });
  }

  function toggleDeveloperMode() {
    if (preferences.developerMode) void turnOffDeveloperOptions();
    onChange({ ...preferences, developerMode: !preferences.developerMode });
  }

  async function openFolder() {
    const result = await commands.openDataFolder();
    setFolderError(result.status === 'error' ? result.error : '');
  }

  function unskip(key: string) {
    const skipped = { ...preferences.skipped };
    delete skipped[key];
    onChange({ ...preferences, skipped });
  }

  return (
    <main class="flex min-h-0 grow flex-col px-3 pb-3">
      <header class="mb-2 flex items-center gap-2">
        <Button square label={TEXT.back} onClick={onClose}>
          ←
        </Button>
        <h1 class="text-xl font-semibold">{TEXT.title}</h1>
      </header>
      <div class="min-h-0 overflow-y-auto">
        <div class="mx-auto max-w-200 space-y-1 px-1 pb-6">
          <Heading>{t('General')}</Heading>
          <Card title={t('Language')} description={t('Choose the language used in WinOrchard.')}>
            <select
              aria-label={t('Language')}
              class="min-w-36 rounded-control border border-control-line bg-window px-2 py-1"
              value={preferences.language}
              onChange={(event) => {
                const language = event.currentTarget.value;
                if (language === 'en' || language === 'zh-CN') onChange({ ...preferences, language });
              }}
            >
              <option value="en" lang="en">
                English
              </option>
              <option value="zh-CN" lang="zh-CN">
                简体中文
              </option>
            </select>
          </Card>
          <Card title={TEXT.appTheme} description={t('Follow Windows, or always light or dark.')}>
            <select
              aria-label={TEXT.appTheme}
              class="min-w-36 rounded-control border border-control-line bg-window px-2 py-1"
              value={preferences.theme}
              onChange={(event) => {
                const theme = event.currentTarget.value;
                if (theme === 'system' || theme === 'light' || theme === 'dark') onChange({ ...preferences, theme });
              }}
            >
              <option value="system">{TEXT.windows}</option>
              <option value="light">{TEXT.light}</option>
              <option value="dark">{TEXT.dark}</option>
            </select>
          </Card>
          <Card
            title={TEXT.launch}
            description={t('When off, WinOrchard shows its saved list until you press refresh.')}
          >
            <Switch label={TEXT.launch} checked={preferences.checkOnLaunch} change={() => toggle('checkOnLaunch')} />
          </Card>
          <Heading>{t('Updates')}</Heading>
          <Card
            title={TEXT.elevate}
            description={t(
              'Windows asks once for a batch. Apps installed just for your account skip the administrator helper.',
            )}
          >
            <Switch label={TEXT.elevate} checked={preferences.elevateBatches} change={() => toggle('elevateBatches')} />
          </Card>
          <Card title={TEXT.unknown} description={t('Some apps do not report their installed version to Windows.')}>
            <Switch
              label={TEXT.unknown}
              checked={preferences.showUnknownVersions}
              change={() => toggle('showUnknownVersions')}
            />
          </Card>
          <div class="rounded-card border border-line bg-card p-4">
            <p>{t('Skipped updates')}</p>
            <p class="text-xs text-muted">{t('A skipped app appears again when a newer version is available.')}</p>
            {Object.keys(preferences.skipped).length === 0 && <p class="mt-2 text-xs text-muted">{TEXT.noSkipped}</p>}
            {Object.entries(preferences.skipped).map(([key, version]) => (
              <div key={key} class="mt-2 flex items-center justify-between gap-4">
                <span>
                  {packageLabel(key)} · {version}
                </span>
                <Button label={t('Unskip {0}', packageLabel(key))} onClick={() => unskip(key)}>
                  {TEXT.unskip}
                </Button>
              </div>
            ))}
          </div>
          {preferences.selfUpdating.length > 0 && (
            <Card
              title={t('Apps that update themselves')}
              description={t('Allow these apps in the update list again.')}
            >
              <Button onClick={() => onChange({ ...preferences, selfUpdating: [] })}>{t('Clear list')}</Button>
            </Card>
          )}
          <Heading>{t('System tab')}</Heading>
          <Card
            title={TEXT.system}
            description={t('Update other tools such as Scoop, npm, pip, Rust, and WSL through Topgrade.')}
          >
            <Switch label={TEXT.system} checked={preferences.showSystemTab} change={() => toggle('showSystemTab')} />
          </Card>
          <Card
            title="Topgrade"
            description={
              topgrade.isPending
                ? t('Checking…')
                : topgrade.data
                  ? t('Installed')
                  : t('Not installed. The System tab offers to install it.')
            }
          />
          <Heading>{t('About')}</Heading>
          <Card title={t('WinOrchard updates')} description={updateDescription(appUpdate)}>
            <Button
              disabled={
                !appUpdate.enabled || busy || ['checking', 'downloading', 'installing'].includes(appUpdate.status)
              }
              onClick={appUpdate.ready ? appUpdate.install : appUpdate.download}
            >
              {appUpdate.ready ? TEXT.restart : TEXT.check}
            </Button>
          </Card>
          <Card title={TEXT.autoUpdate} description={t('Downloads quietly. You choose when to restart.')}>
            <Switch
              label={TEXT.autoUpdate}
              checked={preferences.checkAppUpdates}
              change={() => toggle('checkAppUpdates')}
            />
          </Card>
          <Card
            title={'WinOrchard ' + version}
            description={t('Settings, saved lists, and logs are kept in the data folder.')}
          >
            <Button onClick={openFolder}>{TEXT.folder}</Button>
          </Card>
          <Card
            title={TEXT.developer}
            description={t('Shows tools for testing WinOrchard, such as sample data, simulated runs and the log.')}
          >
            <Switch
              label={TEXT.developer}
              checked={preferences.developerMode}
              disabled={busy}
              change={toggleDeveloperMode}
            />
          </Card>
          {preferences.developerMode && (
            <Developer busy={busy} resetSettings={() => onChange({ ...DEFAULT_PREFERENCES, developerMode: true })} />
          )}
          {folderError && (
            <p role="alert" class="text-critical">
              {folderError}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

function packageLabel(key: string): string {
  try {
    return JSON.parse(key)[1] ?? key;
  } catch {
    return key;
  }
}

function updateDescription(update: Props['appUpdate']): string {
  if (!update.enabled) return t('App updates are available in installed release builds.');
  if (update.status === 'checking') return t('Checking for a newer WinOrchard…');
  if (update.status === 'downloading') return t('Downloading the update…');
  if (update.status === 'error') return t('The update did not complete. Try again.');
  if (update.ready) return t('The update is ready. Restart WinOrchard to install it.');
  if (update.status === 'current') return t('You have the latest version.');
  return t('Releases come from GitHub.');
}

function Heading({ children }: { children: ComponentChildren }) {
  return <h2 class="pt-4 pb-1 font-semibold first:pt-0">{children}</h2>;
}

function Card({ title, description, children }: { title: string; description: string; children?: ComponentChildren }) {
  return (
    <section class="flex min-h-16 items-center justify-between gap-4 rounded-card border border-line bg-card px-4 py-3">
      <div>
        <p>{title}</p>
        <p class="text-xs text-muted">{description}</p>
      </div>
      {children && <div class="shrink-0">{children}</div>}
    </section>
  );
}

type SwitchProps = { label: string; checked: boolean; change: () => void; disabled?: boolean };

function Switch({ label, checked, change, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={change}
      class={`flex h-5 w-10 items-center rounded-full border px-1 disabled:opacity-40 ${checked ? 'justify-end border-accent bg-accent text-on-accent' : 'border-control-line bg-control'}`}
    >
      <span class="size-3 rounded-full bg-current" />
    </button>
  );
}
