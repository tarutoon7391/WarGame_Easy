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

test('小国にも国家方針が8個あり、人間が進められる', () => {
  const list = focusesOf('POL');
  assert.equal(list.length, 8);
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
