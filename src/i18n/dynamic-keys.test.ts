// t() falls back to English and then to the raw key, so a missing dynamic key would not fail anywhere else.
// Each list below is typed as a Record over the reason union, so adding a reason without adding it here fails the typecheck.
import { describe, expect, it } from 'vitest';
import type { KindleResult } from '../app/engine.types';
import type { PersistState } from '../ui/persistHint';
import type { CameraErrorCode } from '../transports/qr/camera';
import { catalogs } from './index';

type KindleFail = Extract<KindleResult, { ok: false }>['reason'];
const kindleFail: Record<KindleFail, true> = {
  empty: true,
  'too-long-bytes': true,
  'too-long-chars': true,
  'name-too-long': true,
  'place-too-long': true,
  kind: true,
  'sealed-not-allowed': true,
};
const persist: Record<PersistState, true> = { granted: true, denied: true, unsupported: true };
const catchNotice: Record<'bad-frame' | 'foreign', true> = { 'bad-frame': true, foreign: true };
const scannerErrors: Record<CameraErrorCode, true> = {
  'permission-denied': true,
  'no-camera': true,
  'insecure-context': true,
  unknown: true,
};
const ghostRoutes = ['landing', 'lantern', 'kindle', 'settings', 'about'];

const groups: [string, string[]][] = [
  ['kindle.fail', Object.keys(kindleFail)],
  ['lanterns.error', Object.keys(kindleFail)],
  ['settings.persist', Object.keys(persist)],
  ['catch.error', Object.keys(catchNotice)],
  ['scanner.error', Object.keys(scannerErrors)],
  ['ghost', ghostRoutes],
  ['route', ['landing', 'lantern', 'kindle', 'pass', 'catch', 'board', 'about', 'settings'].map((r) => `${r}.title`)],
  ['nav', ['landing', 'lantern', 'kindle', 'pass', 'catch', 'board', 'about', 'settings']],
  ['lanterns.ghost', ['load', 'pass', 'passB', 'running', 'done', 'doneSignal', 'board', 'failed', 'nothing']],
];

describe('dynamic i18n keys', () => {
  for (const [prefix, suffixes] of groups) {
    it(`${prefix}.* exists in both locales`, () => {
      for (const s of suffixes) {
        expect(catalogs.en[`${prefix}.${s}`], `en ${prefix}.${s}`).toBeTypeOf('string');
        expect(catalogs.ja[`${prefix}.${s}`], `ja ${prefix}.${s}`).toBeTypeOf('string');
      }
    });
  }
});
