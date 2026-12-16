import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALANCE } from '../shared/constants';
import { applyCommand } from '../server/src/game/commands';
import { canAlly, formAlliance } from '../server/src/game/diplomacy';
import { newContext } from '../server/src/game/events';
import { quietState } from './helpers';

test('同盟は上限の国数までで、それを超える申し込みや合流はできない', () => {
  assert.equal(BALANCE.ALLIANCE_MAX_MEMBERS, 3);
  const state = quietState();
  const ctx = newContext();
  assert.ok(formAlliance(state, ctx, 'GER', 'ITA'));
  assert.ok(formAlliance(state, ctx, 'GER', 'JAP'));
  assert.equal(state.factions[0].members.length, 3);
  // 4か国目は入れない
  assert.match(canAlly(state, 'GER', 'USA') ?? '', /3か国まで/);
  assert.match(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'USA', targetCountryId: 'ITA' }) ?? '', /3か国まで/);
  assert.equal(formAlliance(state, ctx, 'USA', 'JAP'), false);
  // 2か国どうしの陣営は合流できない（4か国になる）
  assert.ok(formAlliance(state, ctx, 'ENG', 'FRA'));
  assert.ok(formAlliance(state, ctx, 'SOV', 'CHI'));
  assert.match(canAlly(state, 'ENG', 'SOV') ?? '', /3か国まで/);
  // 1か国なら2か国の陣営に入れる
  assert.equal(canAlly(state, 'ENG', 'USA'), null);
});

test('上限に届くと、組めなくなった同盟の提案は取り消される', () => {
  const state = quietState();
  const ctx = newContext();
  state.countries.USA.controller = 'human';
  state.countries.GER.controller = 'human';
  assert.ok(formAlliance(state, ctx, 'GER', 'ITA'));
  assert.equal(applyCommand(state, ctx, { type: 'proposeAlliance', countryId: 'USA', targetCountryId: 'GER' }), null);
  assert.equal(state.proposals.length, 1);
  assert.ok(formAlliance(state, ctx, 'GER', 'JAP'));
  assert.equal(state.proposals.length, 0);
  assert.ok(state.news.some((n) => n.text.includes('取り消された')));
});
