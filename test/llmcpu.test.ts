// LLM CPU国（試作）の部品のテスト。本物の API は呼ばない
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { RoomCallBudget } from '../server/src/llmcpu/budget';
import { LLM_CPU_DEFAULTS, readLlmCpuConfig, startupLine } from '../server/src/llmcpu/config';
import { askLlm, initLlmClient, llmCpuStats, resetLlmClientForTest, setLlmTransportForTest, testConnection } from '../server/src/llmcpu/llmClient';
import { neighborsOf, visibleSummary } from '../server/src/llmcpu/visibleSummary';
import { quietState } from './helpers';

const ON = { LLM_CPU_ENABLED: '1', ANTHROPIC_API_KEY: 'dummy-for-test' };

function okMessage(content: Anthropic.ContentBlock[]): Anthropic.Message {
  return { id: 'm', type: 'message', role: 'assistant', model: 'x', content, stop_reason: 'end_turn', stop_sequence: null, usage: {} as Anthropic.Usage } as Anthropic.Message;
}

afterEach(() => {
  setLlmTransportForTest(null);
  resetLlmClientForTest();
});

test('設定：既定はオフ。スイッチとキーの両方があるときだけ有効', () => {
  const off = readLlmCpuConfig({});
  assert.equal(off.enabled, false);
  assert.equal(startupLine(off), 'LLM CPU: 無効（LLM_CPU_ENABLED がオフ）');
  const noKey = readLlmCpuConfig({ LLM_CPU_ENABLED: '1' });
  assert.equal(noKey.enabled, false);
  assert.match(startupLine(noKey), /ANTHROPIC_API_KEY がない/);
  const on = readLlmCpuConfig(ON);
  assert.equal(on.enabled, true);
  assert.equal(on.model, 'claude-haiku-5-5');
  assert.equal(on.count, 2);
  assert.equal(readLlmCpuConfig({ ...ON, LLM_CPU_COUNT: '20' }).count, 8);
  assert.equal(readLlmCpuConfig({ ...ON, LLM_MODEL: 'claude-sonnet-5-5' }).model, 'claude-sonnet-5-5');
  // none で部屋の上限なし
  const unlimited = readLlmCpuConfig({ ...ON, LLM_CPU_ROOM_CALL_LIMIT: 'none' });
  assert.equal(unlimited.roomCallLimit, Infinity);
  assert.match(startupLine(unlimited), /1部屋の上限なし/);
  // 起動ログにキーの値は出ない
  assert.ok(!startupLine(on).includes('dummy-for-test'));
});

test('llmClient：スイッチオフなら API を呼ばずに「何もしない」結果を返す', async () => {
  let called = 0;
  setLlmTransportForTest(async () => {
    called++;
    return okMessage([]);
  });
  initLlmClient(readLlmCpuConfig({}));
  const r = await askLlm({ system: 's', user: 'u', maxTokens: 100 });
  assert.equal(r.ok, false);
  assert.equal(called, 0);
});

test('llmClient：文章とツールの答えを受け取れる', async () => {
  initLlmClient(readLlmCpuConfig(ON));
  setLlmTransportForTest(async () => okMessage([{ type: 'text', text: 'こんにちは', citations: null } as Anthropic.TextBlock]));
  const t = await askLlm({ system: 's', user: 'u', maxTokens: 100 });
  assert.deepEqual(t, { ok: true, value: 'こんにちは' });
  const tool: Anthropic.Tool = { name: 'plan', description: 'd', input_schema: { type: 'object', properties: {} } };
  setLlmTransportForTest(async () => okMessage([{ type: 'tool_use', id: 't', name: 'plan', input: { a: 1 } } as Anthropic.ToolUseBlock]));
  const j = await askLlm({ system: 's', user: 'u', maxTokens: 100, tool });
  assert.deepEqual(j, { ok: true, value: { a: 1 } });
});

test('llmClient：でたらめなキー（401）なら再起動まで止まる。例外は投げない', async () => {
  initLlmClient(readLlmCpuConfig(ON));
  let called = 0;
  setLlmTransportForTest(async () => {
    called++;
    throw new Anthropic.AuthenticationError(401, { type: 'error', error: { type: 'authentication_error', message: 'x' } }, 'x', new Headers());
  });
  const r1 = await askLlm({ system: 's', user: 'u', maxTokens: 100 });
  assert.deepEqual(r1, { ok: false, reason: 'APIキーが無効' });
  const r2 = await askLlm({ system: 's', user: 'u', maxTokens: 100 });
  assert.equal(r2.ok, false);
  assert.equal(called, 1);
  assert.equal(llmCpuStats.stopped, 'APIキーが無効');
});

test('llmClient：応答が遅ければタイムアウト。続けて失敗したらしばらく呼ばない', async () => {
  initLlmClient({ ...readLlmCpuConfig(ON), timeoutMs: 20 });
  let called = 0;
  setLlmTransportForTest(async () => {
    called++;
    return await new Promise<Anthropic.Message>(() => {}); // 返事が来ない
  });
  for (let i = 0; i < LLM_CPU_DEFAULTS.FAIL_STREAK; i++) {
    const r = await askLlm({ system: 's', user: 'u', maxTokens: 100 });
    assert.deepEqual(r, { ok: false, reason: 'タイムアウト' });
  }
  const after = await askLlm({ system: 's', user: 'u', maxTokens: 100 });
  assert.equal(after.ok, false);
  assert.match((after as { reason: string }).reason, /休止中/);
  assert.equal(called, LLM_CPU_DEFAULTS.FAIL_STREAK);
});

test('接続テスト：成功/失敗と理由だけ返す', async () => {
  initLlmClient(readLlmCpuConfig(ON));
  setLlmTransportForTest(async () => okMessage([{ type: 'text', text: 'OK', citations: null } as Anthropic.TextBlock]));
  assert.equal((await testConnection()).ok, true);
  setLlmTransportForTest(async () => {
    throw new Anthropic.APIConnectionError({ message: 'down' });
  });
  assert.deepEqual(await testConnection(), { ok: false, reason: 'APIにつながらない' });
  initLlmClient(readLlmCpuConfig({ LLM_CPU_ENABLED: '1' }));
  assert.deepEqual(await testConnection(), { ok: false, reason: 'ANTHROPIC_API_KEY がない' });
});

test('部屋ごとの上限：使い切ったら false、知らせるのは1回だけ', () => {
  const b = new RoomCallBudget(2);
  assert.equal(b.take(), true);
  assert.equal(b.shouldAnnounceExhausted(), false);
  assert.equal(b.take(), true);
  assert.equal(b.take(), false);
  assert.equal(b.exhausted, true);
  assert.equal(b.shouldAnnounceExhausted(), true);
  assert.equal(b.shouldAnnounceExhausted(), false);
  const free = new RoomCallBudget(Infinity);
  for (let i = 0; i < 1000; i++) assert.equal(free.take(), true);
});

test('要約：国境を接していない国の戦力は入れない', () => {
  const state = quietState();
  const near = neighborsOf(state, 'GER');
  assert.ok(near.length > 0);
  const text = visibleSummary(state, 'GER');
  assert.match(text, /自国 ドイツ|自国 .*\(GER\)/);
  // ドイツと国境を接していない主要国（日本・アメリカ）の戦力は出ない（人間が動かす国としての名前だけは出てよい）
  for (const far of ['JAP', 'USA'] as const) {
    if (!near.includes(far)) assert.ok(!new RegExp(`\\(${far}\\)［`).test(text), `${far} の戦力が要約に入っている`);
  }
  assert.ok(text.length < 3000);
});
