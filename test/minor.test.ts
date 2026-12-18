// 小国（プレイできない国）の決まりごと
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAJOR_CAPTURE } from '../shared/captureBonus';
import { BALANCE } from '../shared/constants';
import { runFieldAI, newFieldMemory } from '../server/src/ai/field';
import { summarize } from '../server/src/ai/summary';
import { applyCommand } from '../server/src/game/commands';
import { captureState, checkCapitulations, formAlliance, startWar } from '../server/src/game/diplomacy';
import { dailyManpower } from '../server/src/game/economy';
import { newContext } from '../server/src/game/events';
import { neighbors } from '../server/src/game/graph';
import { atWar } from '../server/src/game/helpers';
import { advance, quietState, spawn } from './helpers';

test('小国への宣戦は準備10日で開戦する', () => {
  const state = quietState();
  state.day = BALANCE.OPENING_PEACE_DAYS; // 開始1か月の宣戦禁止が明けた日から
  advance(state, 1, [{ type: 'declareWar', countryId: 'GER', targetCountryId: 'AUS' }]);
  const d = state.declarations.find((x) => x.from === 'GER' && x.to === 'AUS');
  assert.ok(d, '宣戦通告がない');
  assert.equal(atWar(state, 'GER', 'AUS'), false);
  advance(state, BALANCE.WAR_PREP_DAYS_MINOR + 1);
  assert.equal(atWar(state, 'GER', 'AUS'), true);
});

test('AIの主要国は小国へ同盟を申し込めない。人間の主要国は申し込める', () => {
  const state = quietState();
  const ctx = newContext();
  state.countries.FRA.controller = 'ai';
  assert.ok(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'FRA', targetCountryId: 'POL' }));
  assert.equal(state.proposals.length, 0);
  assert.equal(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'GER', targetCountryId: 'POL' }), null);
  assert.equal(state.proposals.length, 1);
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
  // 首都だけを取られても、領土が大きく残っていれば首都を移して戦い続ける
  assert.ok(!state.countries.POL.capitulated, '首都を移さずに降伏した');
  const moved = state.countries.POL.capital;
  assert.notEqual(moved, 'war');
  assert.equal(state.states[moved].owner, 'POL');
  assert.ok(state.supplyBases.POL.includes(moved), '新しい首都が補給の拠点になっていない');
  assert.ok(state.news.some((n) => n.text.includes('首都を') && n.text.includes('移して')));
  // 領土の半分以上を失ってから首都を取られると、もう移せずに降伏する
  const rest = polStates.filter((s) => s.id !== 'war' && s.id !== moved).sort((x, y) => y.victoryPoints - x.victoryPoints);
  for (const s of rest.slice(0, Math.ceil(rest.length * 0.7))) captureState(state, ctx, s.id, 'GER');
  captureState(state, ctx, moved, 'GER');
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
  // 併合した州の人的資源は半分が入り、大国が取ったのでさらに上乗せがつく
  const gained = dailyManpower(state, 'GER') - before;
  const polManpower = polStates.reduce((a, s) => a + s.manpower, 0);
  assert.ok(Math.abs(gained - polManpower * (BALANCE.ANNEXED_MANPOWER_FACTOR + MAJOR_CAPTURE.MANPOWER)) < 1e-6, `人的資源 ${gained}`);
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

test('攻められた小国は国境に師団を並べて守り、劣勢なら攻勢はかけない', () => {
  const state = quietState();
  const ctx = newContext();
  startWar(state, ctx, 'GER', 'POL');
  // 宣戦の準備の間に、ドイツは国境へ兵を集めている
  for (const s of Object.values(state.states)) {
    if (s.owner === 'GER' && neighbors(state, s.id).some((n) => state.states[n.id].owner === 'POL')) spawn(state, 'GER', 'infantry', s.id, 3);
  }
  state.day = 2;
  const cmds = runFieldAI(state, 'POL', newFieldMemory());
  assert.ok(cmds.some((c) => c.type === 'assignFront' && c.targetCountryId === 'GER'), '国境に割り当てていない');
  assert.ok(!cmds.some((c) => c.type === 'setOffensive' && c.on), '劣勢なのに攻勢をかけた');
});

test('主要国に攻められた小国は総動員する（1回だけ。小国どうしの戦争ではしない）', () => {
  const state = quietState();
  const before = Object.values(state.divisions).filter((d) => d.owner === 'POL').length;
  startWar(state, newContext(), 'GER', 'POL');
  const after = Object.values(state.divisions).filter((d) => d.owner === 'POL').length;
  assert.ok(after - before >= 3, `動員した師団 ${after - before}`);
  assert.ok(state.news.some((n) => n.text.includes('総動員') && n.countries.includes('POL')));
  // 2つ目の主要国が加わっても、もう動員しない
  startWar(state, newContext(), 'SOV', 'POL');
  assert.equal(Object.values(state.divisions).filter((d) => d.owner === 'POL').length, after);
  // 小国どうし
  const lit = Object.values(state.divisions).filter((d) => d.owner === 'LIT').length;
  startWar(state, newContext(), 'LAT', 'LIT');
  assert.equal(Object.values(state.divisions).filter((d) => d.owner === 'LIT').length, lit);
});

test('小国も、国境で優勢なら攻勢をかけて押し返す', () => {
  const state = quietState();
  startWar(state, newContext(), 'GER', 'POL');
  // ドイツ側の国境の師団を消し、ポーランドの国境に元気な師団をたくさん置く
  for (const d of Object.values(state.divisions)) if (d.owner === 'GER') delete state.divisions[d.id];
  const memory = newFieldMemory();
  state.day = 2;
  advance(state, 1, runFieldAI(state, 'POL', memory)); // 国境へ割り当て
  for (const d of Object.values(state.divisions)) if (d.owner === 'POL') d.org = 40;
  for (let i = 0; i < 12; i++) spawn(state, 'POL', 'infantry', state.countries.POL.capital);
  state.day = 4;
  let on = false;
  for (let i = 0; i < 20 && !on; i++) {
    const cmds = runFieldAI(state, 'POL', memory);
    on = cmds.some((c) => c.type === 'setOffensive' && c.on && c.targetCountryId === 'GER') || state.countries.POL.offensives.includes('GER');
    advance(state, 1, cmds);
    for (const d of Object.values(state.divisions)) if (d.owner === 'POL') d.org = 40;
  }
  assert.ok(on, 'ポーランドが攻勢をかけなかった');
});

test('LLM に渡す要約には、接している小国だけが入る', () => {
  const state = quietState();
  const s = summarize(state, 'GER');
  const ids = s.minors.map((m) => m.id);
  for (const id of ['POL', 'AUS', 'CZE']) assert.ok(ids.includes(id), `${id} がない`);
  assert.ok(!ids.includes('BRA'), 'ブラジルは接していない');
  assert.ok(JSON.stringify(s).length < 20000);
});

test('小国を攻めても、ほかの大国は小国のために参戦しない（小国は自分だけで戦う）', async () => {
  const { Room } = await import('../server/src/room');
  const room = new Room({ id: 'g', humanCountries: ['GER'], seed: 3, llm: null });
  room.start(false);
  room.enqueue({ type: 'declareWar', countryId: 'GER', targetCountryId: 'POL' });
  room.enqueue({ type: 'declareWar', countryId: 'GER', targetCountryId: 'BEL' });
  room.runDays(90);
  const s = room.state;
  for (const c of ['ENG', 'FRA', 'SOV', 'USA', 'ITA', 'JAP']) {
    assert.ok(!s.declarations.some((d) => d.from === c && d.to === 'GER') && !atWar(s, c, 'GER'), `${c} がドイツに宣戦した`);
  }
  room.dispose();
});

test('中華民国は主要国だが、小国と同じく総動員・祖国防衛・首都移転がある', () => {
  const state = quietState();
  const chi = state.countries.CHI;
  assert.ok(chi.major && chi.resilient);
  assert.ok(chi.modifiers.defense >= BALANCE.RESILIENT_MAJOR_DEFENSE_BONUS - 1e-9, '祖国防衛の防御上乗せがない');
  assert.ok(!state.countries.JAP.resilient && state.countries.POL.resilient);
  const before = Object.values(state.divisions).filter((d) => d.owner === 'CHI').length;
  const ctx = newContext();
  startWar(state, ctx, 'JAP', 'CHI');
  const after = Object.values(state.divisions).filter((d) => d.owner === 'CHI').length;
  assert.equal(after - before, BALANCE.RESILIENT_MAJOR_MOBILIZE_MAX, '総動員の数');
  // 南京を取られても、首都を移して戦い続ける
  captureState(state, ctx, 'nkg', 'JAP');
  checkCapitulations(state, ctx);
  assert.ok(!chi.capitulated);
  assert.notEqual(chi.capital, 'nkg');
});
