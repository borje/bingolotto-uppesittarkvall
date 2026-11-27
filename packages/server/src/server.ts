import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { normalizeRoomCode, type ClientMessage, type RoomState, type ServerMessage } from '@bingo/shared';
import { RoomError, RoomNotFoundError, RoomService } from './rooms';

export interface ServerOptions {
  port: number;
  dataDir: string;
  retentionDays: number;
  /** Directory with the built client; served with SPA fallback to index.html. */
  staticDir?: string;
}

export interface RunningServer {
  url: string;
  close(): Promise<void>;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const NOT_FOUND_CLOSE_CODE = 4404;
const PURGE_INTERVAL_MS = 60 * 60 * 1000;

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

function serveStatic(staticDir: string, req: IncomingMessage, res: ServerResponse): void {
  const root = resolve(staticDir);
  const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  let file = normalize(join(root, pathname));
  if (file !== root && !file.startsWith(root + sep)) {
    res.writeHead(400).end();
    return;
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
  if (!existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  const immutable = file.includes(`${sep}assets${sep}`);
  res.writeHead(200, {
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  createReadStream(file).pipe(res);
}

/** Apply one client message; returns what to broadcast to the room. Throws RoomError when rejected. */
function handle(rooms: RoomService, code: string, msg: ClientMessage): ServerMessage {
  switch (msg.type) {
    case 'call':
      return { type: 'game', game: rooms.callNumber(code, msg.game, msg.number).game };
    case 'uncall':
      return { type: 'game', game: rooms.uncallNumber(code, msg.game, msg.number).game };
    case 'setGame':
      return { type: 'game', game: rooms.setGame(code, msg.game).game };
    case 'resetCalled':
      return { type: 'game', game: rooms.resetCalled(code, msg.game).game };
    case 'upsertLotter':
      if (!Array.isArray(msg.lotter)) throw new RoomError('Ogiltigt meddelande');
      if (msg.replaces !== undefined && typeof msg.replaces !== 'string') throw new RoomError('Ogiltigt meddelande');
      return { type: 'state', room: rooms.upsertLotter(code, msg.lotter, msg.replaces) };
    case 'deleteLott':
      return { type: 'state', room: rooms.deleteLott(code, String(msg.serial)) };
    default:
      throw new RoomError('Okänt meddelande');
  }
}

export function startServer(opts: ServerOptions): Promise<RunningServer> {
  const rooms = new RoomService({ dataDir: opts.dataDir, retentionDays: opts.retentionDays });
  const members = new Map<string, Set<WebSocket>>();

  const http = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname === '/api/rooms' && req.method === 'POST') {
      sendJson(res, 201, { code: rooms.create().code });
      return;
    }
    const match = /^\/api\/rooms\/([^/]+)$/.exec(url.pathname);
    if (match && req.method === 'GET') {
      const room = rooms.get(match[1]!);
      sendJson(res, room ? 200 : 404, room ? { code: room.code } : { error: 'Rummet finns inte' });
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    if (opts.staticDir) serveStatic(opts.staticDir, req, res);
    else res.writeHead(404).end();
  });

  const wss = new WebSocketServer({ server: http, path: '/ws' });

  const send = (ws: WebSocket, msg: ServerMessage) => ws.send(JSON.stringify(msg));
  const broadcast = (code: string, msg: ServerMessage) => {
    for (const ws of members.get(code) ?? []) send(ws, msg);
  };

  wss.on('connection', (ws, req) => {
    const code = normalizeRoomCode(new URL(req.url ?? '/', 'http://x').searchParams.get('room') ?? '');
    const room: RoomState | undefined = rooms.get(code);
    if (!room) {
      send(ws, { type: 'error', message: new RoomNotFoundError(code).message });
      ws.close(NOT_FOUND_CLOSE_CODE, 'room not found');
      return;
    }
    const set = members.get(code) ?? new Set();
    members.set(code, set.add(ws));
    send(ws, { type: 'state', room });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data)) as ClientMessage;
        if (typeof msg !== 'object' || msg === null) throw new RoomError('Ogiltigt meddelande');
        broadcast(code, handle(rooms, code, msg));
      } catch (e) {
        if (e instanceof RoomError || e instanceof SyntaxError)
          send(ws, { type: 'error', message: e instanceof RoomError ? e.message : 'Ogiltigt meddelande' });
        else {
          console.error(e);
          send(ws, { type: 'error', message: 'Serverfel' });
        }
      }
    });
    ws.on('close', () => {
      set.delete(ws);
      if (set.size === 0) members.delete(code);
    });
  });

  const purge = () => {
    for (const code of rooms.purgeExpired()) {
      for (const ws of members.get(code) ?? []) ws.close(NOT_FOUND_CLOSE_CODE, 'room expired');
      members.delete(code);
    }
  };
  purge();
  const purgeTimer = setInterval(purge, PURGE_INTERVAL_MS);
  purgeTimer.unref();

  return new Promise((resolveStart) => {
    http.listen(opts.port, () => {
      const { port } = http.address() as AddressInfo;
      resolveStart({
        url: `http://localhost:${port}`,
        close: () =>
          new Promise<void>((done) => {
            clearInterval(purgeTimer);
            for (const ws of wss.clients) ws.terminate();
            wss.close();
            http.close(() => done());
          }),
      });
    });
  });
}
