// Adapter from the generated kind registry to the KindLookup interface core depends on.
import type { KindInfo, KindLookup } from '../core/kinds';
import { kindByCode, kindById } from './registry';
import type { KindDefinition } from './contract';

const info = (k: KindDefinition | undefined): KindInfo | undefined =>
  k && {
    id: k.id,
    code: k.code,
    priority: k.priority,
    maxLifetimeSeconds: k.maxLifetimeSeconds,
    allowSealed: k.allowSealed,
    validate: (f) => k.validate(f),
  };

export const kindLookup: KindLookup = {
  byId: (id) => info(kindById(id)),
  byCode: (code) => info(kindByCode(code)),
};
