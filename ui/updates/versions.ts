/**
 * How versions read on screen. winget says "Unknown" when Windows can't read an app's installed version
 * (the app didn't register one); the list keeps it short and the detail pane says why.
 */
import { t } from '../i18n/language';
const TEXT = {
  get unknownShort() {
    return t('Unknown');
  },
  get unknownLong() {
    return t("unknown (Windows can't read this app's version)");
  },
};

export function isUnknownVersion(version: string): boolean {
  return version.trim() === '' || version.trim().toLowerCase() === 'unknown';
}

export function versionText(version: string, long = false): string {
  if (!isUnknownVersion(version)) return version;
  return long ? TEXT.unknownLong : TEXT.unknownShort;
}
