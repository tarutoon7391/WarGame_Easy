import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE } from '../shared/constants';
import { applyCommand } from '../server/src/game/commands';
import { formAlliance, startWar } from '../server/src/game/diplomacy';
import { newContext } from '../server/src/game/events';
import { atWar } from '../server/src/game/helpers';
import { truceLeft } from '../server/src/game/peace';
import { newFieldMemory, runFieldAI } from '../server/src/ai/field';
import { advance, clearDivisions, landBorder, quietState, spawn } from './helpers';

test('人どうし：停戦を申し込んで受けると戦争が終わり、すぐまた宣戦もできる', () => {
  const state = quietState();
  state.day = BALANCE.OPENING_PEACE_DAYS; // 開始1か月の宣戦禁止が明けた日から
  const ctx = newContext();
  startWar(state, ctx, 'GER', 'FRA');
  assert.equal(applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'FRA' }), null);
  assert.equal(state.peaceOffers.length, 1);
  assert.ok(atWar(state, 'GER', 'FRA'), '答える前に戦争が終わった');
  assert.match(applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'FRA' }) ?? '', /すでに/);
  const offer = state.peaceOffers[0];
  assert.equal(applyCommand(state, ctx, { type: 'respondPeace', countryId: 'FRA', offerId: offer.id, accept: true }), null);
  assert.equal(atWar(state, 'GER', 'FRA'), false);
  assert.equal(BALANCE.TRUCE_DAYS, 0);
  assert.equal(truceLeft(state, 'GER', 'FRA'), 0);
  assert.equal(applyCommand(state, ctx, { type: 'declareWar', countryId: 'FRA', targetCountryId: 'GER' }), null);
});

test('停戦の宣戦禁止を日数で決めたときは、その間は宣戦できない', () => {
  const saved = BALANCE.TRUCE_DAYS;
  (BALANCE as { TRUCE_DAYS: number }).TRUCE_DAYS = 180;
  try {
    const state = quietState();
    const ctx = newContext();
    startWar(state, ctx, 'GER', 'FRA');
    applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'FRA' });
    applyCommand(state, ctx, { type: 'respondPeace', countryId: 'FRA', offerId: state.peaceOffers[0].id, accept: true });
    assert.equal(truceLeft(state, 'GER', 'FRA'), 180);
    assert.match(applyCommand(state, ctx, { type: 'declareWar', countryId: 'FRA', targetCountryId: 'GER' }) ?? '', /停戦中/);
    advance(state, 181);
    assert.equal(truceLeft(state, 'GER', 'FRA'), 0);
    assert.equal(applyCommand(state, ctx, { type: 'declareWar', countryId: 'FRA', targetCountryId: 'GER' }), null);
  } finally {
    (BALANCE as { TRUCE_DAYS: number }).TRUCE_DAYS = saved;
  }
});

test('断られると、しばらくは申し込み直せない。答えがなければ流れる', () => {
  const state = quietState();
  const ctx = newContext();
  startWar(state, ctx, 'GER', 'FRA');
  applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'FRA' });
  assert.equal(applyCommand(state, ctx, { type: 'respondPeace', countryId: 'FRA', offerId: state.peaceOffers[0].id, accept: false }), null);
  assert.ok(atWar(state, 'GER', 'FRA'));
  assert.match(applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'FRA' }) ?? '', /もう一度/);
  // 相手からは申し込める。答えないと流れる
  assert.equal(applyCommand(state, ctx, { type: 'proposePeace', countryId: 'FRA', targetCountryId: 'GER' }), null);
  advance(state, BALANCE.PEACE_OFFER_DAYS + 1);
  assert.equal(state.peaceOffers.length, 0);
  assert.ok(atWar(state, 'GER', 'FRA'));
});

test('お互いに申し込むと、そのまま停戦になる', () => {
  const state = quietState();
  const ctx = newContext();
  startWar(state, ctx, 'GER', 'FRA');
  applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'FRA' });
  assert.equal(applyCommand(state, ctx, { type: 'proposePeace', countryId: 'FRA', targetCountryId: 'GER' }), null);
  assert.equal(atWar(state, 'GER', 'FRA'), false);
  assert.equal(state.peaceOffers.length, 0);
});

test('占領地はそのまま。相手の州を攻めていた師団は止まる', () => {
  const state = quietState();
  const ctx = newContext();
  clearDivisions(state);
  startWar(state, ctx, 'GER', 'FRA');
  const { from, to } = landBorder(state, 'GER', 'FRA');
  state.states[to].owner = 'GER'; // ドイツがフランスの州を1つ取った
  const back = landBorder(state, 'FRA', 'GER');
  const [atk] = spawn(state, 'FRA', 'infantry', back.from);
  applyCommand(state, ctx, { type: 'move', countryId: 'FRA', divisionIds: [atk], toStateId: back.to });
  advance(state, 1);
  applyCommand(state, ctx, { type: 'proposePeace', countryId: 'FRA', targetCountryId: 'GER' });
  applyCommand(state, ctx, { type: 'respondPeace', countryId: 'GER', offerId: state.peaceOffers[0].id, accept: true });
  assert.equal(state.states[to].owner, 'GER', '占領地が戻った');
  const d = state.divisions[atk];
  assert.equal(d.attacking, null);
  assert.equal(d.moveTo, null);
  assert.equal(d.goal, null);
  advance(state, 5);
  assert.equal(state.states[back.to].owner, 'GER', '停戦のあとに州を取った');
  void from;
});

test('（禁止の日数を決めたとき）停戦した相手とは、同盟国の戦争でも戦争にならない。戦争の提案もできない', () => {
  const saved = BALANCE.TRUCE_DAYS;
  (BALANCE as { TRUCE_DAYS: number }).TRUCE_DAYS = 180;
  try {
    const state = quietState();
    const ctx = newContext();
    state.countries.ITA.controller = 'ai';
    startWar(state, ctx, 'GER', 'FRA');
    applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'FRA' });
    applyCommand(state, ctx, { type: 'respondPeace', countryId: 'FRA', offerId: state.peaceOffers[0].id, accept: true });
    for (const c of ['GER', 'FRA', 'ENG'] as const) state.countries[c].controller = 'ai';
    formAlliance(state, ctx, 'FRA', 'ENG');
    formAlliance(state, ctx, 'GER', 'ITA');
    startWar(state, ctx, 'ITA', 'ENG');
    assert.ok(atWar(state, 'ITA', 'FRA'));
    assert.ok(atWar(state, 'GER', 'ENG'));
    assert.equal(atWar(state, 'GER', 'FRA'), false, '停戦中なのに同盟で戦争になった');
    assert.match(applyCommand(state, ctx, { type: 'proposeWar', countryId: 'SOV', targetCountryId: 'FRA', toCountryId: 'GER' }) ?? '', /停戦中/);
  } finally {
    (BALANCE as { TRUCE_DAYS: number }).TRUCE_DAYS = saved;
  }
});

test('AIの国：始まったばかり・勝っているなら断り、負けているなら受ける', () => {
  const state = quietState();
  const ctx = newContext();
  state.countries.POL.controller = 'ai';
  startWar(state, ctx, 'GER', 'POL');
  applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'POL' });
  assert.ok(atWar(state, 'GER', 'POL'), '始まったばかりなのに受けた');
  assert.ok(state.news.some((n) => n.kind === 'peace' && n.text.includes('断った')));

  // 時間がたち、ポーランドがドイツの州を取っている → 断る
  state.day += BALANCE.PEACE_MIN_WAR_DAYS + BALANCE.PEACE_RETRY_DAYS;
  const { to } = landBorder(state, 'POL', 'GER');
  state.states[to].owner = 'POL';
  applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'POL' });
  assert.ok(atWar(state, 'GER', 'POL'), '勝っているのに受けた');

  // ドイツがもっと取り返して、ポーランドが負けている → 受ける
  state.day += BALANCE.PEACE_RETRY_DAYS;
  state.states[to].owner = 'GER';
  const b = landBorder(state, 'GER', 'POL');
  state.states[b.to].owner = 'GER';
  assert.equal(applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'POL' }), null);
  assert.equal(atWar(state, 'GER', 'POL'), false);
  assert.equal(state.states[b.to].owner, 'GER');
});

test('AIの国は、人と戦って負けていると停戦を申し込んでくる', () => {
  const state = quietState();
  const ctx = newContext();
  state.countries.POL.controller = 'ai';
  startWar(state, ctx, 'GER', 'POL');
  const b = landBorder(state, 'GER', 'POL');
  state.states[b.to].owner = 'GER';
  let cmds = runFieldAI(state, 'POL', newFieldMemory());
  assert.equal(cmds.some((c) => c.type === 'proposePeace'), false, '始まってすぐに申し込んだ');
  state.day += BALANCE.PEACE_AI_ASK_DAYS;
  cmds = runFieldAI(state, 'POL', newFieldMemory());
  const ask = cmds.find((c) => c.type === 'proposePeace');
  assert.ok(ask);
  assert.equal(applyCommand(state, ctx, ask!), null);
  assert.equal(state.peaceOffers[0]?.to, 'GER');
  cmds = runFieldAI(state, 'POL', newFieldMemory());
  assert.equal(cmds.some((c) => c.type === 'proposePeace'), false, '答えを待たずにまた申し込んだ');
});

test('（禁止の日数を決めたとき）停戦中の相手は、AIの宣戦の候補から外れる', () => {
  const saved = BALANCE.TRUCE_DAYS;
  (BALANCE as { TRUCE_DAYS: number }).TRUCE_DAYS = 180;
  try {
    const state = quietState();
    const ctx = newContext();
    startWar(state, ctx, 'GER', 'FRA');
    applyCommand(state, ctx, { type: 'proposePeace', countryId: 'GER', targetCountryId: 'FRA' });
    applyCommand(state, ctx, { type: 'respondPeace', countryId: 'FRA', offerId: state.peaceOffers[0].id, accept: true });
    state.countries.GER.controller = 'ai';
    state.countries.GER.policy.warTargets = ['FRA'];
    const cmds = runFieldAI(state, 'GER', newFieldMemory());
    assert.equal(cmds.some((c) => c.type === 'declareWar' && c.targetCountryId === 'FRA'), false);
  } finally {
    (BALANCE as { TRUCE_DAYS: number }).TRUCE_DAYS = saved;
  }
});
