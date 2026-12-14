// 距離で決まる移動日数・命令された行き先への進軍・攻撃に失敗したときの扱い
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE } from '../shared/constants';
import { applyCommand } from '../server/src/game/commands';
import { startWar } from '../server/src/game/diplomacy';
import { newContext } from '../server/src/game/events';
import { findEdge, legDays, neighbors } from '../server/src/game/graph';
import { advance, clearDivisions, landBorder, quietState, spawn } from './helpers';

test('陸の移動日数は距離で決まる（遠い隣の州ほど時間がかかる）', () => {
  const state = quietState();
  const land = state.edges.filter((e) => !e.sea && e.dist !== undefined);
  assert.ok(land.length > 100, '陸路に長さが入っていない');
  const sorted = [...land].sort((a, b) => a.dist! - b.dist!);
  const near = sorted[Math.floor(sorted.length * 0.1)];
  const far = sorted[Math.floor(sorted.length * 0.9)];
  assert.ok(legDays('infantry', far) > legDays('infantry', near) * 2);
  assert.ok(legDays('tank', far) < legDays('infantry', far), '戦車のほうが速い');
  assert.ok(legDays('infantry', sorted[0]) >= BALANCE.MIN_LEG_DAYS);
});

test('陸の攻撃に失敗しても元の命令は残り、手前で立て直してからもう一度攻める', () => {
  const state = quietState(2);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'FRA');
  const { from, to } = landBorder(state, 'GER', 'FRA');
  const [id] = spawn(state, 'GER', 'infantry', from);
  spawn(state, 'FRA', 'infantry', to, 5);
  advance(state, 1, [{ type: 'move', countryId: 'GER', divisionIds: [id], toStateId: to }]);
  let halted = false;
  let attacks = 0;
  let wasAttacking = false;
  for (let i = 0; i < 90 && state.divisions[id]; i++) {
    advance(state, 1);
    const d = state.divisions[id];
    if (!d) break;
    assert.equal(d.stateId, from, '攻撃中も、失敗したあとも、出発した州にいる');
    if (d.attacking && !wasAttacking) attacks++;
    wasAttacking = !!d.attacking;
    if (!d.attacking && !d.moveTo && d.haltedAt === to) {
      halted = true;
      assert.equal(d.goal, to, '命令された行き先が消えている');
    }
  }
  assert.ok(halted, '手前で止まった状態にならなかった');
  assert.ok(attacks >= 2, `立て直したあと、もう一度攻めていない（攻撃 ${attacks} 回）`);
});

test('海からの上陸に失敗すると、出発地に戻らず沖で待機する。帰るには海を渡る日数がかかる', () => {
  const state = quietState(3);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'ENG');
  const edge = findEdge(state, 'ham', 'nen');
  assert.ok(edge?.sea, 'ハンブルク—北イングランドの海上ルートがあるはず');
  const ger = spawn(state, 'GER', 'infantry', 'ham', 2);
  spawn(state, 'ENG', 'infantry', 'nen', 6);
  advance(state, 1, [{ type: 'move', countryId: 'GER', divisionIds: ger, toStateId: 'nen' }]);
  // 渡りきって戦い、跳ね返されるまで進める
  let waited = false;
  for (let i = 0; i < 60; i++) {
    advance(state, 1);
    const d = state.divisions[ger[0]];
    if (!d) break;
    if (d.afloat && !d.attacking && d.haltedAt === 'nen') {
      waited = true;
      break;
    }
  }
  assert.ok(waited, '沖で待機する状態にならなかった');
  const d = state.divisions[ger[0]];
  assert.equal(d.stateId, 'ham', '帰る先（出発地）は覚えている');
  assert.equal(state.states.nen.owner, 'ENG');

  // 沖にいる間は、出発地の守りに数えない
  const [raider] = spawn(state, 'ENG', 'infantry', 'nen');
  void raider;
  const strengthBefore = d.strength;
  advance(state, 1);
  assert.ok(state.divisions[ger[0]].strength < strengthBefore, '沖にいる間は少しずつ消耗する');

  // 出発地を指すと帰還が始まり、海上ルートの日数がかかる
  const days = legDays('infantry', edge!);
  assert.equal(applyCommand(state, newContext(), { type: 'move', countryId: 'GER', divisionIds: ger, toStateId: 'ham' }), null);
  assert.ok(state.divisions[ger[0]].returnLeft > 0);
  advance(state, Math.ceil(days) - 1);
  assert.equal(state.divisions[ger[0]].afloat, true, 'まだ帰り着いていない');
  advance(state, 2);
  const back = state.divisions[ger[0]];
  assert.equal(back.afloat, false);
  assert.equal(back.haltedAt, null);
  assert.equal(back.stateId, 'ham');
});

test('沖で待機している師団は、目標が空になればもう一度上陸して占領する', () => {
  const state = quietState(4);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'ENG');
  const ger = spawn(state, 'GER', 'infantry', 'ham', 2);
  const eng = spawn(state, 'ENG', 'infantry', 'nen', 6);
  advance(state, 1, [{ type: 'move', countryId: 'GER', divisionIds: ger, toStateId: 'nen' }]);
  for (let i = 0; i < 60; i++) {
    advance(state, 1);
    const d = state.divisions[ger[0]];
    if (d?.afloat && !d.attacking && d.haltedAt === 'nen') break;
  }
  assert.equal(state.divisions[ger[0]].afloat, true);
  // 守備隊がいなくなる
  for (const id of eng) delete state.divisions[id];
  advance(state, 3);
  assert.equal(state.states.nen.owner, 'GER', '空いた州に上陸していない');
  assert.equal(state.divisions[ger[0]].stateId, 'nen');
  assert.equal(state.divisions[ger[0]].afloat, false);
});

test('遠くの敵の州を指すと、途中の敵の州を順番に取りながら進む', () => {
  const state = quietState(5);
  startWar(state, newContext(), 'GER', 'POL');
  clearDivisions(state); // 道順だけを確かめる（開戦時の総動員の師団も消す）
  assert.equal(findEdge(state, 'ber', 'war'), undefined, 'ベルリンとワルシャワが隣でない地図で試す');
  const ids = spawn(state, 'GER', 'tank', 'ber', 2);
  assert.equal(applyCommand(state, newContext(), { type: 'move', countryId: 'GER', divisionIds: ids, toStateId: 'war' }), null);
  let passedPolish = 0;
  const seen = new Set<string>();
  for (let i = 0; i < 120 && state.states.war.owner !== 'GER'; i++) {
    advance(state, 1);
    const at = state.divisions[ids[0]]?.stateId;
    if (at && !seen.has(at)) {
      seen.add(at);
      if (state.states[at].core === 'POL') passedPolish++;
    }
  }
  assert.equal(state.states.war.owner, 'GER', 'ワルシャワまで進めていない');
  assert.ok(passedPolish >= 1, `ポーランドの州を順番に通っていない（${passedPolish}）`);
});

test('隣の敵の州を指したときは、遠回りせずまっすぐ攻める', () => {
  const state = quietState(6);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'FRA');
  const { from, to } = landBorder(state, 'GER', 'FRA');
  const [id] = spawn(state, 'GER', 'infantry', from);
  advance(state, 1, [{ type: 'move', countryId: 'GER', divisionIds: [id], toStateId: to }]);
  assert.equal(state.divisions[id].moveTo, to);
  void neighbors;
});

test('割り当てでラインを引くと、ラインの近くの国境にだけ置く。引かなければ国境全体', async () => {
  const { borderStates, lineBorder, planFronts } = await import('../server/src/game/fronts');
  const state = quietState();
  clearDivisions(state);
  const border = borderStates(state, 'GER', 'FRA');
  assert.ok(border.length >= 3);
  const one = border[0];
  const ids = spawn(state, 'GER', 'infantry', state.countries.GER.capital, 6);
  assert.equal(applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: ids, targetCountryId: 'FRA', line: [one] }), null);
  planFronts(state);
  const allowed = new Set(lineBorder(state, border, [one]));
  assert.ok(allowed.size < border.length, 'ラインで絞れていない');
  for (const id of ids) assert.ok(allowed.has(state.divisions[id].frontStateId!), 'ラインの外に置かれた');
  // ラインなしで割り当て直すと国境全体
  applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: ids, targetCountryId: 'FRA' });
  assert.equal(state.divisions[ids[0]].frontLine, undefined);
});

test('人間の国は、戦争前でも接している国（小国も）に割り当てられ、接していない国には割り当てられない', () => {
  const state = quietState();
  clearDivisions(state);
  const cap = state.countries.GER.capital;
  const ids = spawn(state, 'GER', 'infantry', cap, 2);
  // 戦争前の小国（接している）
  assert.equal(applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: ids, targetCountryId: 'POL' }), null);
  assert.equal(state.divisions[ids[0]].front, 'POL');
  assert.equal(applyCommand(state, newContext(), { type: 'setOffensive', countryId: 'GER', targetCountryId: 'POL', on: true }), null);
  // 接していない主要国には割り当ても攻勢もできない
  assert.match(applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: ids, targetCountryId: 'ITA' }) ?? '', /接していない/);
  assert.match(applyCommand(state, newContext(), { type: 'setOffensive', countryId: 'GER', targetCountryId: 'ITA', on: true }) ?? '', /接していない/);
  assert.equal(state.divisions[ids[0]].front, 'POL', '前の割り当てはそのまま');
  // AIの国は今までどおり（同盟国の国境も使う）
  state.countries.GER.controller = 'ai';
  assert.equal(applyCommand(state, newContext(), { type: 'assignFront', countryId: 'GER', divisionIds: ids, targetCountryId: 'ITA' }), null);
});
