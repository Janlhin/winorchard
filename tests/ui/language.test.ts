/** Locale changes, placeholders, and English fallback. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { diagnosticText, setLanguage, t } from '../../ui/i18n/language.ts';

test('language selection changes known copy and keeps unmatched text', () => {
  setLanguage('en');
  assert.equal(t('Settings'), 'Settings');
  try {
    for (const locale of ['zh-CN', 'zh-TW'] as const) {
      setLanguage(locale);
      assert.match(t('Settings'), /[\u3400-\u9fff]/);
      assert.equal(t('A raw winget diagnostic'), 'A raw winget diagnostic');
      assert.match(diagnosticText('The installer was cancelled. (0x800704C7)'), /^[\u3400-\u9fff].*\(0x800704C7\)$/);
      assert.match(t('Install {0}', '7-Zip'), /7-Zip/);
      assert.doesNotMatch(t('Install {0}', '7-Zip'), /\{0\}/);
    }
    setLanguage('zh-CN');
    assert.equal(t('Settings'), '设置');
    setLanguage('zh-TW');
    assert.equal(t('Settings'), '設定');
  } finally {
    setLanguage('en');
  }
});

test("the installer's own exit code stays behind a translated message", () => {
  for (const locale of ['zh-CN', 'zh-TW'] as const) {
    setLanguage(locale);
    assert.equal(
      diagnosticText('The installer reported an error. (0x8A150049, exit code 1603)'),
      `${t('The installer reported an error.')} (0x8A150049, exit code 1603)`,
    );
  }
  setLanguage('en');
});

test('the programs to close are named in every language', () => {
  const message =
    'The installer failed, and this app is in use by Chat, Notes. Close Chat, Notes and try again. (0x8A150006, exit code 6)';
  assert.equal(diagnosticText(message), message);
  for (const locale of ['zh-CN', 'zh-TW'] as const) {
    setLanguage(locale);
    assert.match(
      diagnosticText(message),
      /^[\u3400-\u9fff].* Chat, Notes .* Chat, Notes .*[\u3400-\u9fff]。 \(0x8A150006, exit code 6\)$/,
      locale,
    );
  }
  setLanguage('en');
});
