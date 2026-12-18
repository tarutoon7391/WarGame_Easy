// 同盟国以外の国の情報を隠す（画面に送る見え方だけ。AI の判断には関わらない）
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { intelLevel, intelRange } from '../shared/intel';
import { divisionsOf, factoryTotals } from '../server/src/game/helpers';
import { buildView, intelOf, intelOfAll } from '../server/src/game/view';
import { clearDivisions, landBorder, quietState, spawn } from './helpers';

test('5段階の目安：区切りの数ちょうどは下の段階、範囲は段階どうしでつながる', () => {
  assert.equal(intelLevel('divisions', 0), 1);
  assert.equal(intelLevel('divisions', 3), 1);
  assert.equal(intelLevel('divisions', 4), 2);
  assert.equal(intelLevel('divisions', 81), 5);
  assert.equal(intelLevel('divisions', 10000), 5);
  for (const lv of [2, 3, 4, 5] as const) {
    assert.equal(intelRange('civ', lv).min, intelRange('civ', (lv - 1) as 1 | 2 | 3 | 4).max! + 1);
  }
  assert.equal(intelRange('manpower', 5).max, null);
});

test('同盟国以外の国：人的資源・生産・州の工場は送らず、目安だけ送る', () => {
  const state = quietState();
  const v = buildView(state, 'GER');
  assert.ok(!('GER' in v.intel), '自国は隠さない');
  assert.deepEqual(v.intel.ENG, intelOf(state, 'ENG'));
  assert.equal(v.countries.ENG.manpowerPool, 0);
  assert.deepEqual(v.countries.ENG.productionQueue, []);
  assert.deepEqual(v.countries.ENG.policy.warTargets, []);
  assert.equal(v.countries.GER.manpowerPool, state.countries.GER.manpowerPool);
  assert.equal(v.states.lon.civFactories, 0);
  assert.equal(v.states.ber.civFactories, state.states.ber.civFactories);
  // 送ったものを書き換えても、サーバーの状態はそのまま
  assert.ok(state.countries.ENG.manpowerPool > 0);
  assert.ok(state.states.lon.civFactories > 0);
});

test('同盟国の数字はそのまま見える', () => {
  const state = quietState();
  state.factions.push({ id: 'f1', name: '枢軸', members: ['GER', 'ITA'] });
  state.countries.GER.faction = 'f1';
  state.countries.ITA.faction = 'f1';
  const v = buildView(state, 'GER');
  assert.ok(!('ITA' in v.intel));
  assert.equal(v.countries.ITA.manpowerPool, state.countries.ITA.manpowerPool);
  assert.equal(v.states[state.countries.ITA.capital].civFactories, state.states[state.countries.ITA.capital].civFactories);
});

test('地図の師団：陸で接している州の相手の師団だけ見え、遠くの国の師団は見えない', () => {
  const state = quietState();
  clearDivisions(state);
  const { to } = landBorder(state, 'GER', 'FRA');
  const near = spawn(state, 'FRA', 'infantry', to);
  const far = spawn(state, 'USA', 'infantry', 'was');
  const mine = spawn(state, 'GER', 'infantry', 'ber');
  const v = buildView(state, 'GER');
  assert.ok(v.divisions[near[0]], '国境の向こうの師団は見える');
  assert.ok(!v.divisions[far[0]], '接していない国の師団は見えない');
  assert.ok(v.divisions[mine[0]]);
});

test('上陸：攻める側は上陸して攻め込むまで守りが見えず、攻められる側からは近づく部隊が見える', () => {
  const state = quietState();
  clearDivisions(state);
  const guard = spawn(state, 'ENG', 'infantry', 'lon');
  const [inv] = spawn(state, 'GER', 'infantry', 'ber');
  const d = state.divisions[inv];
  // 海を渡っている途中
  d.moveTo = 'lon';
  d.moveDaysLeft = 3;
  d.moveDaysTotal = 5;
  assert.ok(!buildView(state, 'GER').divisions[guard[0]], '上陸前は守りが見えない');
  assert.ok(buildView(state, 'ENG').divisions[inv], '上陸される側からは近づく部隊が見える');
  // 上陸して攻め込んだ
  d.moveTo = null;
  d.moveDaysLeft = 0;
  d.attacking = 'lon';
  d.attackBySea = true;
  d.afloat = true;
  assert.ok(buildView(state, 'GER').divisions[guard[0]], '上陸したら守りが見える');
  assert.ok(buildView(state, 'ENG').divisions[inv]);
  // 上陸に失敗して沖で待っている間は、また見えない
  d.attacking = null;
  d.haltedAt = 'lon';
  assert.ok(!buildView(state, 'GER').divisions[guard[0]]);
  assert.ok(buildView(state, 'ENG').divisions[inv], '沖にいる部隊は攻められる側から見える');
});

test('関わりのない場所の戦闘は、起きていることだけ送る（師団数は送らない）', () => {
  const state = quietState();
  state.battles.push({
    stateId: 'was',
    attackers: ['JAP'],
    defenders: ['USA'],
    attackerDivisions: 5,
    defenderDivisions: 3,
    attackerOrg: 0.5,
    defenderOrg: 0.6,
    fromStateIds: [],
    startedDay: 0,
  });
  const ger = buildView(state, 'GER').battles[0];
  assert.equal(ger.hidden, true);
  assert.equal(ger.attackerDivisions, 0);
  const usa = buildView(state, 'USA').battles[0];
  assert.ok(!usa.hidden);
  assert.equal(usa.attackerDivisions, 5);
});

test('降伏して観戦しているとき・ゲームが終わったあとは、全部見える', () => {
  const state = quietState();
  state.countries.GER.capitulated = true;
  assert.deepEqual(buildView(state, 'GER').intel, {});
  state.countries.GER.capitulated = false;
  state.gameOver = { winner: 'GER', reason: 'victoryPoints', scores: {}, day: 0 };
  const v = buildView(state, 'GER');
  assert.deepEqual(v.intel, {});
  assert.equal(v.countries.ENG.manpowerPool, state.countries.ENG.manpowerPool);
});

test('まとめて作った目安は、国ごとに数えた師団・工場の段階と同じ', () => {
  const state = quietState();
  state.loans.push({ id: 'l1', from: 'USA', to: 'ENG', civ: 5, mil: 3, manpower: 0, day: 0 });
  const all = intelOfAll(state, new Set(Object.keys(state.countries)));
  for (const c of Object.keys(state.countries)) {
    const f = factoryTotals(state, c);
    assert.equal(all[c].civ, intelLevel('civ', f.civ), c);
    assert.equal(all[c].mil, intelLevel('mil', f.mil), c);
    assert.equal(all[c].factories, intelLevel('factories', f.civ + f.mil), c);
    assert.equal(all[c].divisions, intelLevel('divisions', divisionsOf(state, c).length), c);
  }
});
