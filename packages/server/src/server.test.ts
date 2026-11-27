import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { ClientMessage, ServerMessage } from '@bingo/shared';
import { simpleLott } from '@bingo/shared/fixtures';
import { startServer, type RunningServer } from './server';

let dir: string;
let server: RunningServer;
const sockets: WebSocket[] = [];

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bingo-server-'));
  server = await startServer({ port: 0, dataDir: dir, retentionDays: 30 });
});
afterEach(async () => {
  for (const s of sockets.splice(0)) s.close();
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

interface TestClient {
  next(): Promise<ServerMessage>;
  send(msg: ClientMessage): void;
  closed: Promise<number>;
}

/** Connect a real WebSocket client and queue everything it receives. */
async function connect(code: string): Promise<TestClient> {
  const ws = new WebSocket(`${server.url.replace('http', 'ws')}/ws?room=${code}`);
  sockets.push(ws);
  const queue: ServerMessage[] = [];
  const waiters: ((m: ServerMessage) => void)[] = [];
  ws.on('message', (data) => {
    const msg = JSON.parse(String(data)) as ServerMessage;
    const waiter = waiters.shift();
    if (waiter) waiter(msg);
    else queue.push(msg);
  });
  const closed = new Promise<number>((resolve) => ws.on('close', (c) => resolve(c)));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return {
    next: () => {
      const queued = queue.shift();
      return queued ? Promise.resolve(queued) : new Promise((resolve) => waiters.push(resolve));
    },
    send: (msg) => ws.send(JSON.stringify(msg)),
    closed,
  };
}

async function createRoom(): Promise<string> {
  const res = await fetch(`${server.url}/api/rooms`, { method: 'POST' });
  expect(res.status).toBe(201);
  return ((await res.json()) as { code: string }).code;
}

describe('HTTP API', () => {
  it('creates a room and reports whether a room exists', async () => {
    const code = await createRoom();
    expect((await fetch(`${server.url}/api/rooms/${code}`)).status).toBe(200);
    expect((await fetch(`${server.url}/api/rooms/NOSUCH`)).status).toBe(404);
  });
});

describe('WebSocket room', () => {
  it('sends the full room state on connect', async () => {
    const code = await createRoom();
    const a = await connect(code);
    expect(await a.next()).toEqual({
      type: 'state',
      room: { code, game: { currentGame: 1, called: { 1: [], 2: [], 3: [], 4: [], 5: [] } }, lotter: [] },
    });
  });

  it('broadcasts a called number to every client in the room', async () => {
    const code = await createRoom();
    const a = await connect(code);
    const b = await connect(code);
    await a.next();
    await b.next();
    a.send({ type: 'call', game: 1, number: 52 });
    for (const client of [a, b])
      expect(await client.next()).toEqual({ type: 'game', game: expect.objectContaining({ called: expect.objectContaining({ 1: [52] }) }) });
  });

  it('does not leak updates to other rooms', async () => {
    const a = await connect(await createRoom());
    const other = await connect(await createRoom());
    await a.next();
    await other.next();
    a.send({ type: 'call', game: 1, number: 52 });
    await a.next();
    other.send({ type: 'setGame', game: 2 });
    expect(await other.next()).toMatchObject({ type: 'game', game: { currentGame: 2, called: { 1: [] } } });
  });

  it('sends a rejected request back to the sender only', async () => {
    const code = await createRoom();
    const a = await connect(code);
    const b = await connect(code);
    await a.next();
    await b.next();
    a.send({ type: 'call', game: 1, number: 99 });
    expect(await a.next()).toEqual({ type: 'error', message: 'Numret måste vara 1–75' });
    b.send({ type: 'call', game: 1, number: 5 });
    expect(await b.next()).toMatchObject({ type: 'game' }); // b got no error first
  });

  it('broadcasts a reset of called numbers to every client in the room', async () => {
    const code = await createRoom();
    const a = await connect(code);
    const b = await connect(code);
    await a.next();
    await b.next();
    a.send({ type: 'call', game: 1, number: 52 });
    await a.next();
    await b.next();
    b.send({ type: 'resetCalled', game: 1 });
    for (const client of [a, b])
      expect(await client.next()).toMatchObject({ type: 'game', game: { called: { 1: [] } } });
  });

  it('broadcasts the full state when lotter change', async () => {
    const code = await createRoom();
    const a = await connect(code);
    const b = await connect(code);
    await a.next();
    await b.next();
    a.send({ type: 'upsertLotter', lotter: [simpleLott('A', { owner: 'Anna' })] });
    const msg = await b.next();
    expect(msg.type === 'state' && msg.room.lotter.map((l) => l.serial)).toEqual(['A']);
  });

  it('gives a late joiner everything called so far', async () => {
    const code = await createRoom();
    const a = await connect(code);
    await a.next();
    a.send({ type: 'call', game: 1, number: 7 });
    await a.next();
    const late = await connect(code);
    expect(await late.next()).toMatchObject({ type: 'state', room: { game: { called: { 1: [7] } } } });
  });

  it('answers garbage with an error instead of crashing', async () => {
    const code = await createRoom();
    const a = await connect(code);
    await a.next();
    a.send('nonsense' as never);
    expect(await a.next()).toMatchObject({ type: 'error' });
  });

  it('closes the connection with an error for an unknown room', async () => {
    const a = await connect('NOSUCH');
    expect(await a.next()).toEqual({ type: 'error', message: 'Rummet NOSUCH finns inte' });
    expect(await a.closed).toBe(4404);
  });
});

import { mkdirSync, writeFileSync } from 'node:fs';

describe('static client', () => {
  it('serves files, falls back to index.html for app routes, and refuses paths outside the client dir', async () => {
    const staticDir = join(dir, 'client');
    mkdirSync(join(staticDir, 'assets'), { recursive: true });
    writeFileSync(join(staticDir, 'index.html'), '<h1>app</h1>');
    writeFileSync(join(staticDir, 'assets', 'app.js'), 'console.log(1)');
    writeFileSync(join(dir, 'secret.txt'), 'secret');
    const s = await startServer({ port: 0, dataDir: join(dir, 'data'), retentionDays: 30, staticDir });
    try {
      const js = await fetch(`${s.url}/assets/app.js`);
      expect(js.headers.get('content-type')).toContain('javascript');
      expect(await js.text()).toBe('console.log(1)');
      expect(await (await fetch(`${s.url}/r/ABC123`)).text()).toBe('<h1>app</h1>');
      expect(await (await fetch(`${s.url}/..%2fsecret.txt`)).text()).not.toBe('secret');
    } finally {
      await s.close();
    }
  });
});
