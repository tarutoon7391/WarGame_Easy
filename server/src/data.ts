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
  /** true = 小国（プレイ不可） */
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
  cache = { states: map.states, edges: map.edges, countries, focuses, wars: cj.wars ?? [] };
  return cache;
}

let focusIndex: Map<string, Focus> | null = null;
export function getFocus(id: string): Focus | undefined {
  if (!focusIndex) focusIndex = new Map(loadGameData().focuses.map((f) => [f.id, f]));
  return focusIndex.get(id);
}

export function focusesOf(country: CountryId): Focus[] {
  return loadGameData().focuses.filter((f) => f.country === country);
}
