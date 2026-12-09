// デバッグ用：一定日数ごとに各国の状況を表示
import { COUNTRY_IDS } from '../shared/constants';
import { dayToIso } from '../shared/dates';
import { divisionsOf, enemiesOf } from '../server/src/game/helpers';
import { Room } from '../server/src/room';

const seed = Number(process.argv[2] ?? 1);
const every = Number(process.argv[3] ?? 60);
const until = Number(process.argv[4] ?? 1461);
const room = new Room({ id: 'dbg', humanCountries: [], seed, llm: null });
room.start(false);
let lastNews = 0;
while (!room.state.gameOver && room.state.day < until) {
  room.step();
  const s = room.state;
  for (const n of s.news) {
    if (n.id <= lastNews) continue;
    lastNews = n.id;
    if (n.kind === 'war' || n.kind === 'capitulation' || n.kind === 'capture' || n.kind === 'declaration') console.log(`  ${dayToIso(n.day)} ${n.text}`);
  }
  if (s.day % every === 0) {
    console.log(`== ${dayToIso(s.day)} 戦闘${s.battles.length}`);
    for (const id of COUNTRY_IDS) {
      const c = s.countries[id];
      if (c.capitulated) continue;
      const divs = divisionsOf(s, id);
      const fronts: Record<string, number> = {};
      for (const d of divs) fronts[d.front ?? '-'] = (fronts[d.front ?? '-'] ?? 0) + 1;
      const attacking = divs.filter((d) => d.attacking).length;
      const moving = divs.filter((d) => d.moveTo).length;
      const avgOrg = divs.length ? (divs.reduce((a, d) => a + d.org, 0) / divs.length).toFixed(1) : '-';
      const avgStr = divs.length ? (divs.reduce((a, d) => a + d.strength, 0) / divs.length).toFixed(0) : '-';
      console.log(`  ${id} div${divs.length} mp${Math.round(c.manpowerPool)} pq${c.productionQueue.length} cq${c.constructionQueue.length} war[${enemiesOf(s, id)}] off[${c.offensives}] fronts${JSON.stringify(fronts)} atk${attacking} mov${moving} org${avgOrg} str${avgStr} ratio${JSON.stringify(c.policy.productionRatio)}`);
    }
  }
}
