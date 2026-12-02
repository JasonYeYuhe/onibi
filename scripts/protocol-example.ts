// Prints the worked example used in docs/protocol.md. Run: npx tsx scripts/protocol-example.ts
import { createMessage, encodeMessage, signedBytes, identityFromSeed, encodeBundle, splitFrames, frameToText, toHex, DOMAIN_PREFIX } from '../src/core';
import { kindLookup } from '../src/kinds/lookup';

const id = identityFromSeed(new Uint8Array(32).fill(7));
const m = createMessage(id, { kind: 'safe', createdAt: 1_800_000_000, expiresAt: 1_800_003_600, drill: true, name: 'Aki', place: 'Hotaru Hall', tag: null, payload: 'We are safe.' }, kindLookup);
const signed = signedBytes(m, kindLookup);
const wire = encodeMessage(m, kindLookup);
const bundle = encodeBundle({ entries: [{ hops: 0, message: m }] }, kindLookup);
const frame = splitFrames(bundle, Uint8Array.from([0xde, 0xad, 0xbe, 0xef]));
console.log('seed          ', toHex(new Uint8Array(32).fill(7)));
console.log('publicKey     ', toHex(id.publicKey));
console.log('domain prefix ', toHex(DOMAIN_PREFIX));
console.log('signed bytes  ', signed.length, toHex(signed));
console.log('id            ', m.id);
console.log('signature     ', toHex(m.signature));
console.log('wire message  ', wire.length, toHex(wire));
console.log('bundle        ', bundle.length, toHex(bundle));
console.log('frame count   ', frame.length, 'frame bytes', frame[0]!.length);
console.log('frame hex     ', toHex(frame[0]!));
console.log('frame text    ', frameToText(frame[0]!));
