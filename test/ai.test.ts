import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LLM_SETTINGS } from '../shared/constants';
import { sanitizePolicy } from '../server/src/ai/policy';
import { summarize } from '../server/src/ai/summary';
import { buildView } from '../server/src/game/view';
import { Room } from '../server/src/room';
import { quietState } from './helpers';

test('sanitizePolicy：不正な値は捨て、比率は合計1にそろえる', () => {
  const state = quietState();
  const prev = state.countries.GER.policy;
  const p = sanitizePolicy(
    state,
    'GER',
    {
      nextFocusId: 'sov_fyp', // 他国の方針
      productionRatio: { infantry: 2, tank: 2, factories: -5 },
      warTargets: ['FRA', 'GER', 'XXX', 'FRA'],
      allianceProposals: ['JAP'],
      allianceResponses: [{ from: 'ENG', accept: true }], // 提案されていない
      statement: 'あ'.repeat(200),
    },
    prev,
  );
  assert.ok(p);
  assert.equal(p!.nextFocusId, null);
  assert.deepEqual(p!.productionRatio, { infantry: 0.5, tank: 0.5, factories: 0 });
  assert.deepEqual(p!.warTargets, ['FRA']);
  assert.deepEqual(p!.allianceProposals, ['JAP']);
  assert.deepEqual(p!.allianceResponses, []);
  assert.ok([...p!.statement].length <= LLM_SETTINGS.STATEMENT_MAX);
});

test('sanitizePolicy：形が違えば null（前の方針を使い続ける）', () => {
  const state = quietState();
  assert.equal(sanitizePolicy(state, 'GER', null, state.countries.GER.policy), null);
  assert.equal(sanitizePolicy(state, 'GER', 'text', state.countries.GER.policy), null);
});

test('summarize は LLM に渡せる JSON を作る', () => {
  const state = quietState();
  const s = summarize(state, 'JAP');
  const json = JSON.stringify(s);
  assert.ok(json.length < 20000, `要約が大きすぎる: ${json.length}`);
  assert.ok(json.includes('JAP'));
});

test('buildView は乱数の状態などの内部情報を送らない', () => {
  const state = quietState();
  const v = buildView(state, 'GER') as unknown as Record<string, unknown>;
  assert.equal(v.rngState, undefined);
  assert.equal(v.nextId, undefined);
  assert.equal(v.viewer, 'GER');
  assert.ok(v.states && v.divisions);
});

test('AIだけのゲームが最後まで進み、勝者が決まる（モック作戦部）', () => {
  const room = new Room({ id: 'ai-only', humanCountries: [], seed: 3, llm: null });
  room.start(false);
  let guard = 0;
  while (!room.state.gameOver && guard++ < 2000) room.step();
  const st = room.state;
  assert.ok(st.gameOver, 'ゲームが終わらない');
  assert.ok(st.news.some((n) => n.kind === 'war'), '戦争が一度も起きていない');
  assert.ok(Object.values(st.countries).some((c) => c.policySource === 'mock'), 'モック方針が使われていない');
  room.dispose();
});
