import { describe, expect, it } from 'vitest';
import en from './en.json';
import ja from './ja.json';
import { detectLocale, initLocale, setLocale, t, type Locale, type LocaleStorage } from './index';

function memStorage(initial: string | null = null): LocaleStorage & { value: string | null } {
  const s = {
    value: initial,
    get: () => s.value,
    set: (l: Locale) => {
      s.value = l;
    },
  };
  return s;
}

describe('catalogs', () => {
  it('have identical keys', () => {
    expect(Object.keys(ja).sort()).toEqual(Object.keys(en).sort());
  });
  it('have no empty values and the same placeholders', () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const k of Object.keys(en) as (keyof typeof en)[]) {
      expect(en[k].length).toBeGreaterThan(0);
      expect(ja[k].length).toBeGreaterThan(0);
      expect(ph(ja[k])).toEqual(ph(en[k]));
    }
  });
});

describe('merged catalogues (root and ns/)', () => {
  it('have no empty values and the same placeholders in both locales', async () => {
    const { catalogs } = await import('./index');
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const [k, v] of Object.entries(catalogs.en)) {
      const ja = catalogs.ja[k] ?? '';
      expect(v.length, k).toBeGreaterThan(0);
      expect(ja.length, k).toBeGreaterThan(0);
      expect(ph(ja), k).toEqual(ph(v));
    }
  });
});

describe('namespace catalogues', () => {
  it('pair up and have identical keys, with no key defined twice', async () => {
    const { namespaceFiles, catalogs } = await import('./index');
    const names = (m: Record<string, unknown>) => Object.keys(m).map((k) => k.replace(/\.(en|ja)\.json$/, '')).sort();
    expect(names(namespaceFiles.ja)).toEqual(names(namespaceFiles.en));
    const sorted = (o: Record<string, string>) => Object.keys(o).sort();
    expect(sorted(catalogs.ja)).toEqual(sorted(catalogs.en));
    const all = Object.values(namespaceFiles.en).flatMap((p) => Object.keys(p)).concat(Object.keys(en));
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('t()', () => {
  it('translates per locale and fills variables', () => {
    expect(t('flame.label', { percent: 40 }, 'en')).toBe('Flame, 40 percent');
    expect(t('flame.label', { percent: 40 }, 'ja')).toBe('火、40パーセント');
  });
  it('leaves unknown placeholders and returns the key when missing', () => {
    expect(t('flame.label', {}, 'en')).toBe('Flame, {percent} percent');
    expect(t('nope' as never, undefined, 'en')).toBe('nope');
  });
});

describe('locale choice', () => {
  it('uses navigator language by default and the stored choice when present', () => {
    expect(detectLocale(memStorage(), 'ja-JP')).toBe('ja');
    expect(detectLocale(memStorage(), 'fr')).toBe('en');
    expect(detectLocale(memStorage('en'), 'ja-JP')).toBe('en');
    expect(detectLocale(memStorage('xx'), 'ja')).toBe('ja');
  });
  it('setLocale persists through the injected adapter', () => {
    const s = memStorage();
    expect(initLocale(s, 'en')).toBe('en');
    setLocale('ja');
    expect(s.value).toBe('ja');
    expect(t('nav.pass')).toBe('渡す');
    setLocale('en');
  });
});
