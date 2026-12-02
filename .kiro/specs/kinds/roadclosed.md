---
id: roadclosed
code: 10
priority: 40
maxLifetimeHours: 48
allowSealed: false
bodyRequired: true
icon: M12 2 1 21h22L12 2Zm1 14h-2v-2h2v2Zm0-4h-2V8h2v4Z
en.label: Road closed
en.hint: Tell others a road is blocked and where.
ja.label: 通行止め
ja.hint: 通れない道と場所を知らせます。
---
# Kind spec: Road closed

Volunteers and drivers carry messages between shelters. A blocked road is the one piece of public information that changes their route. A good message names the road, the place it is blocked and what blocks it ("Route 45 at Kesen bridge: collapsed, use the hill road"). It is public, short-lived (48 hours) and never sealed.

Added through the kind kit on 2026-12-03: this file is the only thing a contributor writes; the scaffold script generates `src/kinds/roadclosed.ts` and regenerates the registry.
