import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE, MAJOR_IDS, END_DAY } from '../shared/constants';
import { applyCommand } from '../server/src/game/commands';
import { captureState, capitulate, checkCapitulations, formAlliance, startWar } from '../server/src/game/diplomacy';
import { CONTRIBUTION, warContribution } from '../server/src/game/contribution';
import { newContext } from '../server/src/game/events';
import { atWar } from '../server/src/game/helpers';
import { advance, quietState, spawn } from './helpers';

test('宣戦布告は準備日数のあとに開戦する', () => {
  const state = quietState();
  state.day = BALANCE.OPENING_PEACE_DAYS; // 開始1か月の宣戦禁止が明けた日から
  advance(state, 1, [{ type: 'declareWar', countryId: 'GER', targetCountryId: 'FRA' }]);
  assert.equal(state.declarations.length, 1);
  assert.equal(atWar(state, 'GER', 'FRA'), false);
  advance(state, BALANCE.WAR_PREP_DAYS + 1);
  assert.equal(atWar(state, 'GER', 'FRA'), true);
  assert.equal(state.declarations.length, 0);
});

test('同盟は提案→受諾で成立し、AIの同盟国は戦争に自動で参加する', () => {
  const state = quietState();
  state.countries.ENG.controller = 'ai';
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

test('占領している州は占領国のまま、残りは戦争貢献度の大きい国へ', () => {
  const state = quietState();
  state.countries.JAP.controller = 'ai';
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
  assert.equal(state.states.bor.owner, 'GER', '残りの州は貢献度が一番の国（パリを落としたドイツ）へ');
});

test('戦争貢献度：取っている元の領土（勝利点+1）と、首都を落とした国への上乗せ', () => {
  const state = quietState();
  const ctx = newContext();
  startWar(state, ctx, 'GER', 'FRA');
  startWar(state, ctx, 'BEL', 'FRA');
  captureState(state, ctx, 'lor', 'GER');
  captureState(state, ctx, 'par', 'BEL');
  const core = Object.values(state.states).filter((s) => s.core === 'FRA').reduce((a, s) => a + s.victoryPoints + 1, 0);
  const c = warContribution(state, 'FRA', ['GER', 'BEL']);
  assert.equal(c.get('GER'), state.states.lor.victoryPoints + 1);
  assert.equal(c.get('BEL'), state.states.par.victoryPoints + 1 + core * CONTRIBUTION.CAPITAL_SHARE);
});

test('小国が大国の首都を落とすと、残りの領土は戦争貢献度に応じて分かれる（一緒に戦った大国がまとめて取らない）', () => {
  const state = quietState();
  const ctx = newContext();
  startWar(state, ctx, 'GER', 'FRA');
  startWar(state, ctx, 'BEL', 'FRA');
  for (const id of ['als', 'lor', 'fver']) captureState(state, ctx, id, 'GER');
  for (const id of ['nor', 'fsed', 'par']) captureState(state, ctx, id, 'BEL');
  checkCapitulations(state, ctx);
  assert.ok(state.countries.FRA.capitulated);
  const got = { GER: 0, BEL: 0 } as Record<string, number>;
  for (const s of Object.values(state.states)) {
    if (s.core !== 'FRA') continue;
    assert.ok(s.owner === 'GER' || s.owner === 'BEL', `${s.id} が ${s.owner} に行った`);
    got[s.owner] += s.victoryPoints + 1;
  }
  assert.ok(got.BEL > got.GER * 2, `ベルギー ${got.BEL} / ドイツ ${got.GER}`);
  assert.ok(got.GER > 12, 'ドイツも取った州のほかに少しもらう');
  // それぞれ自分の取った州のそばから取る
  assert.equal(state.states.bor.owner, 'BEL');
  assert.equal(state.states.fbes.owner, 'GER');
  assert.ok(state.news.some((n) => n.kind === 'capitulation' && n.text.includes('戦争貢献度') && n.countries.includes('BEL')));
});

test('貢献度がごく小さい国は、取った州だけで残りの領土は分けてもらえない', () => {
  const state = quietState();
  const ctx = newContext();
  startWar(state, ctx, 'GER', 'FRA');
  startWar(state, ctx, 'ITA', 'FRA');
  captureState(state, ctx, 'fnic', 'ITA');
  captureState(state, ctx, 'par', 'GER');
  checkCapitulations(state, ctx);
  assert.equal(state.states.fnic.owner, 'ITA');
  const ita = Object.values(state.states).filter((s) => s.core === 'FRA' && s.owner === 'ITA');
  assert.deepEqual(ita.map((s) => s.id), ['fnic']);
});

test('降伏した国が占領していた、戦った側の国の中核州は元の国へ返る', () => {
  const state = quietState();
  const ctx = newContext();
  startWar(state, ctx, 'GER', 'FRA');
  startWar(state, ctx, 'BEL', 'FRA');
  captureState(state, ctx, 'bgen', 'FRA');
  captureState(state, ctx, 'par', 'GER');
  checkCapitulations(state, ctx);
  assert.equal(state.states.bgen.owner, 'BEL');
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

test('同盟の解除を通告すると、20日間は同盟のままで、そのあと抜ける', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  assert.ok(applyCommand(state, ctx, { type: 'declareWar', countryId: 'GER', targetCountryId: 'ITA' }), '同盟国には宣戦できない');
  advance(state, 1, [{ type: 'leaveAlliance', countryId: 'GER' }]);
  // 通告した日から数えて、まだ同盟国
  assert.equal(state.allianceExits.length, 1);
  assert.ok(state.countries.GER.faction && state.countries.GER.faction === state.countries.ITA.faction);
  assert.ok(state.news.some((n) => n.text.includes('離脱を通告')));
  // 二重の通告はできない
  assert.ok(applyCommand(state, newContext(), { type: 'leaveAlliance', countryId: 'GER' }));
  advance(state, BALANCE.ALLIANCE_EXIT_DAYS - 2);
  assert.ok(state.countries.GER.faction, '期限の前日までは同盟');
  advance(state, 2);
  assert.equal(state.factions.length, 0);
  assert.equal(state.countries.GER.faction, null);
  assert.equal(state.countries.ITA.faction, null);
  assert.equal(state.allianceExits.length, 0);
});

test('解除の通告中は、同盟国の領土を通れる。期限が来ると自国の州へ戻される', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  const itaState = Object.values(state.states).find((s) => s.owner === 'ITA' && s.isCapital)!;
  const [divId] = spawn(state, 'GER', 'infantry', itaState.id);
  advance(state, 1, [{ type: 'leaveAlliance', countryId: 'ITA' }]);
  advance(state, 5);
  assert.equal(state.divisions[divId].stateId, itaState.id, '通告中はイタリアにいられる');
  advance(state, BALANCE.ALLIANCE_EXIT_DAYS);
  const d = state.divisions[divId];
  assert.ok(d, '師団は消えずに戻る');
  assert.notEqual(state.states[d.stateId].owner, 'ITA', '同盟が切れたらイタリアの州にはいない');
});

test('解除と宣戦を同じ日に通告すると、同盟が切れる日に開戦する', () => {
  const state = quietState();
  state.day = BALANCE.OPENING_PEACE_DAYS; // 開始1か月の宣戦禁止が明けた日から
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  advance(state, 1, [
    { type: 'leaveAlliance', countryId: 'GER' },
    { type: 'declareWar', countryId: 'GER', targetCountryId: 'ITA' },
  ]);
  assert.equal(state.declarations.filter((d) => d.from === 'GER' && d.to === 'ITA').length, 1);
  advance(state, Math.max(BALANCE.WAR_PREP_DAYS, BALANCE.ALLIANCE_EXIT_DAYS) - 2);
  assert.ok(!atWar(state, 'GER', 'ITA'));
  advance(state, 3);
  assert.equal(state.countries.GER.faction, null);
  assert.ok(atWar(state, 'GER', 'ITA'));
});

test('解除の通告は取り消せる（同盟は続く）', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  advance(state, 1, [{ type: 'leaveAlliance', countryId: 'GER' }]);
  assert.ok(applyCommand(state, newContext(), { type: 'cancelLeaveAlliance', countryId: 'ITA' }), '通告していない国は取り消せない');
  advance(state, 3, [{ type: 'cancelLeaveAlliance', countryId: 'GER' }]);
  advance(state, BALANCE.ALLIANCE_EXIT_DAYS + 5);
  assert.ok(state.countries.GER.faction && state.countries.GER.faction === state.countries.ITA.faction);
});

test('3か国の同盟から1国が抜けても、残りの2国の同盟は続く', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  formAlliance(state, ctx, 'GER', 'JAP');
  assert.equal(applyCommand(state, ctx, { type: 'leaveAlliance', countryId: 'ITA' }), null);
  advance(state, BALANCE.ALLIANCE_EXIT_DAYS + 1);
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
