# Core protocol — tasks

Each task ends with its tests green and `npm run typecheck && npm run lint && npm test` passing.

- [x] 1. `types.ts`, `bytes.ts` (hex, base45, CRC-32) with unit tests and a base45 round-trip property
- [ ] 2. `identity.ts` (seed → keys, address)
- [ ] 3. `kinds.ts` contract and `src/kinds/{safe,need,notice}.ts` plus the shared kind contract suite (P15)
- [ ] 4. `message.ts` create, encode, decode, verify (P8, P9)
- [x] 5. `store.ts` ingest, merge, prune, evict, settle (P1, P2, P3, P4, P13)
- [ ] 6. `bundle.ts` select, encode, decode (P5, P10)
- [x] 7. `framing.ts` split, text codec, reassembler (P6, P7, P11)
- [ ] 8. `seal.ts` (P12)
- [ ] 9. `docs/protocol.md` written from the implementation, byte layouts included
- [ ] 10. Log every counterexample that found a real bug in `docs/kiro-log.md`
