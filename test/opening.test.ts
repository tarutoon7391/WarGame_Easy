// 試合開始から1か月は宣戦できず、AIどうしの同盟も組めない
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE, MAJOR_IDS } from '../shared/constants';
import { newFieldMemory, runFieldAI } from '../server/src/ai/field';
import { applyCommand } from '../server/src/game/commands';
import { newContext } from '../server/src/game/events';
import { quietState } from './helpers';

test('開始1か月は人の国も宣戦できず、理由に解禁日が出る。2月1日から宣戦できる', () => {
  const state = quietState();
  const ctx = newContext();
  assert.equal(BALANCE.OPENING_PEACE_DAYS, 31);
  const reason = applyCommand(state, ctx, { type: 'declareWar', countryId: 'GER', targetCountryId: 'FRA' });
  assert.match(reason ?? '', /1か月は宣戦できません/);
  assert.match(reason ?? '', /1936年2月1日/);
  assert.match(reason ?? '', /あと31日/);
  state.day = BALANCE.OPENING_PEACE_DAYS - 1; // 1月31日
  assert.match(applyCommand(state, ctx, { type: 'declareWar', countryId: 'GER', targetCountryId: 'FRA' }) ?? '', /あと1日/);
  assert.equal(state.declarations.length, 0);
  state.day = BALANCE.OPENING_PEACE_DAYS; // 2月1日
  assert.equal(applyCommand(state, ctx, { type: 'declareWar', countryId: 'GER', targetCountryId: 'FRA' }), null);
  assert.equal(state.declarations.length, 1);
});

test('開始1か月はAIの国も宣戦できない（小国への宣戦も）', () => {
  const state = quietState();
  const ctx = newContext();
  state.countries.GER.controller = 'ai';
  assert.ok(applyCommand(state, ctx, { type: 'declareWar', countryId: 'GER', targetCountryId: 'AUS' }));
  assert.equal(state.declarations.length, 0);
});

test('開始1か月はAIどうしの同盟の申し込みも受諾もできない。人が入る同盟は組める', () => {
  const state = quietState();
  const ctx = newContext();
  state.countries.GER.controller = 'ai';
  state.countries.ITA.controller = 'ai';
  state.countries.JAP.controller = 'ai';
  // AI → AI の申し込みは断られる
  assert.match(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'GER', targetCountryId: 'ITA' }) ?? '', /AIの国どうしで同盟を組めません/);
  assert.equal(state.proposals.length, 0);
  // もし提案が残っていても（人の国がAIに代わったときなど）、AIどうしでは受けられない
  state.proposals.push({ from: 'GER', to: 'JAP', day: 0 });
  assert.match(applyCommand(state, ctx, { type: 'respondAlliance', countryId: 'JAP', fromCountryId: 'GER', accept: true }) ?? '', /AIの国どうし/);
  assert.equal(state.factions.length, 0);
  // 人 → AI はふだんどおり組める
  assert.equal(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'FRA', targetCountryId: 'ITA' }), null);
  assert.equal(applyCommand(state, ctx, { type: 'respondAlliance', countryId: 'ITA', fromCountryId: 'FRA', accept: true }), null);
  assert.equal(state.factions.length, 1);
  // 2月1日からはAIどうしも組める
  state.day = BALANCE.OPENING_PEACE_DAYS;
  assert.equal(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'GER', targetCountryId: 'JAP' }), null);
  assert.equal(applyCommand(state, ctx, { type: 'respondAlliance', countryId: 'JAP', fromCountryId: 'GER', accept: true }), null);
  assert.equal(state.factions.length, 2);
});

test('AIの作戦は開始1か月のあいだ宣戦もAIどうしの同盟の申し込みも出さず、明けたら出す', () => {
  const state = quietState();
  for (const id of MAJOR_IDS) {
    state.countries[id].controller = 'ai';
    state.countries[id].policy.warTargets = MAJOR_IDS.filter((x) => x !== id);
    state.countries[id].policy.allianceProposals = MAJOR_IDS.filter((x) => x !== id);
  }
  const cmdsOf = () => MAJOR_IDS.flatMap((id) => runFieldAI(state, id, newFieldMemory()));
  const early = cmdsOf();
  assert.equal(early.filter((c) => c.type === 'declareWar' || c.type === 'proposeAlliance').length, 0);
  state.day = BALANCE.OPENING_PEACE_DAYS;
  const later = cmdsOf();
  assert.ok(later.some((c) => c.type === 'proposeAlliance'), '明けたあとは同盟を申し込む');
});
