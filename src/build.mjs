// Puts the dashboard and its data into dist/, ready for any static web host.
import { cp, rm } from 'node:fs/promises';
import { DATA_DIR } from './config.mjs';

await rm('dist', { recursive: true, force: true });
await cp('site', 'dist', { recursive: true });
await cp(DATA_DIR, 'dist/data', { recursive: true });
console.log('Dashboard built in dist/');
