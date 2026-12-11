import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE, MAJOR_IDS, END_DAY } from '../shared/constants';
import { applyCommand } from '../server/src/game/commands';
import { captureState, capitulate, checkCapitulations, formAlliance, startWar } from '../server/src/game/diplomacy';
import { newContext } from '../server/src/game/events';
import { atWar } from '../server/src/game/helpers';
import { advance, quietState } from './helpers';

test('宣戦布告は準備日数のあとに開戦する', () => {
  const state = quietState();
  advance(state, 1, [{ type: 'declareWar', countryId: 'GER', targetCountryId: 'FRA' }]);
  assert.equal(state.declarations.length, 1);
  assert.equal(atWar(state, 'GER', 'FRA'), false);
  advance(state, BALANCE.WAR_PREP_DAYS + 1);
  assert.equal(atWar(state, 'GER', 'FRA'), true);
  assert.equal(state.declarations.length, 0);
});

test('同盟は提案→受諾で成立し、同盟国は戦争に自動で参加する', () => {
  const state = quietState();
  const ctx = newContext();
  assert.equal(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'FRA', targetCountryId: 'ENG' }), null);
  assert.equal(applyCommand(state, ctx, { type: 'respondAlliance', countryId: 'ENG', fromCountryId: 'FRA', accept: true }), null);
  assert.equal(state.factions.length, 1);
  assert.deepEqual([...state.factions[0].members].sort(), ['ENG', 'FRA']);
  startWar(state, ctx, 'GER', 'FRA');
  assert.ok(atWar(state, 'GER', 'FRA'));
  assert.ok(atWar(state, 'GER', 'ENG'), 'イギリスが参戦していない');
});

test('同盟国には宣戦できない', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'JAP');
  assert.ok(applyCommand(state, ctx, { type: 'declareWar', countryId: 'GER', targetCountryId: 'JAP' }));
});

test('首都を取られると降伏し、州は占領国と主導国に分かれる', () => {
  const state = quietState();
  const ctx = newContext();
  startWar(state, ctx, 'GER', 'FRA');
  captureState(state, ctx, 'par', 'GER');
  checkCapitulations(state, ctx);
  const fra = state.countries.FRA;
  assert.ok(fra.capitulated, 'フランスが降伏していない');
  assert.ok(Object.values(state.states).every((s) => s.owner !== 'FRA'), 'フランス領が残っている');
  assert.ok(Object.values(state.divisions).every((d) => d.owner !== 'FRA'), 'フランスの師団が残っている');
  assert.equal(atWar(state, 'GER', 'FRA'), false);
  assert.ok(state.news.some((n) => n.kind === 'capitulation'));
});

test('占領している州は占領国のまま、残りは主導国へ', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'JAP');
  startWar(state, ctx, 'GER', 'FRA');
  assert.ok(atWar(state, 'JAP', 'FRA'));
  // 日本がサイゴンを、ドイツがパリとリヨンを占領
  captureState(state, ctx, 'sai', 'JAP');
  captureState(state, ctx, 'lyo', 'GER');
  captureState(state, ctx, 'par', 'GER');
  checkCapitulations(state, ctx);
  assert.equal(state.states.sai.owner, 'JAP');
  assert.equal(state.states.lyo.owner, 'GER');
  assert.equal(state.states.bor.owner, 'GER', '残りの州は主導国（ドイツ）へ');
});

test('終了日には勝利点が一番多い国が勝つ', () => {
  const state = quietState();
  state.day = END_DAY;
  advance(state, 1);
  assert.ok(state.gameOver);
  assert.equal(state.gameOver!.reason, 'victoryPoints');
  const sc = state.gameOver!.scores;
  const best = Math.max(...MAJOR_IDS.map((c) => sc[c]));
  assert.equal(sc[state.gameOver!.winner], best);
  assert.ok(state.paused);
});

test('ほかの主要国がすべて降伏するとその時点で勝利（小国が残っていても）', () => {
  const state = quietState();
  const ctx = newContext();
  for (const c of MAJOR_IDS.filter((x) => x !== 'GER')) {
    startWar(state, ctx, 'GER', c);
    capitulate(state, ctx, c);
  }
  advance(state, 1);
  assert.ok(state.gameOver);
  assert.equal(state.gameOver!.reason, 'conquest');
  assert.equal(state.gameOver!.winner, 'GER');
});

test('同盟を破棄すると同盟がなくなり、元の同盟国に宣戦できる', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  assert.ok(applyCommand(state, ctx, { type: 'declareWar', countryId: 'GER', targetCountryId: 'ITA' }), '同盟国には宣戦できない');
  // 破棄と宣戦を同じ日に続けて出す
  advance(state, 1, [
    { type: 'leaveAlliance', countryId: 'GER' },
    { type: 'declareWar', countryId: 'GER', targetCountryId: 'ITA' },
  ]);
  assert.equal(state.factions.length, 0);
  assert.equal(state.countries.GER.faction, null);
  assert.equal(state.countries.ITA.faction, null);
  assert.equal(state.declarations.filter((d) => d.from === 'GER' && d.to === 'ITA').length, 1);
  advance(state, BALANCE.WAR_PREP_DAYS + 1);
  assert.ok(atWar(state, 'GER', 'ITA'));
});

test('3か国の同盟から1国が抜けても、残りの2国の同盟は続く', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  formAlliance(state, ctx, 'GER', 'JAP');
  assert.equal(applyCommand(state, ctx, { type: 'leaveAlliance', countryId: 'ITA' }), null);
  assert.equal(state.countries.ITA.faction, null);
  assert.equal(state.factions.length, 1);
  assert.deepEqual([...state.factions[0].members].sort(), ['GER', 'JAP']);
  assert.ok(state.countries.GER.faction && state.countries.GER.faction === state.countries.JAP.faction);
});

test('同盟を結んでいない国は破棄できない', () => {
  const state = quietState();
  assert.ok(applyCommand(state, newContext(), { type: 'leaveAlliance', countryId: 'GER' }));
});

test('同盟なしのゲーム：同盟は結べず、AIも1年たっても同盟を作らない', async () => {
  const { createInitialState } = await import('../server/src/game/state');
  const { Room } = await import('../server/src/room');
  const state = createInitialState({ roomId: 't', humanCountries: ['GER', 'JAP'], seed: 1, alliances: false });
  assert.equal(state.alliances, false);
  const ctx = newContext();
  assert.ok(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'GER', targetCountryId: 'JAP' }));
  assert.equal(state.proposals.length, 0);
  const room = new Room({ id: 'r', humanCountries: [], seed: 2, alliances: false, llm: null });
  room.start(false);
  room.runDays(400);
  assert.equal(room.state.factions.length, 0, '同盟ができた');
  assert.ok(!room.state.news.some((n) => n.text.includes('同盟を結んだ')));
  room.dispose();
  // ふつうのゲームは今までどおり
  const normal = createInitialState({ roomId: 't', humanCountries: [], seed: 1 });
  assert.equal(normal.alliances, true);
});
