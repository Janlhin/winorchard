/** Bundled UI translation and placeholder formatting. English doubles as the fallback. */
import chinese from './zh-CN.json' with { type: 'json' };

export type Language = 'en' | 'zh-CN';

const catalog: Record<string, string> = chinese;
let language: Language = 'en';

export function setLanguage(next: Language): void {
  language = next;
}

export function t(english: string, ...values: Array<string | number>): string {
  const message =
    language === 'zh-CN' && Object.prototype.hasOwnProperty.call(catalog, english) ? catalog[english] : english;
  return message.replace(/\{(\d+)\}/g, (placeholder, index: string) => {
    const value = values[Number(index)];
    return value === undefined ? placeholder : String(value);
  });
}

/** Preserve winget’s code, the installer’s exit code and any unrecognized diagnostic text. */
export function diagnosticText(message: string): string {
  const suffix = message.match(/ \(0x[\da-f]+(, exit code \d+)?\)$/i)?.[0];
  return suffix ? t(message.slice(0, -suffix.length)) + suffix : t(message);
}
