// 画面なしで AI だけのゲームを最後まで回して結果を表示する（バランス確認用）
// 使い方: npm run sim -- [seed] [人間の国(省略可)]
import { MAJOR_IDS } from '../shared/constants';
import { dayToIso } from '../shared/dates';
import type { CountryId } from '../shared/types';
import { divisionsOf, factoryTotals, victoryPointsOf } from '../server/src/game/helpers';
import { Room } from '../server/src/room';

const seed = Number(process.argv[2] ?? 1);
const human = (process.argv[3] as CountryId | undefined) ?? null;
// 環境変数 WG_IF=1 で IF世界線を使う
const ifRoutes = process.env.WG_IF === '1';
// 環境変数 WG_NOALLY=1 で同盟なし
const alliances = process.env.WG_NOALLY !== '1';
// 環境変数 WG_SD=1 でサドンデス
const suddenDeath = process.env.WG_SD === '1';
const room = new Room({ id: 'sim', humanCountries: human ? [human] : [], seed, ifRoutes, alliances, suddenDeath, llm: null });
room.start(false);
const t0 = Date.now();
let lastNews = 0;
while (!room.state.gameOver) {
  room.step();
  for (const n of room.state.news) {
    if (n.id <= lastNews) continue;
    lastNews = n.id;
    if (n.kind === 'statement' || n.kind === 'focus') continue;
    console.log(`${dayToIso(n.day)} ${n.text}`);
  }
}
const ms = Date.now() - t0;
console.log('\n==== 結果 ====');
for (const id of MAJOR_IDS) {
  const c = room.state.countries[id];
  const f = factoryTotals(room.state, id);
  console.log(
    `${c.name.padEnd(5, '　')} VP ${String(victoryPointsOf(room.state, id)).padStart(3)}  師団 ${String(divisionsOf(room.state, id).length).padStart(3)}  工場 民${f.civ}/軍${f.mil}  人的資源 ${Math.round(c.manpowerPool)}${c.capitulated ? '  (降伏)' : ''}`,
  );
}
console.log(`勝者: ${room.state.countries[room.state.gameOver!.winner].name} (${room.state.gameOver!.reason})  ${room.state.day + 1}日を ${ms}ms で計算`);
