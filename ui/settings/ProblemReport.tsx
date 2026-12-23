/**
 * "Report a problem": the versions and recent problems (`problem_report.rs`) in a text the person can read and change.
 * Nothing leaves the PC until they paste it into the GitHub issue themselves.
 */
import { openUrl } from '@tauri-apps/plugin-opener';
import { useEffect, useRef, useState } from 'preact/hooks';
import { commands } from '../bindings';
import { Button } from '../components/Button';
import { t } from '../i18n/language';
import { REPOSITORY_URL } from '../project';

const TEXT = {
  get title() {
    return t('Report a problem');
  },
  get preparing() {
    return t('Getting ready…');
  },
  get hint() {
    return t('Say what happened and remove anything private, then paste it into the GitHub issue. Issues are public.');
  },
  get copy() {
    return t('Copy and open GitHub');
  },
  get copyFailed() {
    return t("Couldn't copy. Press Ctrl+C, then open GitHub.");
  },
  get github() {
    return t('Open GitHub');
  },
  get close() {
    return t('Close');
  },
};

export function ProblemReport({ onClose }: { onClose: () => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [copyFailed, setCopyFailed] = useState(false);

  useEffect(() => {
    let open = true;
    void commands.writeProblemReport().then((result) => {
      if (!open) return;
      if (result.status === 'ok') setText(result.data);
      else setError(result.error);
    });
    return () => {
      open = false;
    };
  }, []);

  useEffect(() => {
    if (text === null || !field.current) return;
    // The cursor goes under the first heading, "What happened".
    const start = text.indexOf('\n') + 2;
    field.current.focus();
    field.current.setSelectionRange(start, start);
    field.current.scrollTop = 0;
  }, [text === null]);

  const openIssue = () => void openUrl(`${REPOSITORY_URL}/issues/new`);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text ?? '');
    } catch {
      setCopyFailed(true);
      field.current?.select();
      return;
    }
    openIssue();
  }

  return (
    <section aria-label={TEXT.title} class="space-y-3 rounded-card border border-line bg-card p-4">
      <p class="text-xs text-muted">{TEXT.hint}</p>
      <textarea
        ref={field}
        aria-label={TEXT.title}
        aria-busy={text === null && error === ''}
        readOnly={text === null}
        value={text ?? (error || TEXT.preparing)}
        onInput={(event) => setText(event.currentTarget.value)}
        spellcheck={false}
        class="block h-64 w-full resize-none rounded-control border border-control-line bg-window p-2 font-mono text-xs"
      />
      {copyFailed && (
        <p role="alert" class="text-xs text-caution">
          {TEXT.copyFailed}
        </p>
      )}
      <div class="flex justify-end gap-2">
        <Button onClick={onClose}>{TEXT.close}</Button>
        {copyFailed ? (
          <Button variant="accent" onClick={openIssue}>
            {TEXT.github}
          </Button>
        ) : (
          <Button variant="accent" disabled={text === null} onClick={copy}>
            {TEXT.copy}
          </Button>
        )}
      </div>
    </section>
  );
}
