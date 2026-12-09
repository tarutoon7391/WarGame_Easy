// サーバー入口：Express + Socket.io。ビルド済みクライアントも配信する1サービス構成
import './env'; // .env を最初に読む（他のモジュールより先）
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import type { ClientToServer, Command, CountryId, CountryMeta, ServerToClient } from '../../shared/types';
import { llmConfigFromEnv, llmStats, verifyApiKey } from './ai/llm';
import { loadGameData } from './data';
import { isCountryId } from './game/helpers';
import { buildStaticData, buildView } from './game/view';
import { Room } from './room';

const DEV = process.argv.includes('--dev');
const PORT = Number(process.env.PORT) || 3000;
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 30;
const IDLE_MS = 3 * 60 * 1000; // 誰もいないルームを片付けるまでの時間
const llm = llmConfigFromEnv();

type SocketData = { roomId?: string; countryId?: CountryId };
type GameSocket = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

const app = express();
const server = http.createServer(app);
const io = new Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>(server, {
  maxHttpBufferSize: 64 * 1024,
});

app.get('/healthz', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, llm: llmStats });
});

// ---- ルーム管理（Phase 1 はプレイヤーごとに1ルーム） ----
const rooms = new Map<string, { room: Room; token: string; countryId: CountryId }>();

function countryMeta(): CountryMeta[] {
  const data = loadGameData();
  return data.countries.map((c) => {
    const owned = data.states.filter((s) => s.owner === c.id);
    return {
      id: c.id,
      name: c.name,
      color: c.color,
      textColor: c.textColor,
      summary: c.summary,
      civFactories: owned.reduce((s, x) => s + x.civFactories, 0),
      milFactories: owned.reduce((s, x) => s + x.milFactories, 0),
      divisions: c.divisions.reduce((s, d) => s + d.count, 0),
    };
  });
}

function broadcast(room: Room): void {
  const sockets = io.sockets.adapter.rooms.get(`room:${room.id}`);
  if (!sockets) return;
  for (const sid of sockets) {
    const s = io.sockets.sockets.get(sid) as GameSocket | undefined;
    if (!s) continue;
    s.emit('state', buildView(room.state, s.data.countryId ?? null));
  }
}

function createRoom(countryId: CountryId): { room: Room; token: string } {
  if (rooms.size >= MAX_ROOMS) {
    // 一番長く放置されたルームを片付ける
    const oldest = [...rooms.values()].sort((a, b) => a.room.lastSeen - b.room.lastSeen)[0];
    if (oldest) disposeRoom(oldest.room.id);
  }
  const id = crypto.randomBytes(4).toString('hex');
  const token = crypto.randomBytes(16).toString('hex');
  const room = new Room({
    id,
    humanCountries: [countryId],
    llm: llmStats.disabled ? null : llm,
    msPerDayOverride: process.env.MS_PER_DAY ? Number(process.env.MS_PER_DAY) : undefined,
    onUpdate: broadcast,
    onRejected: (r, rejected) => {
      const sockets = io.sockets.adapter.rooms.get(`room:${r.id}`);
      if (!sockets) return;
      for (const sid of sockets) {
        const s = io.sockets.sockets.get(sid) as GameSocket | undefined;
        if (!s) continue;
        for (const x of rejected) if (x.command.countryId === s.data.countryId) s.emit('commandRejected', x);
      }
    },
  });
  rooms.set(id, { room, token, countryId });
  room.start();
  console.log(`[room] ${id} 開始 (${countryId}) / ルーム数 ${rooms.size}`);
  return { room, token };
}

function disposeRoom(id: string): void {
  const entry = rooms.get(id);
  if (!entry) return;
  entry.room.dispose();
  rooms.delete(id);
  console.log(`[room] ${id} 終了 / ルーム数 ${rooms.size}`);
}

function joinRoom(socket: GameSocket, roomId: string, token: string, countryId: CountryId): void {
  leaveCurrent(socket, false);
  const entry = rooms.get(roomId)!;
  socket.data.roomId = roomId;
  socket.data.countryId = countryId;
  socket.join(`room:${roomId}`);
  entry.room.lastSeen = Date.now();
  socket.emit('joined', { roomId, token, countryId, static: buildStaticData(entry.room.state) });
  socket.emit('state', buildView(entry.room.state, countryId));
}

function leaveCurrent(socket: GameSocket, dispose: boolean): void {
  const id = socket.data.roomId;
  if (!id) return;
  socket.leave(`room:${id}`);
  socket.data.roomId = undefined;
  socket.data.countryId = undefined;
  if (dispose) disposeRoom(id);
}

setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of rooms) {
    const members = io.sockets.adapter.rooms.get(`room:${id}`)?.size ?? 0;
    if (members > 0) entry.room.lastSeen = now;
    else if (now - entry.room.lastSeen > IDLE_MS) disposeRoom(id);
  }
}, 30 * 1000).unref();

io.on('connection', (socket: GameSocket) => {
  socket.emit('welcome', { countries: countryMeta(), llmMode: llm && !llmStats.disabled ? 'llm' : 'mock' });

  socket.on('startGame', (data) => {
    if (!data || !isCountryId(data.countryId)) return;
    // 前のゲームは片付ける（Phase 1 は1人1ゲーム）
    leaveCurrent(socket, true);
    const { room, token } = createRoom(data.countryId);
    joinRoom(socket, room.id, token, data.countryId);
  });

  socket.on('resumeGame', (data) => {
    const entry = data && typeof data.roomId === 'string' ? rooms.get(data.roomId) : undefined;
    if (!entry || entry.token !== data.token) {
      socket.emit('errorMessage', { message: '前のゲームは見つかりませんでした。' });
      return;
    }
    joinRoom(socket, entry.room.id, entry.token, entry.countryId);
  });

  socket.on('leaveGame', () => leaveCurrent(socket, true));

  socket.on('command', (cmd: Command) => {
    const entry = socket.data.roomId ? rooms.get(socket.data.roomId) : undefined;
    if (!entry || !cmd || typeof cmd !== 'object') return;
    // 自分の国の命令だけ受け付ける（中身の検証は tick でサーバーが行う）
    if (cmd.countryId !== socket.data.countryId) {
      socket.emit('commandRejected', { command: cmd, reason: '他国の命令は出せません' });
      return;
    }
    entry.room.lastSeen = Date.now();
    entry.room.enqueue(cmd);
  });

  socket.on('setSpeed', (data) => {
    const entry = socket.data.roomId ? rooms.get(socket.data.roomId) : undefined;
    if (entry && data && typeof data.seconds === 'number') entry.room.setSpeed(data.seconds);
  });

  socket.on('setPaused', (data) => {
    const entry = socket.data.roomId ? rooms.get(socket.data.roomId) : undefined;
    if (entry && data) entry.room.setPaused(!!data.paused);
  });

  socket.on('disconnect', () => {
    const entry = socket.data.roomId ? rooms.get(socket.data.roomId) : undefined;
    if (entry) entry.room.lastSeen = Date.now();
  });
});

// ---- クライアント配信 ----
async function setupClient(): Promise<void> {
  const root = path.resolve(process.cwd(), 'client');
  if (DEV) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root,
      configFile: path.resolve(process.cwd(), 'vite.config.ts'),
      server: { middlewareMode: true, hmr: { server } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    return;
  }
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    console.warn('client/dist がありません。先に npm run build を実行してください。');
  }
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

await setupClient();
server.listen(PORT, () => {
  console.log(`WarGame_Easy サーバー起動: http://localhost:${PORT} ${DEV ? '(開発モード)' : ''}`);
  console.log(llm ? `作戦部: LLM (${llm.model}, effort=${llm.effort ?? '指定なし'})` : '作戦部: モックLLM（ANTHROPIC_API_KEY なし）');
  void verifyApiKey();
});
