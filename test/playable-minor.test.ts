import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE } from '../shared/constants';
import { applyCommand } from '../server/src/game/commands';
import { newContext } from '../server/src/game/events';
import { createInitialState } from '../server/src/game/state';
import { runFieldAI, newFieldMemory } from '../server/src/ai/field';
import { focusesOf } from '../server/src/data';
import { isPlayableId } from '../server/src/game/helpers';
import { Match } from '../server/src/match';
import { advance } from './helpers';

test('小国も人間が選べる：ポーランドを人間が動かし、AIは命令を出さない', () => {
  const state = createInitialState({ roomId: 't', humanCountries: ['POL'], seed: 1 });
  assert.equal(state.countries.POL.controller, 'human');
  assert.equal(state.countries.GER.controller, 'ai', '主要国はAIのまま');
  assert.equal(state.countries.CZE.controller, 'ai');
  assert.deepEqual(runFieldAI(state, 'POL', newFieldMemory()), []);
  assert.ok(isPlayableId('POL'));
  assert.ok(!isPlayableId('XXX'));
});

test('小国にも国家方針が16個あり、人間が進められる', () => {
  const list = focusesOf('POL');
  assert.equal(list.length, 16);
  const state = createInitialState({ roomId: 't', humanCountries: ['POL'], seed: 1 });
  const before = state.countries.POL.modifiers.defense;
  assert.equal(applyCommand(state, newContext(), { type: 'startFocus', countryId: 'POL', focusId: 'pol_m_army' }), null);
  advance(state, BALANCE.FOCUS_DAYS + 1);
  assert.ok(state.countries.POL.focusDone.includes('pol_m_army'));
  assert.equal(applyCommand(state, newContext(), { type: 'startFocus', countryId: 'POL', focusId: 'pol_m_fort' }), null);
  advance(state, BALANCE.FOCUS_DAYS + 1);
  assert.ok((state.countries.POL.modifiers.defense) > before);
});

test('ロビーで小国を選べる（同じ小国は2人で取れない）', () => {
  const m = new Match('AAAAA');
  const a = m.addPlayer('A');
  const b = m.addPlayer('B');
  if (typeof a !== 'object' || typeof b !== 'object') throw new Error(String(a));
  assert.equal(m.pick(a.id, 'POL'), null);
  assert.match(String(m.pick(b.id, 'POL')), /Aさんが選んでいます/);
  assert.equal(m.pick(b.id, 'FIN'), null);
  assert.ok(m.pick(b.id, 'ZZZ' as never));
});

test('人間の小国は、小国にも主要国にも同盟を申し込める。AIの小国からと、AIの主要国から小国へは申し込めない', () => {
  const state = createInitialState({ roomId: 't', humanCountries: ['LIT', 'GER'], seed: 1 });
  const ctx = newContext();
  assert.equal(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'LIT', targetCountryId: 'LAT' }), null);
  assert.equal(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'LIT', targetCountryId: 'ENG' }), null);
  assert.ok(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'EST', targetCountryId: 'LAT' }), 'AIの小国は申し込めない');
  assert.ok(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'FRA', targetCountryId: 'POL' }), 'AIの主要国から小国へは申し込めない');
  assert.equal(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'GER', targetCountryId: 'POL' }), null, '人間の主要国からは申し込める');
});

test('AIの小国は、国境を接する平和な小国の申し込みを受ける。主要国は（共通の敵がなければ）断る', () => {
  const state = createInitialState({ roomId: 't', humanCountries: ['LIT'], seed: 1 });
  advance(state, 1, [
    { type: 'proposeAlliance', countryId: 'LIT', targetCountryId: 'LAT' },
    { type: 'proposeAlliance', countryId: 'LIT', targetCountryId: 'ENG' },
  ]);
  for (let i = 0; i < 10; i++) {
    const cmds = [...runFieldAI(state, 'LAT', newFieldMemory()), ...runFieldAI(state, 'ENG', newFieldMemory())].filter((c) => c.type === 'respondAlliance');
    advance(state, 1, cmds);
  }
  assert.ok(state.countries.LIT.faction && state.countries.LIT.faction === state.countries.LAT.faction, 'ラトビアは受ける');
  assert.notEqual(state.countries.ENG.faction, state.countries.LIT.faction, 'イギリスは断る');
  assert.equal(state.proposals.length, 0);
});

test('人間が選んだ小国は勝利点のランキングに入る（AIの小国は入らない）', async () => {
  const { scores } = await import('../server/src/game/tick');
  const state = createInitialState({ roomId: 't', humanCountries: ['FIN', 'GER'], seed: 1 });
  const sc = scores(state);
  assert.ok('FIN' in sc);
  assert.ok('GER' in sc && 'USA' in sc);
  assert.ok(!('POL' in sc));
  // 途中で抜けてAIになっても残る
  state.countries.FIN.controller = 'ai';
  assert.ok('FIN' in scores(state));
});

test('小国の方針は国ごとに名前と効果が違う', () => {
  const sw = focusesOf('SWI');
  const tr = focusesOf('TUR');
  assert.notEqual(sw[0].name, tr[0].name);
  assert.ok(sw.some((f) => f.name.includes('アルプス')));
  // 守りの国スイスは防御が、人の多い国トルコは人的資源が伸びやすい
  const sum = (fs: typeof sw, k: 'defensePct' | 'manpowerPct') => fs.reduce((a, f) => a + (f.effects[k] ?? 0), 0);
  assert.ok(sum(sw, 'defensePct') > sum(tr, 'defensePct'));
  // 海のない国には海の方針がない
  assert.ok(!sw.some((f) => f.effects.seaAttackPct));
  assert.ok(tr.some((f) => f.effects.seaAttackPct));
});

test('人間が選んだ小国は人的資源が上乗せされる（弱い国ほど多い。AIの小国はそのまま）', () => {
  const human = createInitialState({ roomId: 't', humanCountries: ['LUX', 'POL'], seed: 1 });
  const ai = createInitialState({ roomId: 't', humanCountries: [], seed: 1 });
  assert.ok(human.countries.LUX.manpowerPool > ai.countries.LUX.manpowerPool);
  assert.equal(ai.countries.LUX.manpowerDaily, 0);
  assert.ok(human.countries.LUX.manpowerDaily > human.countries.POL.manpowerDaily);
  const before = human.countries.LUX.manpowerPool;
  human.countries.LUX.productionQueue = [];
  advance(human, 10);
  assert.ok(human.countries.LUX.manpowerPool - before >= human.countries.LUX.manpowerDaily * 9);
});

test('小国を選ぶ画面の地域分けは、56か国をちょうど1回ずつ含む', async () => {
  const { MINOR_REGIONS, MINOR_FLAVOR } = await import('../server/src/minorFlavor');
  const { loadGameData } = await import('../server/src/data');
  const minors = loadGameData().countries.filter((c) => c.minor).map((c) => c.id).sort();
  const listed = MINOR_REGIONS.flatMap((r) => r.ids);
  assert.equal(new Set(listed).size, listed.length, '同じ国が2回出ない');
  assert.deepEqual([...listed].sort(), minors);
  assert.deepEqual(Object.keys(MINOR_FLAVOR).sort(), minors);
});

test('小国56か国すべてに国旗がある', async () => {
  const { MINOR_FLAGS } = await import('../client/src/components/flagsMinor');
  const { loadGameData } = await import('../server/src/data');
  const minors = loadGameData().countries.filter((c) => c.minor).map((c) => c.id).sort();
  assert.deepEqual(Object.keys(MINOR_FLAGS).sort(), minors);
});
