// 地域の恵み：ヨーロッパ以外の地域を押さえたときの上乗せ
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ASIA_REGIONS, NO_REGION, REGION_BY_ID, REGIONS, regionShares, tierFor } from '../shared/regions';
import type { CountryId, GameState } from '../shared/types';
import { loadGameData } from '../server/src/data';
import { factoryTotals, victoryPointsOf } from '../server/src/game/helpers';
import { advance, clearDivisions, quietState } from './helpers';

/** core の国の州を、すべて to のものにする */
function give(state: GameState, core: CountryId, to: CountryId): void {
  for (const s of Object.values(state.states)) if (s.core === core) s.owner = to;
}

test('どの国も、地域のどれか1つか「地域なし（ヨーロッパ・ソ連）」のどちらかに入っている', () => {
  const seen = new Map<CountryId, string>();
  for (const r of REGIONS) for (const c of r.countries) {
    assert.ok(!seen.has(c), `${c} が2つの地域に入っている`);
    seen.set(c, r.id);
  }
  for (const c of NO_REGION) {
    assert.ok(!seen.has(c), `${c} が地域にも「地域なし」にも入っている`);
    seen.set(c, 'none');
  }
  for (const c of loadGameData().countries) assert.ok(seen.has(c.id), `${c.id}（${c.name}）がどこにも入っていない`);
  for (const c of seen.keys()) assert.ok(loadGameData().countries.some((x) => x.id === c), `${c} という国はない`);
});

test('始まったときは、どの国も地域の恵みを持っていない', () => {
  const state = quietState(1);
  clearDivisions(state);
  advance(state, 2);
  for (const c of Object.values(state.countries)) assert.equal(c.regions, undefined, `${c.id} が最初から恵みを持っている`);
});

test('段階は、少し下がるまで保つ', () => {
  assert.equal(tierFor(0.39, 0), 0);
  assert.equal(tierFor(0.4, 0), 1);
  assert.equal(tierFor(0.31, 1), 1);
  assert.equal(tierFor(0.29, 1), 0);
  assert.equal(tierFor(0.75, 1), 2);
  assert.equal(tierFor(0.66, 2), 2);
  assert.equal(tierFor(0.64, 2), 1);
});

test('自分のもともとの領土は支配率に数えない', () => {
  const state = quietState(1);
  const sh = regionShares(Object.values(state.states), 'USA');
  assert.equal(sh.northAmerica, undefined, 'アメリカは最初から北米を押さえていることになっている');
});

test('日本が中国を全部取ると東アジアを制覇し、工場・人的資源・勝利点が増える。失うと元に戻る', () => {
  const state = quietState(1);
  clearDivisions(state);
  const f0 = factoryTotals(state, 'JAP');
  const vp0 = victoryPointsOf(state, 'JAP');
  const mp0 = state.countries.JAP.modifiers.manpower;
  const chinaVp = Object.values(state.states)
    .filter((s) => s.core === 'CHI')
    .reduce((a, s) => a + s.victoryPoints, 0);
  const chinaFac = Object.values(state.states)
    .filter((s) => s.core === 'CHI')
    .reduce((a, s) => ({ civ: a.civ + s.civFactories, mil: a.mil + s.milFactories }), { civ: 0, mil: 0 });
  give(state, 'CHI', 'JAP');
  advance(state, 1);
  const b = REGION_BY_ID.eastAsia.bonus;
  assert.equal(state.countries.JAP.regions?.eastAsia, 2);
  const f1 = factoryTotals(state, 'JAP');
  assert.equal(f1.civ, f0.civ + chinaFac.civ + b.civ);
  assert.equal(f1.mil, f0.mil + chinaFac.mil + b.mil);
  assert.equal(victoryPointsOf(state, 'JAP'), vp0 + chinaVp + b.vp);
  assert.ok(Math.abs(state.countries.JAP.modifiers.manpower - (mp0 + (b.manpower ?? 0))) < 1e-9);
  assert.ok(state.news.some((n) => n.kind === 'region' && n.text.includes('東アジアを制覇')));
  assert.ok(state.chronicle.some((n) => n.kind === 'region'), '制覇が年表に残っていない');

  // 中国を返すと恵みもなくなり、割合も元に戻る
  give(state, 'CHI', 'CHI');
  advance(state, 1);
  assert.equal(state.countries.JAP.regions, undefined);
  assert.deepEqual(factoryTotals(state, 'JAP'), f0);
  assert.equal(victoryPointsOf(state, 'JAP'), vp0);
  assert.ok(Math.abs(state.countries.JAP.modifiers.manpower - mp0) < 1e-9);
});

test('半分の段階では恵みも半分で、勝利点は増えない', () => {
  const state = quietState(1);
  clearDivisions(state);
  const vp0 = victoryPointsOf(state, 'ITA');
  // 北アフリカのうち、エジプト・リビア・チュニジアだけ（支配率4〜7割）
  for (const c of ['EGY', 'LBY', 'TUN']) give(state, c, 'ITA');
  const share = regionShares(Object.values(state.states), 'ITA').northAfrica!.share;
  assert.ok(share >= 0.4 && share < 0.75, `支配率 ${share} が半分の段階にならない`);
  const f0 = factoryTotals(state, 'ITA');
  advance(state, 1);
  assert.equal(state.countries.ITA.regions?.northAfrica, 1);
  const f1 = factoryTotals(state, 'ITA');
  const b = REGION_BY_ID.northAfrica.bonus;
  assert.equal(f1.civ - f0.civ, Math.floor(b.civ / 2));
  assert.equal(f1.mil - f0.mil, Math.floor(b.mil / 2));
  const gained = Object.values(state.states)
    .filter((s) => ['EGY', 'LBY', 'TUN'].includes(s.core))
    .reduce((a, s) => a + s.victoryPoints, 0);
  assert.equal(victoryPointsOf(state, 'ITA'), vp0 + gained);
});

test('東・東南・南アジアをすべて制覇すると「アジアの盟主」で、さらに上乗せ', () => {
  const state = quietState(1);
  clearDivisions(state);
  const atk0 = state.countries.JAP.modifiers.attack;
  for (const r of ASIA_REGIONS) for (const c of REGION_BY_ID[r].countries) if (c !== 'JAP') give(state, c, 'JAP');
  advance(state, 1);
  for (const r of ASIA_REGIONS) assert.equal(state.countries.JAP.regions?.[r], 2);
  // 東南アジアの攻撃+5% と、アジアの盟主の攻撃+5%
  assert.ok(Math.abs(state.countries.JAP.modifiers.attack - (atk0 + 0.1)) < 1e-9);
  assert.ok(state.news.some((n) => n.text.includes('アジアの盟主」となった')));
});

test('ヨーロッパの国を取っても地域の恵みはない', () => {
  const state = quietState(1);
  clearDivisions(state);
  give(state, 'FRA', 'GER');
  give(state, 'POL', 'GER');
  advance(state, 1);
  assert.equal(state.countries.GER.regions, undefined);
});
