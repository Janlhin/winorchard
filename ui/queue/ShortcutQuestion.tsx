/** Asked before an install when Settings > "Ask for each app" is on: which shortcuts may the app add? */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Shortcuts } from '../bindings';
import { Button } from '../components/Button';
import { Switch } from '../components/Switch';
import { t } from '../i18n/language';

type Props = { appName: string; suggested: Shortcuts; onInstall: (choice: Shortcuts) => void; onCancel: () => void };

export function ShortcutQuestion({ appName, suggested, onInstall, onCancel }: Props) {
  const [choice, setChoice] = useState(suggested);
  const group = useRef<HTMLDivElement>(null);

  // It takes the place of the Install button, which had the keyboard's focus.
  useEffect(() => group.current?.querySelector('button')?.focus(), []);

  return (
    <div
      ref={group}
      role="group"
      aria-label={t('Shortcuts for {0}', appName)}
      class="motion-rise mt-6 max-w-100 space-y-3 rounded-card border border-line bg-card p-4"
    >
      <h2 class="font-semibold">{t('Add shortcuts')}</h2>
      <Choice
        label={t('Desktop')}
        checked={choice.desktop}
        change={() => setChoice({ ...choice, desktop: !choice.desktop })}
      />
      <Choice
        label={t('Start menu')}
        checked={choice.startMenu}
        change={() => setChoice({ ...choice, startMenu: !choice.startMenu })}
      />
      <div class="flex justify-end gap-2">
        <Button onClick={onCancel}>{t('Cancel')}</Button>
        <Button variant="accent" label={t('Install {0}', appName)} onClick={() => onInstall(choice)}>
          {t('Install')}
        </Button>
      </div>
    </div>
  );
}

function Choice({ label, checked, change }: { label: string; checked: boolean; change: () => void }) {
  return (
    <div class="flex items-center justify-between gap-4">
      <span>{label}</span>
      <Switch label={label} checked={checked} change={change} />
    </div>
  );
}
