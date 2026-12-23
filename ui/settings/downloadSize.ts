/** How much of WinOrchard's own update has arrived, for the title bar and Settings: "Downloading… 1.2 / 2.5 MB". */
import { t } from '../i18n/language.ts';

/** Counted like File Explorer does. */
const BYTES_PER_MB = 1024 * 1024;

/** `total` is 0 until the download starts, and stays 0 when the server doesn't say how large the file is. */
export interface DownloadSize {
  received: number;
  total: number;
}

export function downloadText({ received, total }: DownloadSize): string {
  if (total > 0) return t('Downloading… {0} / {1} MB', megabytes(received), megabytes(total));
  if (received > 0) return t('Downloading… {0} MB', megabytes(received));
  return t('Downloading…');
}

/** Whether the text would read the same, so the window is drawn again only for a new number. */
export function looksSame(one: DownloadSize, other: DownloadSize): boolean {
  return one.total === other.total && megabytes(one.received) === megabytes(other.received);
}

/** One decimal, always, so the text doesn't change width with every step. */
function megabytes(bytes: number): string {
  return (bytes / BYTES_PER_MB).toFixed(1);
}
