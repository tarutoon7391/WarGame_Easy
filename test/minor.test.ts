// 小国（プレイできない国）の決まりごと
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE } from '../shared/constants';
import { runFieldAI, newFieldMemory } from '../server/src/ai/field';
import { summarize } from '../server/src/ai/summary';
import { applyCommand } from '../server/src/game/commands';
import { captureState, checkCapitulations, formAlliance, startWar } from '../server/src/game/diplomacy';
import { dailyManpower } from '../server/src/game/economy';
import { newContext } from '../server/src/game/events';
import { atWar } from '../server/src/game/helpers';
import { advance, quietState } from './helpers';

test('小国への宣戦は準備10日で開戦する', () => {
  const state = quietState();
  advance(state, 1, [{ type: 'declareWar', countryId: 'GER', targetCountryId: 'AUS' }]);
  const d = state.declarations.find((x) => x.from === 'GER' && x.to === 'AUS');
  assert.ok(d, '宣戦通告がない');
  assert.equal(atWar(state, 'GER', 'AUS'), false);
  advance(state, BALANCE.WAR_PREP_DAYS_MINOR + 1);
  assert.equal(atWar(state, 'GER', 'AUS'), true);
});

test('小国とは同盟できない', () => {
  const state = quietState();
  const ctx = newContext();
  assert.ok(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'FRA', targetCountryId: 'POL' }));
  assert.equal(state.proposals.length, 0);
});

test('小国を攻めるときは、攻める側の同盟国は加わらない', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'JAP');
  startWar(state, ctx, 'GER', 'POL');
  assert.ok(atWar(state, 'GER', 'POL'));
  assert.equal(atWar(state, 'JAP', 'POL'), false, '日本が巻き込まれた');
});

test('小国は首都を取られると降伏し、すべての州と工場が攻めた国に併合される', () => {
  const state = quietState();
  const ctx = newContext();
  const polStates = Object.values(state.states).filter((s) => s.owner === 'POL');
  const factories = polStates.reduce((a, s) => a + s.civFactories + s.milFactories, 0);
  assert.ok(factories > 0, 'ポーランドに工場がない');
  const before = dailyManpower(state, 'GER');
  startWar(state, ctx, 'GER', 'POL');
  captureState(state, ctx, 'war', 'GER');
  checkCapitulations(state, ctx);
  assert.ok(state.countries.POL.capitulated, 'ポーランドが降伏していない');
  for (const s of polStates) {
    assert.equal(state.states[s.id].owner, 'GER', `${s.id} が併合されていない`);
    assert.equal(state.states[s.id].core, 'POL', '中核は元の国のまま');
  }
  const after = Object.values(state.states)
    .filter((s) => s.owner === 'GER')
    .reduce((a, s) => a + s.civFactories + s.milFactories, 0);
  assert.ok(after >= 50 + factories, '工場が引き継がれていない');
  // 併合した州の人的資源は半分が入る
  const gained = dailyManpower(state, 'GER') - before;
  const polManpower = polStates.reduce((a, s) => a + s.manpower, 0);
  assert.ok(Math.abs(gained - polManpower * BALANCE.ANNEXED_MANPOWER_FACTOR) < 1e-6, `人的資源 ${gained}`);
  assert.ok(state.news.some((n) => n.text.includes('併合')));
});

test('平時の小国は工場を建てず、師団も動かさない', () => {
  const state = quietState();
  for (const id of ['POL', 'BRA', 'CHI', 'TUR']) {
    state.day = 2; // 軍の判断は偶数日
    const cmds = runFieldAI(state, id, newFieldMemory());
    for (const c of cmds) {
      assert.ok(c.type === 'build' && c.item === 'infantry', `${id} が ${c.type} を出した`);
    }
  }
});

test('攻められた小国は国境に師団を並べて守る（攻勢はしない）', () => {
  const state = quietState();
  const ctx = newContext();
  startWar(state, ctx, 'GER', 'POL');
  state.day = 2;
  const cmds = runFieldAI(state, 'POL', newFieldMemory());
  assert.ok(cmds.some((c) => c.type === 'assignFront' && c.targetCountryId === 'GER'), '国境に割り当てていない');
  assert.ok(!cmds.some((c) => c.type === 'setOffensive' && c.on), '小国が攻勢をかけた');
});

test('LLM に渡す要約には、接している小国だけが入る', () => {
  const state = quietState();
  const s = summarize(state, 'GER');
  const ids = s.minors.map((m) => m.id);
  for (const id of ['POL', 'AUS', 'CZE']) assert.ok(ids.includes(id), `${id} がない`);
  assert.ok(!ids.includes('BRA'), 'ブラジルは接していない');
  assert.ok(JSON.stringify(s).length < 20000);
});
