import { resolve } from 'node:path';
import { startServer } from './server';

const port = Number(process.env.PORT ?? 8080);
const dataDir = resolve(process.env.DATA_DIR ?? './data');
const retentionDays = Number(process.env.RETENTION_DAYS ?? 30);
const staticDir = process.env.STATIC_DIR ? resolve(process.env.STATIC_DIR) : undefined;

const server = await startServer({ port, dataDir, retentionDays, staticDir });
console.log(`Bingolotto-servern lyssnar på ${server.url} (data: ${dataDir}, rum sparas ${retentionDays} dagar)`);

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => void server.close().then(() => process.exit(0)));
