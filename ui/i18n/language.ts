/** Bundled UI translations and placeholder formatting. English doubles as the fallback. */
import simplified from './zh-CN.json' with { type: 'json' };
import traditional from './zh-TW.json' with { type: 'json' };

export type Language = 'en' | 'zh-CN' | 'zh-TW';

const catalogs: Record<Exclude<Language, 'en'>, Record<string, string>> = {
  'zh-CN': simplified,
  'zh-TW': traditional,
};
let language: Language = 'en';

export function setLanguage(next: Language): void {
  language = next;
}

export function t(english: string, ...values: Array<string | number>): string {
  const catalog = language === 'en' ? undefined : catalogs[language];
  const message = catalog && Object.prototype.hasOwnProperty.call(catalog, english) ? catalog[english] : english;
  return message.replace(/\{(\d+)\}/g, (placeholder, index: string) => {
    const value = values[Number(index)];
    return value === undefined ? placeholder : String(value);
  });
}

// Written by Rust (`blame` in src-tauri/src/winget/errors.rs) with the programs' names in it.
const IN_USE = /^The installer failed, and this app is in use by (.+)\. Close \1 and try again\.$/;
const IN_USE_TEXT = 'The installer failed, and this app is in use by {0}. Close {0} and try again.';

/** Preserve winget’s code, the installer’s exit code and any unrecognized diagnostic text. */
export function diagnosticText(message: string): string {
  const suffix = message.match(/ \(0x[\da-f]+(, exit code \d+)?\)$/i)?.[0];
  const text = suffix ? message.slice(0, -suffix.length) : message;
  const programs = text.match(IN_USE)?.[1];
  return (programs ? t(IN_USE_TEXT, programs) : t(text)) + (suffix ?? '');
}
