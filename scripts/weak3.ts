// 日本・イタリア・中国が弱い理由を見るための記録（AIだけの試合を回して、90日ごとの数字と出来事をJSONで出す）
// 使い方: npx tsx scripts/weak3.ts <seed> <出力ファイル>
import fs from 'node:fs';
import { MAJOR_IDS } from '../shared/constants';
import { dayToIso } from '../shared/dates';
import { divisionsOf, enemiesOf, factoryTotals, victoryPointsOf } from '../server/src/game/helpers';
import { Room } from '../server/src/room';

const seed = Number(process.argv[2] ?? 1);
const out = process.argv[3] ?? `/tmp/weak3-${seed}.json`;
const room = new Room({ id: 'sim', humanCountries: [], seed, ifRoutes: process.env.WG_IF === '1', alliances: process.env.WG_NOALLY !== '1', suddenDeath: false, llm: null });
room.start(false);
const snaps: any[] = [];
const events: string[] = [];
let lastNews = 0;
const WATCH = ['日本', 'イタリア', '中華民国'];
function snap() {
  const s = room.state;
  const row: any = { day: s.day, date: dayToIso(s.day), c: {} };
  for (const id of MAJOR_IDS) {
    const c = s.countries[id];
    const owned = Object.values(s.states).filter((x) => x.owner === id);
    const cores = Object.values(s.states).filter((x) => x.core === id);
    const f = factoryTotals(s, id);
    row.c[id] = {
      states: owned.length, coresHeld: cores.filter((x) => x.owner === id).length, cores: cores.length,
      civ: f.civ, mil: f.mil, div: divisionsOf(s, id).length, mp: Math.round(c.manpowerPool),
      dailyMp: Math.round(owned.reduce((a, x) => a + x.manpower, 0)),
      vp: victoryPointsOf(s, id), cap: !!c.capitulated, enemies: enemiesOf(s, id),
      focus: c.focusDone.length,
    };
  }
  snaps.push(row);
}
snap();
while (!room.state.gameOver) {
  room.step();
  for (const n of room.state.news) {
    if (n.id <= lastNews) continue;
    lastNews = n.id;
    if (n.kind === 'statement') continue;
    if (WATCH.some((w) => n.text.includes(w)) && /宣戦|降伏|開戦|同盟|方針|併合|停戦|首都/.test(n.text)) events.push(`${dayToIso(n.day)} [${n.kind}] ${n.text}`);
  }
  if (room.state.day % 30 === 0) snap();
}
snap();
fs.writeFileSync(out, JSON.stringify({ seed, winner: room.state.gameOver!.winner, snaps, events }, null, 1));
