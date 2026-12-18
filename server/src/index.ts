// サーバー入口：Express + Socket.io。ビルド済みクライアントも配信する1サービス構成
import './env'; // .env を最初に読む（他のモジュールより先）
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import type { ChatMessage, ClientToServer, Command, CountryId, CountryMeta, ServerToClient } from '../../shared/types';
import { MAJOR_IDS } from '../../shared/constants';
import { attachLlmCpu } from './llmcpu/attach';
import { readLlmCpuConfig, startupLine } from './llmcpu/config';
import type { LlmCpuController } from './llmcpu/controller';
import { badgeStats, initLlmClient, llmCpuStats } from './llmcpu/llmClient';
import { focusesOf, loadGameData, minorFocusScale } from './data';
import { KIND_WEIGHTS, MINOR_FLAVOR, MINOR_REGIONS } from './minorFlavor';
import { isPlayableId } from './game/helpers';
import { routeList, sanitizeFixedRoutes } from './ai/routes';
import { buildStaticData, buildView } from './game/view';
import { Match, newCode, normalizeCode, type Player } from './match';
import { Room } from './room';

const DEV = process.argv.includes('--dev');
const PORT = Number(process.env.PORT) || 3000;
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 30;
const IDLE_MS = 3 * 60 * 1000; // 誰もつながっていないルームを片付けるまでの時間
const LOBBY_GRACE_MS = 60 * 1000; // ロビーで切断した人を外すまでの時間（ゲーム中は外さない）
// LLM を呼ぶのは LLM CPU（server/src/llmcpu）だけ。キーを入れただけでは呼ばない（LLM_CPU_ENABLED が要る）
const llmCpu = readLlmCpuConfig();
initLlmClient(llmCpu);
/** ルームコード → その部屋の LLM CPU */
const llmCpus = new Map<string, LlmCpuController>();

type SocketData = { code?: string; playerId?: string; countryId?: CountryId };
type GameSocket = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

const app = express();
const server = http.createServer(app);
const io = new Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>(server, {
  maxHttpBufferSize: 64 * 1024,
  // 毎日送る状態は数百KBあるので縮めて送る（州と師団が多い。縮めると1/10ほどになる）
  perMessageDeflate: { threshold: 4096 },
});

// ---- ルーム管理 ----
const matches = new Map<string, Match>();
/** プレイヤーID → 今つながっているソケットID（1人1タブ） */
const playerSockets = new Map<string, string>();
/** 最後に誰かがつながっていた時刻（片付け用） */
const lastActive = new Map<string, number>();

app.get('/healthz', (_req, res) => {
  let players = 0;
  for (const m of matches.values()) players += m.connectedCount;
  res.json({ ok: true, rooms: matches.size, players, llm: badgeStats(), llmCpu: { enabled: llmCpu.enabled, reason: llmCpu.reason, ...llmCpuStats } });
});

/** 小国を選ぶ画面に出す、その国らしさ（地域・得意分野・方針の名前） */
function minorMeta(id: string, factories: number, divisions: number): Partial<CountryMeta> {
  const flavor = MINOR_FLAVOR[id];
  const names = focusesOf(id).map((f) => f.name);
  return {
    region: MINOR_REGIONS.find((r) => r.ids.includes(id))?.name ?? 'その他',
    kind: flavor ? KIND_WEIGHTS[flavor.kind].label : undefined,
    kindShort: flavor ? KIND_WEIGHTS[flavor.kind].short : undefined,
    focusScale: Math.round(minorFocusScale(factories, divisions, id) * 10) / 10,
    // その国らしい方針（要塞・精鋭・祖国防衛・兵器工場・総動員）
    focusNames: [3, 6, 7, 12, 14].map((i) => names[i]).filter(Boolean),
  };
}

function countryMeta(): CountryMeta[] {
  const data = loadGameData();
  const order = (id: string) => MAJOR_IDS.indexOf(id);
  // 主要国（決まった順）→ 小国（データの順）
  // 小国は、選ぶ画面の地域分けの順（欧州 → 中東・アジア → アフリカ → 中南米）
  const minorOrder = MINOR_REGIONS.flatMap((r) => r.ids);
  const rank = (c: { id: string; minor?: boolean }) => (c.minor ? 100 + Math.max(0, minorOrder.indexOf(c.id)) : order(c.id));
  return [...data.countries].sort((a, b) => rank(a) - rank(b)).map((c) => {
    const owned = data.states.filter((s) => s.owner === c.id);
    const capital = owned.find((s) => s.isCapital);
    const civ = owned.reduce((s, x) => s + x.civFactories, 0);
    const mil = owned.reduce((s, x) => s + x.milFactories, 0);
    return {
      id: c.id,
      name: c.name,
      color: c.color,
      textColor: c.textColor,
      summary: c.summary,
      civFactories: owned.reduce((s, x) => s + x.civFactories, 0),
      milFactories: owned.reduce((s, x) => s + x.milFactories, 0),
      divisions: c.divisions.reduce((s, d) => s + d.count, 0),
      minor: !!c.minor,
      capitalId: capital?.id ?? '',
      capital: capital?.name ?? '',
      states: owned.length,
      ...(c.minor ? minorMeta(c.id, civ + mil, c.divisions.reduce((s, d) => s + d.count, 0)) : {}),
    };
  });
}

const channel = (code: string) => `match:${code}`;

function socketsOf(code: string): GameSocket[] {
  const ids = io.sockets.adapter.rooms.get(channel(code));
  if (!ids) return [];
  const out: GameSocket[] = [];
  for (const sid of ids) {
    const s = io.sockets.sockets.get(sid) as GameSocket | undefined;
    if (s) out.push(s);
  }
  return out;
}

function broadcastState(room: Room): void {
  for (const s of socketsOf(room.id)) s.emit('state', buildView(room.state, s.data.countryId ?? null));
}

function broadcastMatch(match: Match): void {
  for (const s of socketsOf(match.code)) if (s.data.playerId) s.emit('match', match.view(s.data.playerId));
}

function noticeOthers(match: Match, exceptPlayerId: string, text: string): void {
  for (const s of socketsOf(match.code)) if (s.data.playerId !== exceptPlayerId) s.emit('notice', { text, kind: 'info' });
}

function newMatch(): Match {
  if (matches.size >= MAX_ROOMS) {
    // つながっている人が少なく、長く放置されたルームから片付ける
    const victim = [...matches.values()].sort(
      (a, b) => a.connectedCount - b.connectedCount || (lastActive.get(a.code) ?? 0) - (lastActive.get(b.code) ?? 0),
    )[0];
    if (victim) disposeMatch(victim.code, 'サーバーが混み合っているため、このルームは終了しました。');
  }
  const match = new Match(newCode((c) => matches.has(c)));
  matches.set(match.code, match);
  lastActive.set(match.code, Date.now());
  return match;
}

function makeRoom(match: Match, humanCountries: CountryId[]): Room {
  const room = new Room({
    id: match.code,
    humanCountries,
    ifRoutes: match.ifRoutes,
    fixedRoutes: match.fixedRoutes,
    alliances: match.alliances,
    suddenDeath: match.suddenDeath,
    llm: null,
    afterStaff: (r, events) => llmCpus.get(r.id)?.afterStaff(events),
    msPerDayOverride: process.env.MS_PER_DAY ? Number(process.env.MS_PER_DAY) : undefined,
    onUpdate: broadcastState,
    onRejected: (r, rejected) => {
      for (const s of socketsOf(r.id)) {
        for (const x of rejected) if (x.command.countryId === s.data.countryId) s.emit('commandRejected', x);
      }
    },
  });
  const cpu = attachLlmCpu(llmCpu, match, room, (r) => deliverChat(match, r));
  if (cpu) llmCpus.set(match.code, cpu);
  room.start();
  console.log(`[room] ${match.code} 開始 (人間: ${humanCountries.join(',')}) / ルーム数 ${matches.size}`);
  return room;
}

/** チャットを部屋の人に届ける（to が null なら全員） */
function deliverChat(match: Match, r: { msg: ChatMessage; to: string[] | null }): void {
  for (const s of socketsOf(match.code)) {
    if (s.data.playerId && (!r.to || r.to.includes(s.data.playerId))) s.emit('chat', r.msg);
  }
}

function disposeMatch(code: string, message?: string): void {
  const match = matches.get(code);
  if (!match) return;
  for (const s of socketsOf(code)) {
    if (message) s.emit('errorMessage', { message });
    detach(s);
  }
  for (const p of match.players) playerSockets.delete(p.id);
  match.room?.dispose();
  llmCpus.get(code)?.dispose();
  llmCpus.delete(code);
  matches.delete(code);
  lastActive.delete(code);
  console.log(`[room] ${code} 終了 / ルーム数 ${matches.size}`);
}

/** ソケットをプレイヤーの席につなぐ。同じ人が別のタブで開いていたら古いほうを外す */
function attach(socket: GameSocket, match: Match, player: Player): void {
  const oldId = playerSockets.get(player.id);
  if (oldId && oldId !== socket.id) {
    const old = io.sockets.sockets.get(oldId) as GameSocket | undefined;
    if (old) {
      old.emit('errorMessage', { message: '別のタブ（または端末）で同じ席を開いたため、こちらは切り離しました。', keepSave: true });
      detach(old);
    }
  }
  playerSockets.set(player.id, socket.id);
  socket.data.code = match.code;
  socket.data.playerId = player.id;
  socket.data.countryId = player.countryId ?? undefined;
  socket.join(channel(match.code));
  const wasConnected = player.connected;
  match.setConnected(player.id, true);
  lastActive.set(match.code, Date.now());

  socket.emit('session', { code: match.code, token: player.token, playerId: player.id });
  if (match.phase === 'playing' && match.room && player.countryId) {
    socket.emit('joined', { roomId: match.code, countryId: player.countryId, static: buildStaticData(match.room.state) });
    socket.emit('state', buildView(match.room.state, player.countryId));
  }
  socket.emit('chatHistory', match.chatHistory(player.id));
  broadcastMatch(match);
  if (!wasConnected) noticeOthers(match, player.id, `${player.name}さんが戻ってきました`);
}

function detach(socket: GameSocket): void {
  const { code, playerId } = socket.data;
  if (code) socket.leave(channel(code));
  if (playerId && playerSockets.get(playerId) === socket.id) playerSockets.delete(playerId);
  socket.data.code = undefined;
  socket.data.playerId = undefined;
  socket.data.countryId = undefined;
}

/** 自分からルームを抜ける（ゲーム中なら国は AI が引き継ぐ。最後の1人ならルームを終了） */
function leave(socket: GameSocket): void {
  const match = currentMatch(socket);
  const playerId = socket.data.playerId;
  detach(socket);
  if (!match || !playerId) return;
  const player = match.removePlayer(playerId);
  playerSockets.delete(playerId);
  if (match.empty) {
    disposeMatch(match.code);
    return;
  }
  if (player) {
    const handed = match.phase === 'playing' && player.countryId ? '（国はAIが引き継ぎます）' : '';
    noticeOthers(match, playerId, `${player.name}さんが退出しました${handed}`);
  }
  broadcastMatch(match);
}

function currentMatch(socket: GameSocket): Match | undefined {
  return socket.data.code ? matches.get(socket.data.code) : undefined;
}

function currentPlayer(socket: GameSocket): { match: Match; player: Player } | undefined {
  const match = currentMatch(socket);
  const player = match?.byId(socket.data.playerId);
  return match && player ? { match, player } : undefined;
}

function notice(socket: GameSocket, text: string): void {
  socket.emit('notice', { text, kind: 'error' });
}

// 片付け：ロビーで切断したままの人を外す・誰もいないルームを終える
setInterval(() => {
  const now = Date.now();
  for (const match of [...matches.values()]) {
    if (match.connectedCount > 0) lastActive.set(match.code, now);
    if (match.phase === 'lobby') {
      const gone = match.players.filter((p) => !p.connected && now - p.lastSeen > LOBBY_GRACE_MS);
      for (const p of gone) {
        match.removePlayer(p.id);
        playerSockets.delete(p.id);
      }
      if (gone.length && !match.empty) broadcastMatch(match);
    }
    if (match.empty || now - (lastActive.get(match.code) ?? 0) > IDLE_MS) disposeMatch(match.code);
  }
}, 15 * 1000).unref();

io.on('connection', (socket: GameSocket) => {
  socket.emit('welcome', { countries: countryMeta(), llmMode: llmCpu.enabled ? 'llm' : 'mock', routes: routeList() });

  // 1人で遊ぶ：自分だけのルームを作ってすぐ始める
  socket.on('startGame', (data) => {
    if (!data || !isPlayableId(data.countryId)) return;
    leave(socket);
    const match = newMatch();
    const player = match.addPlayer(data.name ?? '');
    if (typeof player === 'string') return notice(socket, player);
    match.pick(player.id, data.countryId);
    match.ifRoutes = data.ifRoutes !== false;
    match.fixedRoutes = match.ifRoutes ? sanitizeFixedRoutes(data.routes) : {};
    match.alliances = data.alliances !== false;
    match.suddenDeath = data.suddenDeath === true;
    match.start(player.id, (humans) => makeRoom(match, humans));
    attach(socket, match, player);
  });

  socket.on('createMatch', (data) => {
    leave(socket);
    const match = newMatch();
    const player = match.addPlayer(data?.name ?? '');
    if (typeof player === 'string') return notice(socket, player);
    attach(socket, match, player);
    console.log(`[room] ${match.code} ロビー作成 / ルーム数 ${matches.size}`);
  });

  socket.on('joinMatch', (data) => {
    const code = normalizeCode(data?.code);
    const match = matches.get(code);
    if (!match) return notice(socket, `ルーム「${code || '（空）'}」が見つかりません`);
    if (socket.data.code === code) return; // もう入っている
    const player = match.addPlayer(data?.name ?? '');
    if (typeof player === 'string') return notice(socket, player);
    leave(socket);
    attach(socket, match, player);
    noticeOthers(match, player.id, `${player.name}さんが参加しました`);
  });

  socket.on('pickCountry', (data) => {
    const cur = currentPlayer(socket);
    if (!cur || !data) return;
    const id = data.countryId === null ? null : isPlayableId(data.countryId) ? data.countryId : undefined;
    if (id === undefined) return;
    const err = cur.match.pick(cur.player.id, id);
    if (err) return notice(socket, err);
    broadcastMatch(cur.match);
  });

  socket.on('setMatchOption', (data) => {
    const cur = currentPlayer(socket);
    if (!cur || !data) return;
    const err = cur.match.setOption(cur.player.id, data);
    if (err) return notice(socket, err);
    broadcastMatch(cur.match);
  });

  socket.on('startMatch', () => {
    const cur = currentPlayer(socket);
    if (!cur) return;
    const { match } = cur;
    const before = new Set(match.players.map((p) => p.id));
    const err = match.start(cur.player.id, (humans) => makeRoom(match, humans));
    if (err) return notice(socket, err);
    // 国を選ばずに切断していた人は外れている
    for (const id of before) if (!match.byId(id)) playerSockets.delete(id);
    for (const s of socketsOf(match.code)) {
      const p = match.byId(s.data.playerId);
      if (!p || !p.countryId || !match.room) {
        s.emit('errorMessage', { message: 'ゲームが始まりました（国を選んでいなかったため参加できませんでした）。' });
        detach(s);
        continue;
      }
      s.data.countryId = p.countryId;
      s.emit('joined', { roomId: match.code, countryId: p.countryId, static: buildStaticData(match.room.state) });
      s.emit('state', buildView(match.room.state, p.countryId));
    }
    broadcastMatch(match);
  });

  socket.on('resumeGame', (data) => {
    const match = matches.get(normalizeCode(data?.code));
    const player = match?.byToken(data?.token);
    if (!match || !player) {
      socket.emit('errorMessage', { message: '前のゲームは見つかりませんでした。' });
      return;
    }
    if (socket.data.playerId !== player.id) leave(socket);
    attach(socket, match, player);
  });

  socket.on('leaveGame', () => leave(socket));

  socket.on('command', (cmd: Command) => {
    const match = currentMatch(socket);
    if (!match?.room || match.phase !== 'playing' || !cmd || typeof cmd !== 'object') return;
    // 自分の国の命令だけ受け付ける（中身の検証は tick でサーバーが行う）
    if (!socket.data.countryId || cmd.countryId !== socket.data.countryId) {
      socket.emit('commandRejected', { command: cmd, reason: '他国の命令は出せません' });
      return;
    }
    if (match.room.state.countries[socket.data.countryId].controller !== 'human') return;
    match.room.enqueue(cmd);
  });

  const control = (fn: (room: Room) => void) => {
    const cur = currentPlayer(socket);
    if (!cur?.match.room) return;
    if (!cur.match.canControl(cur.player.id)) {
      const host = cur.match.byId(cur.match.hostId ?? undefined);
      return notice(socket, `速度と一時停止はホスト（${host?.name ?? '?'}さん）が操作します`);
    }
    fn(cur.match.room);
  };

  socket.on('setSpeed', (data) => {
    if (data && typeof data.seconds === 'number') control((room) => room.setSpeed(data.seconds));
  });

  socket.on('setPaused', (data) => {
    if (data) control((room) => room.setPaused(!!data.paused));
  });

  socket.on('chat', (data) => {
    const cur = currentPlayer(socket);
    if (!cur || !data || typeof data !== 'object') return;
    const r = cur.match.postChat(cur.player.id, data.channel, data.text);
    if (typeof r === 'string') return notice(socket, r);
    lastActive.set(cur.match.code, Date.now());
    deliverChat(cur.match, r);
    // 人間の書き込みだけを LLM CPU に渡す（CPU同士の会話は連鎖させない）
    llmCpus.get(cur.match.code)?.onHumanChat(r.msg);
  });

  socket.on('disconnect', () => {
    const cur = currentPlayer(socket);
    if (!cur || playerSockets.get(cur.player.id) !== socket.id) return;
    playerSockets.delete(cur.player.id);
    cur.match.setConnected(cur.player.id, false);
    lastActive.set(cur.match.code, Date.now());
    noticeOthers(cur.match, cur.player.id, `${cur.player.name}さんの接続が切れました`);
    broadcastMatch(cur.match);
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
  console.log(startupLine(llmCpu));
});
