// LLM CPU国の司令塔のテスト。本物の API の代わりに決まった返事を返す
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import type Anthropic from '@anthropic-ai/sdk';
import type { ChatChannel, ChatMessage, CountryId } from '../shared/types';
import { readLlmCpuConfig } from '../server/src/llmcpu/config';
import { LlmCpuController } from '../server/src/llmcpu/controller';
import { initLlmClient, resetLlmClientForTest, setLlmTransportForTest } from '../server/src/llmcpu/llmClient';
import { Room } from '../server/src/room';

const ON = { LLM_CPU_ENABLED: '1', ANTHROPIC_API_KEY: 'dummy-for-test' };
const flush = () => new Promise((r) => setTimeout(r, 0));

type Sent = { tool: boolean; user: string };

function fakeApi(sent: Sent[], strategy: Record<string, unknown>, chat = 'わが国は動じない。') {
  setLlmTransportForTest(async (req) => {
    const tool = !!req.tools?.length;
    sent.push({ tool, user: String(req.messages[0].content) });
    const content = tool
      ? [{ type: 'tool_use', id: 't', name: 'set_strategy', input: strategy } as Anthropic.ToolUseBlock]
      : [{ type: 'text', text: chat, citations: null } as Anthropic.TextBlock];
    return { id: 'm', type: 'message', role: 'assistant', model: 'x', content, stop_reason: tool ? 'tool_use' : 'end_turn', stop_sequence: null, usage: {} as Anthropic.Usage } as Anthropic.Message;
  });
}

function setup(env: Record<string, string> = {}) {
  const config = readLlmCpuConfig({ ...ON, ...env });
  initLlmClient(config);
  const chats: { id: CountryId; channel: ChatChannel; text: string }[] = [];
  const reverted: CountryId[] = [];
  let now = 0;
  let cpu: LlmCpuController | null = null;
  const room = new Room({ id: 't', humanCountries: ['ENG'], seed: 2, llm: null, afterStaff: (_r, ev) => cpu?.afterStaff(ev) });
  cpu = new LlmCpuController(config, {
    getState: () => room.state,
    postChat: (id, channel, text) => chats.push({ id, channel, text }),
    chatLog: () => [],
    revertToTemplate: (id) => {
      reverted.push(id);
      room.staff.adopt(id);
    },
    now: () => now,
  });
  room.staff.muteStatements = (id) => cpu!.countries().includes(id);
  return { room, cpu, chats, reverted, tick: (ms: number) => (now += ms) };
}

afterEach(() => {
  setLlmTransportForTest(null);
  resetLlmClientForTest();
});

test('国の選び方：指定なしは先頭2か国、指定と all も効く', () => {
  assert.deepEqual(setup().cpu.countries(), ['GER', 'SOV']);
  assert.deepEqual(setup({ LLM_CPU_COUNTRIES: 'ita,jap' }).cpu.countries(), ['ITA', 'JAP']);
  // ENG は人間なので外れる
  assert.deepEqual(setup({ LLM_CPU_COUNTRIES: 'all' }).cpu.countries().length, 7);
});

test('参謀：方針が攻める相手・守る相手に入り、テンプレに上書きされても重ね直す', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: ['POL', 'GER'], defend: ['FRA'], ally: ['ITA'], statement: '東方に生存圏を！' });
  const { room } = setup({ LLM_CPU_COUNTRIES: 'GER' });
  room.start(false);
  await flush();
  const ger = room.state.countries.GER;
  assert.equal(sent.length, 1);
  assert.equal(ger.policySource, 'llm');
  assert.deepEqual(ger.policy.warTargets, ['POL']);
  assert.deepEqual(ger.policy.guardTargets, ['FRA']);
  assert.ok(room.state.news.some((n) => n.text.includes('東方に生存圏を！')));
  // 2か月進めても何も起きていなければ参謀は呼ばれない。テンプレが方針を出し直しても重ね直す
  room.runDays(70);
  await flush();
  assert.ok(sent.filter((s) => s.tool).length <= 3);
  assert.deepEqual(ger.policy.guardTargets, ['FRA']);
  assert.equal(ger.policySource, 'llm');
});

test('参謀：要約に国境を接していない国の戦力は入らない', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '' });
  const { room } = setup({ LLM_CPU_COUNTRIES: 'GER' });
  room.start(false);
  await flush();
  assert.ok(!sent[0].user.includes('(JAP)'));
  assert.ok(!sent[0].user.includes('(USA)'));
});

test('チャット係：名前で話しかけられたら返事、間隔の上限あり、CPUの発言には反応しない', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '' });
  const { room, cpu, chats, tick } = setup({ LLM_CPU_COUNTRIES: 'GER', LLM_CPU_CHAT_INTERVAL_SEC: '60' });
  room.start(false);
  await flush();
  const msg = (text: string, countryId: CountryId | null = 'ENG'): ChatMessage => ({ id: 1, channel: 'all', from: 'p1', name: 'たろう', countryId, text, at: 0, day: 0 });
  cpu.onHumanChat(msg('フランスさん元気？'));
  await flush();
  assert.equal(chats.length, 0);
  cpu.onHumanChat(msg('ドイツはどう出る？'));
  await flush();
  assert.equal(chats.length, 1);
  assert.equal(chats[0].id, 'GER');
  // 間隔の上限
  cpu.onHumanChat(msg('ドイツ、返事して'));
  await flush();
  assert.equal(chats.length, 1);
  tick(61_000);
  cpu.onHumanChat(msg('GER?'));
  await flush();
  assert.equal(chats.length, 2);
  // 同盟チャットは同じ同盟でないと見えない
  tick(61_000);
  cpu.onHumanChat({ ...msg('ドイツへ'), channel: 'ally' });
  await flush();
  assert.equal(chats.length, 2);
});

test('部屋の上限：使い切ったらテンプレに戻り、それ以上呼ばない', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: ['POL'], defend: [], ally: [], statement: '' });
  const { room, reverted } = setup({ LLM_CPU_COUNTRIES: 'GER,SOV', LLM_CPU_ROOM_CALL_LIMIT: '1' });
  room.start(false);
  await flush();
  assert.equal(sent.length, 1);
  assert.deepEqual(reverted, ['GER', 'SOV']);
  assert.equal(room.state.countries.GER.policySource, 'mock');
  room.runDays(40);
  await flush();
  assert.equal(sent.length, 1);
});

test('API が失敗し続けてもゲームは進み、テンプレのまま動く', async () => {
  setLlmTransportForTest(async () => {
    throw new Error('boom');
  });
  const { room } = setup({ LLM_CPU_COUNTRIES: 'all' });
  room.start(false);
  room.runDays(120);
  await flush();
  assert.ok(room.state.day >= 120);
  assert.notEqual(room.state.countries.GER.policySource, 'llm');
});
