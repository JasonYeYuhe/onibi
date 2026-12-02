// Copies the ZXing reader .wasm into public/zxing so it is self-hosted and precached (offline-safe).
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('public/zxing', { recursive: true });
copyFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', 'public/zxing/zxing_reader.wasm');
console.log('copied zxing_reader.wasm -> public/zxing/');
