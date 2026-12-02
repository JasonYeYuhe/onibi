import { useSyncExternalStore } from 'react';
import { getLocale, subscribeLocale, type Locale } from '../i18n';

/** Re-renders the caller when the locale changes; call `t()` as usual afterwards. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale);
}
