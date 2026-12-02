import en from './en.json';
import ja from './ja.json';

export type Locale = 'en' | 'ja';
/** Core catalogue plus any `ns/<area>.en.json` and `ns/<area>.ja.json` pairs (one pair per feature area,
 * so parallel work never edits the same file). Keys must be unique across files. */
export type MessageKey = string;
export const LOCALES: readonly Locale[] = ['en', 'ja'];

const merge = (base: Record<string, string>, parts: Record<string, Record<string, string>>) =>
  Object.assign({}, base, ...Object.values(parts)) as Record<string, string>;
const enParts = import.meta.glob<Record<string, string>>('./ns/*.en.json', { eager: true, import: 'default' });
const jaParts = import.meta.glob<Record<string, string>>('./ns/*.ja.json', { eager: true, import: 'default' });

export const catalogs: Record<Locale, Record<string, string>> = { en: merge(en, enParts), ja: merge(ja, jaParts) };
export const namespaceFiles = { en: enParts, ja: jaParts };

/** Where the chosen locale is remembered. Injected so tests and IndexedDB can supply their own. */
export interface LocaleStorage {
  get(): string | null;
  set(locale: Locale): void;
}

const KEY = 'onibi.locale';

export const localStorageAdapter: LocaleStorage = {
  get: () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  set: (l) => {
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* private mode: the choice lasts for this session only */
    }
  },
};

export function isLocale(v: unknown): v is Locale {
  return v === 'en' || v === 'ja';
}

/** Stored choice wins; otherwise the browser language; otherwise English. */
export function detectLocale(storage: LocaleStorage, navLanguage: string | undefined): Locale {
  const stored = storage.get();
  if (isLocale(stored)) return stored;
  return navLanguage?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

let current: Locale = 'en';
const listeners = new Set<() => void>();
let storageRef: LocaleStorage | null = null;

export function initLocale(
  storage: LocaleStorage = localStorageAdapter,
  navLanguage: string | undefined = typeof navigator === 'undefined' ? undefined : navigator.language,
): Locale {
  storageRef = storage;
  current = detectLocale(storage, navLanguage);
  return current;
}

export function getLocale(): Locale {
  return current;
}

export function setLocale(locale: Locale): void {
  current = locale;
  storageRef?.set(locale);
  listeners.forEach((l) => l());
}

export function subscribeLocale(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export type Vars = Record<string, string | number>;

/** Translate a key. `{name}` placeholders are filled from vars; a missing key returns the key. */
export function t(key: MessageKey, vars?: Vars, locale: Locale = current): string {
  const raw = catalogs[locale][key] ?? catalogs.en[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}
