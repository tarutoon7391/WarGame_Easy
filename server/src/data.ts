// server/data/*.json を読み込む
import fs from 'node:fs';
import path from 'node:path';
import { MAP_WIDTH } from '../../shared/constants';
import type { CountryId, DivisionType, Edge, Focus, State } from '../../shared/types';

export type CountryData = {
  id: CountryId;
  name: string;
  color: string;
  textColor: string;
  summary: string;
  /** true = 小国（AIの小国として動く。人間も選べる） */
  minor?: boolean;
  /** 粘り強い国：主要国でも、小国と同じく総動員・首都移転・祖国防衛の防御上乗せがある（中華民国） */
  resilient?: boolean;
  manpowerPool: number;
  divisions: { type: DivisionType; stateId: string; count: number }[];
};

export type GameData = {
  states: State[];
  edges: Edge[];
  countries: CountryData[];
  focuses: Focus[];
  /** 1936年1月1日にすでに始まっている戦争 */
  wars: [CountryId, CountryId][];
};

function findDataDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'server/data'),
    path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../data'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'map.json'))) return dir;
  }
  throw new Error('server/data が見つかりません');
}

let cache: GameData | null = null;

export function loadGameData(): GameData {
  if (cache) return cache;
  const dir = findDataDir();
  const read = (name: string) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  const map = read('map.json') as { states: State[]; edges: Edge[] };
  const cj = read('countries.json') as { countries: CountryData[]; wars?: [CountryId, CountryId][] };
  const countries = cj.countries;
  const focuses = (read('focuses.json') as { focuses: Focus[] }).focuses;
  // 陸路の長さ（州の中心どうしの距離）。移動日数はこれを師団の速さで割って決める
  const pos = new Map(map.states.map((s) => [s.id, s]));
  for (const e of map.edges) {
    if (e.sea) continue;
    const a = pos.get(e.a);
    const b = pos.get(e.b);
    if (!a || !b) continue;
    const dx = Math.abs(a.x - b.x);
    e.dist = Math.round(Math.hypot(Math.min(dx, MAP_WIDTH - dx), a.y - b.y) * 10) / 10;
  }
  for (const c of countries) if (c.minor) focuses.push(...minorFocuses(c.id));
  cache = { states: map.states, edges: map.edges, countries, focuses, wars: cj.wars ?? [] };
  return cache;
}

/**
 * 小国の国家方針（どの小国も同じ形の8個）。人間が小国を選んだときに使う。AIの小国は方針を取らない
 */
function minorFocuses(c: CountryId): Focus[] {
  const id = (k: string) => `${c.toLowerCase()}_m_${k}`;
  const f = (k: string, name: string, description: string, x: number, y: number, requires: string[], effects: Focus['effects']): Focus => ({
    id: id(k),
    country: c,
    name,
    description,
    x,
    y,
    requires: requires.map(id),
    effects,
  });
  return [
    f('army', '国軍の再建', '古い軍を立て直す。軍需工場+1', 0, 0, [], { milFactories: 1 }),
    f('industry', '国内産業の育成', '国の産業を育てる。民需工場+1、工場枠+2', 2, 0, [], { civFactories: 1, factorySlots: 2 }),
    f('conscript', '国民皆兵', '国民すべてで国を守る。人的資源+20%', 0, 1, ['army'], { manpowerPct: 0.2 }),
    f('fort', '国境の要塞化', '国境に陣地を築く。防御+10%', 1, 1, ['army'], { defensePct: 0.1 }),
    f('capital', '外国資本の誘致', '外国の資本で工場を建てる。民需工場+1、建設力+15%', 2, 1, ['industry'], { civFactories: 1, constructionPct: 0.15 }),
    f('elite', '精鋭部隊の育成', '少数でも強い軍をつくる。師団の攻撃+10%', 0, 2, ['conscript'], { attackPct: 0.1 }),
    f('defense', '祖国防衛', '最後の一兵まで戦う。防御+10%、人的資源+20000', 1, 2, ['fort'], { defensePct: 0.1, manpowerFlat: 20000 }),
    f('arms', '軍需産業の育成', '自分で武器をつくる。軍需工場+1、生産力+10%', 2, 2, ['capital'], { milFactories: 1, productionPct: 0.1 }),
  ];
}

let focusIndex: Map<string, Focus> | null = null;
export function getFocus(id: string): Focus | undefined {
  if (!focusIndex) focusIndex = new Map(loadGameData().focuses.map((f) => [f.id, f]));
  return focusIndex.get(id);
}

export function focusesOf(country: CountryId): Focus[] {
  return loadGameData().focuses.filter((f) => f.country === country);
}
