// 補給と包囲
import assert from 'node:assert/strict';
import test from 'node:test';
import { BALANCE, DIVISION_STATS } from '../shared/constants';
import { attackPower } from '../server/src/game/combat';
import { neighbors } from '../server/src/game/graph';
import { suppliedStates } from '../server/src/game/supply';
import { advance, clearDivisions, quietState, spawn } from './helpers';

/** フランスの内陸の州（ドイツ領にも海上ルートにも接していない）を1つ探す */
function inlandFrench(state: ReturnType<typeof quietState>): string {
  for (const s of Object.values(state.states)) {
    if (s.owner !== 'FRA' || s.isCapital) continue;
    const ns = neighbors(state, s.id);
    if (ns.length >= 3 && ns.every((n) => !n.edge.sea && state.states[n.id].owner === 'FRA')) return s.id;
  }
  throw new Error('内陸の州がありません');
}

test('開始時はすべての州・すべての師団に補給が届いている', () => {
  const state = quietState();
  const supplied = suppliedStates(state);
  const cut = Object.values(state.states).filter((s) => !supplied.has(s.id));
  assert.deepEqual(cut.map((s) => s.id), []);
  advance(state, 2);
  assert.equal(Object.values(state.divisions).filter((d) => d.unsupplied > 0).length, 0);
  // 首都は必ず拠点。本国から離れた土地にも拠点がある（アメリカならアラスカ・ハワイなど）
  for (const c of Object.values(state.countries)) assert.ok(state.supplyBases[c.id].includes(c.capital), c.id);
  assert.ok(state.supplyBases.USA.length > 3);
});

test('味方の州づたいに拠点とつながっていない師団は補給が切れ、弱って、やがて消える', () => {
  const state = quietState();
  clearDivisions(state);
  state.wars.push({ a: 'GER', b: 'FRA', since: 0 });
  const pocket = inlandFrench(state);
  state.states[pocket].owner = 'GER'; // 敵の領土のまんなかに孤立した州
  const [id] = spawn(state, 'GER', 'infantry', pocket);
  const d = state.divisions[id];
  const full = attackPower(state, d);

  advance(state, 1);
  assert.equal(d.unsupplied, 1);
  assert.equal(attackPower(state, d), full, '猶予の間は弱らない');
  d.org = 10;
  advance(state, BALANCE.SUPPLY_GRACE_DAYS - 1);
  assert.equal(d.org, 10, '補給切れの間は組織力が回復しない');

  advance(state, 2);
  assert.ok(d.unsupplied > BALANCE.SUPPLY_GRACE_DAYS);
  assert.ok(d.org < 10, '猶予を過ぎると組織力が減る');
  assert.ok(Math.abs(attackPower(state, d) - full * BALANCE.UNSUPPLIED_POWER) < 1e-9, '攻撃力が落ちる');
  assert.equal(d.strength, 100);

  advance(state, BALANCE.SUPPLY_STARVE_DAYS);
  assert.ok(state.divisions[id].strength < 100, '長引くと消耗する');
  advance(state, 60);
  assert.equal(state.divisions[id], undefined, '最後は消える');
});

test('道がつながり直すと、すぐに補給が戻る', () => {
  const state = quietState();
  clearDivisions(state);
  state.wars.push({ a: 'GER', b: 'FRA', since: 0 });
  const pocket = inlandFrench(state);
  state.states[pocket].owner = 'GER';
  const [id] = spawn(state, 'GER', 'infantry', pocket);
  advance(state, 6);
  assert.ok(state.divisions[id].unsupplied >= 6);
  // 孤立した州からドイツ本国まで、フランスの州をたどって全部ドイツ領にする
  const prev = new Map<string, string | null>([[pocket, null]]);
  const queue = [pocket];
  let hit: string | null = null;
  while (queue.length && !hit) {
    const cur = queue.shift()!;
    for (const n of neighbors(state, cur)) {
      if (prev.has(n.id) || n.edge.sea) continue;
      prev.set(n.id, cur);
      if (state.states[n.id].core === 'GER') {
        hit = cur;
        break;
      }
      if (state.states[n.id].owner === 'FRA') queue.push(n.id);
    }
  }
  assert.ok(hit, 'ドイツまでの道がある');
  for (let s: string | null = hit; s; s = prev.get(s) ?? null) state.states[s].owner = 'GER';
  advance(state, 1);
  assert.equal(state.divisions[id].unsupplied, 0);
  const org = state.divisions[id].org;
  advance(state, 1);
  assert.ok(state.divisions[id].org > org || org === DIVISION_STATS.infantry.maxOrg, '回復が再開する');
});

test('海上ルートでつながっていれば補給は届く（港から海ごしに）', () => {
  const state = quietState();
  clearDivisions(state);
  state.wars.push({ a: 'GER', b: 'ENG', since: 0 });
  // ドイツの州から海上ルートで行けるイギリスの州を、上陸して取ったことにする
  let landing: string | null = null;
  for (const s of Object.values(state.states)) {
    if (s.owner !== 'ENG') continue;
    if (neighbors(state, s.id).some((n) => n.edge.sea && state.states[n.id].owner === 'GER')) landing = s.id;
  }
  assert.ok(landing, 'ドイツから海で行けるイギリスの州がある');
  state.states[landing!].owner = 'GER';
  const [id] = spawn(state, 'GER', 'infantry', landing!);
  advance(state, 3);
  assert.equal(state.divisions[id].unsupplied, 0);
});

test('本国から切り離された飛び地でも、その土地の拠点があれば補給は届く', () => {
  const state = quietState();
  clearDivisions(state);
  const honolulu = Object.values(state.states).find((s) => s.name === 'ホノルル')!;
  assert.equal(honolulu.owner, 'USA');
  assert.ok(state.supplyBases.USA.includes(honolulu.id));
  // アメリカ本土をまるごと他国領にしても、ハワイの師団は困らない
  const cap = state.states[state.countries.USA.capital];
  for (const s of Object.values(state.states)) {
    if (s.owner === 'USA' && Math.abs(s.x - cap.x) < 900 && Math.abs(s.y - cap.y) < 400 && !s.isCapital) s.owner = 'FRA';
  }
  const [id] = spawn(state, 'USA', 'infantry', honolulu.id);
  advance(state, 3);
  assert.equal(state.divisions[id].unsupplied, 0);
});

test('包囲が続くとニュースになる', () => {
  const state = quietState();
  clearDivisions(state);
  state.wars.push({ a: 'GER', b: 'FRA', since: 0 });
  const pocket = inlandFrench(state);
  state.states[pocket].owner = 'GER';
  spawn(state, 'GER', 'infantry', pocket, BALANCE.POCKET_NEWS_MIN);
  advance(state, BALANCE.SUPPLY_GRACE_DAYS);
  assert.ok(!state.news.some((n) => n.text.includes('包囲された')), '猶予の間は知らせない');
  advance(state, 1);
  assert.ok(state.news.some((n) => n.text.includes('包囲された') && n.countries.includes('GER')));
});
