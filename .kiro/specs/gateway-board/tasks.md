# Gateway and board — tasks

- [x] 1. `BoardStore` interface + in-memory store + store contract test suite (shared by every implementation)
- [x] 2. Handlers: bundle, board, pull, with limits, caps and read-only switch (G1 to G6 as tests)
- [x] 3. Vercel adapters in `api/`, `vercel.json`, headers (no-store on API, CSP)
- [x] 4. Durable store spike (Vercel Blob); park and record if a human step is needed
- [ ] 5. Board screen: place list, passphrase lookup, local decrypt, reply
- [ ] 6. Client sync (upload on online, pull replies) in the app
- [ ] 7. Deploy and verify on the live URL
