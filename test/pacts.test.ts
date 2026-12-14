import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE } from '../shared/constants';
import { applyCommand } from '../server/src/game/commands';
import { formAlliance, leaveAlliance, startWar } from '../server/src/game/diplomacy';
import { newContext } from '../server/src/game/events';
import { atWar, factoryTotals, ownFactoryTotals } from '../server/src/game/helpers';
import { dailyProductionPoints } from '../server/src/game/economy';
import { createInitialState } from '../server/src/game/state';
import { newFieldMemory, runFieldAI } from '../server/src/ai/field';
import { advance, quietState } from './helpers';

test('人間の同盟国には参戦を聞く。参加しないと戦争にならず、参加すると敵の側と戦争になる', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  formAlliance(state, ctx, 'GER', 'JAP');
  startWar(state, ctx, 'GER', 'FRA');
  assert.ok(atWar(state, 'GER', 'FRA'));
  assert.equal(atWar(state, 'ITA', 'FRA'), false);
  assert.equal(state.joinRequests.length, 2);
  const ita = state.joinRequests.find((r) => r.country === 'ITA')!;
  const jap = state.joinRequests.find((r) => r.country === 'JAP')!;
  assert.equal(applyCommand(state, ctx, { type: 'respondJoinWar', countryId: 'ITA', requestId: ita.id, join: false }), null);
  assert.equal(atWar(state, 'ITA', 'FRA'), false, '参加しないのに戦争になった');
  assert.equal(applyCommand(state, ctx, { type: 'respondJoinWar', countryId: 'JAP', requestId: jap.id, join: true }), null);
  assert.ok(atWar(state, 'JAP', 'FRA'));
  assert.equal(state.joinRequests.length, 0);
});

test('参戦の確認に答えないと、期限が来て参加しない', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  startWar(state, ctx, 'GER', 'FRA');
  assert.equal(state.joinRequests.length, 1);
  advance(state, BALANCE.JOIN_WAR_DAYS + 1);
  assert.equal(state.joinRequests.length, 0);
  assert.equal(atWar(state, 'ITA', 'FRA'), false);
});

test('守る側の人間の同盟国にも参戦を聞く（AIの同盟国はそのまま参戦）', () => {
  const state = quietState();
  const ctx = newContext();
  state.countries.ENG.controller = 'ai';
  formAlliance(state, ctx, 'FRA', 'ENG');
  formAlliance(state, ctx, 'FRA', 'USA');
  startWar(state, ctx, 'GER', 'FRA');
  assert.ok(atWar(state, 'GER', 'ENG'));
  assert.equal(atWar(state, 'GER', 'USA'), false);
  assert.ok(state.joinRequests.some((r) => r.country === 'USA' && r.enemy === 'GER'));
});

test('戦争の提案に賛成すると、誘った国が開戦したときに自動で参戦する', () => {
  const state = quietState();
  const ctx = newContext();
  assert.equal(applyCommand(state, ctx, { type: 'proposeWar', countryId: 'GER', targetCountryId: 'POL', toCountryId: 'SOV' }), null);
  const pact = state.warPacts[0];
  assert.equal(pact.agreed, false);
  assert.equal(applyCommand(state, ctx, { type: 'respondWarPact', countryId: 'SOV', pactId: pact.id, accept: true }), null);
  assert.ok(state.warPacts[0].agreed);
  startWar(state, ctx, 'GER', 'POL');
  assert.ok(atWar(state, 'GER', 'POL'));
  assert.ok(atWar(state, 'SOV', 'POL'), '賛成した国が参戦していない');
  assert.equal(state.warPacts.length, 0, '約束は使い切る');
});

test('戦争の提案を断ると参戦しない。約束は取り消せる', () => {
  const state = quietState();
  const ctx = newContext();
  applyCommand(state, ctx, { type: 'proposeWar', countryId: 'GER', targetCountryId: 'POL', toCountryId: 'SOV' });
  applyCommand(state, ctx, { type: 'respondWarPact', countryId: 'SOV', pactId: state.warPacts[0].id, accept: false });
  assert.equal(state.warPacts.length, 0);
  applyCommand(state, ctx, { type: 'proposeWar', countryId: 'GER', targetCountryId: 'POL', toCountryId: 'ITA' });
  applyCommand(state, ctx, { type: 'respondWarPact', countryId: 'ITA', pactId: state.warPacts[0].id, accept: true });
  assert.equal(applyCommand(state, ctx, { type: 'cancelWarPact', countryId: 'ITA', pactId: state.warPacts[0].id }), null);
  startWar(state, ctx, 'GER', 'POL');
  assert.equal(atWar(state, 'SOV', 'POL'), false);
  assert.equal(atWar(state, 'ITA', 'POL'), false);
});

test('同盟国に工場と人的資源を貸すと、借りた国の生産が増え、同盟が切れると返ってくる', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  const ger = ownFactoryTotals(state, 'GER');
  const ita = ownFactoryTotals(state, 'ITA');
  const gerPool = state.countries.GER.manpowerPool;
  const itaPool = state.countries.ITA.manpowerPool;
  assert.equal(applyCommand(state, ctx, { type: 'lend', countryId: 'GER', toCountryId: 'ITA', civ: 2, mil: 3, manpower: 1000 }), null);
  assert.deepEqual(factoryTotals(state, 'GER'), { civ: ger.civ - 2, mil: ger.mil - 3 });
  assert.deepEqual(factoryTotals(state, 'ITA'), { civ: ita.civ + 2, mil: ita.mil + 3 });
  assert.ok(dailyProductionPoints(state, 'ITA') > ita.mil);
  assert.equal(state.countries.GER.manpowerPool, gerPool - 1000);
  assert.equal(state.countries.ITA.manpowerPool, itaPool + 1000);
  assert.ok(applyCommand(state, ctx, { type: 'lend', countryId: 'GER', toCountryId: 'ITA', civ: ger.civ, mil: 0, manpower: 0 }), '持っている以上は貸せない');
  assert.ok(applyCommand(state, ctx, { type: 'lend', countryId: 'GER', toCountryId: 'FRA', civ: 1, mil: 0, manpower: 0 }), '同盟国でなければ貸せない');
  leaveAlliance(state, 'ITA');
  advance(state, 1);
  assert.equal(state.loans.length, 0);
  assert.deepEqual(factoryTotals(state, 'GER'), ownFactoryTotals(state, 'GER'));
  assert.ok(state.countries.GER.manpowerPool >= gerPool - 1, '人的資源が返っていない');
});

test('貸し出しはいつでも打ち切れる', () => {
  const state = quietState();
  const ctx = newContext();
  formAlliance(state, ctx, 'GER', 'ITA');
  applyCommand(state, ctx, { type: 'lend', countryId: 'GER', toCountryId: 'ITA', civ: 1, mil: 1, manpower: 0 });
  assert.equal(applyCommand(state, ctx, { type: 'recallLoan', countryId: 'GER', loanId: state.loans[0].id }), null);
  assert.equal(state.loans.length, 0);
});

test('AIの小国は、平和な主要国からの同盟の申し込みを受ける。その主要国だけが戦争中なら断る', () => {
  const state = createInitialState({ roomId: 't', humanCountries: ['USA', 'GER'], seed: 1 });
  const ctx = newContext();
  assert.equal(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'USA', targetCountryId: 'LAT' }), null);
  startWar(state, ctx, 'GER', 'FRA');
  assert.equal(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'GER', targetCountryId: 'EST' }), null);
  advance(state, 4);
  for (const id of ['LAT', 'EST']) advance(state, 1, runFieldAI(state, id, newFieldMemory()).filter((c) => c.type === 'respondAlliance'));
  assert.ok(state.countries.USA.faction && state.countries.USA.faction === state.countries.LAT.faction, 'ラトビアは受ける');
  assert.notEqual(state.countries.GER.faction ?? 'x', state.countries.EST.faction, 'エストニアは断る');
});
