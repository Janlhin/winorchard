/** Locale changes, placeholders, and English fallback. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { diagnosticText, setLanguage, t } from '../../ui/i18n/language.ts';

test('language selection changes known copy and keeps unmatched text', () => {
  setLanguage('en');
  assert.equal(t('Settings'), 'Settings');
  try {
    setLanguage('zh-CN');
    assert.match(t('Settings'), /[\u3400-\u9fff]/);
    assert.equal(t('A raw winget diagnostic'), 'A raw winget diagnostic');
    assert.match(diagnosticText('The installer was cancelled. (0x800704C7)'), /^[\u3400-\u9fff].*\(0x800704C7\)$/);
    assert.match(t('Install {0}', '7-Zip'), /7-Zip/);
    assert.doesNotMatch(t('Install {0}', '7-Zip'), /\{0\}/);
  } finally {
    setLanguage('en');
  }
});

test("the installer's own exit code stays behind a translated message", () => {
  setLanguage('zh-CN');
  assert.equal(
    diagnosticText('The installer reported an error. (0x8A150049, exit code 1603)'),
    `${t('The installer reported an error.')} (0x8A150049, exit code 1603)`,
  );
  setLanguage('en');
});
