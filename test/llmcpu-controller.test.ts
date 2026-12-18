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
  const log: ChatMessage[] = [];
  let now = 0;
  let cpu: LlmCpuController | null = null;
  const room = new Room({ id: 't', humanCountries: ['ENG'], seed: 2, llm: null, afterStaff: (_r, ev) => cpu?.afterStaff(ev) });
  cpu = new LlmCpuController(config, {
    getState: () => room.state,
    postChat: (id, channel, text) => chats.push({ id, channel, text }),
    chatLog: () => log,
    revertToTemplate: (id) => {
      reverted.push(id);
      room.staff.adopt(id);
    },
    now: () => now,
  });
  room.staff.muteStatements = (id) => cpu!.countries().includes(id);
  return { room, cpu, chats, reverted, log, tick: (ms: number) => (now += ms) };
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

/** テスト用：GER と人間の ENG を同じ同盟にする */
function allyGerEng(state: import('../shared/types').GameState): void {
  state.factions.push({ id: 'f-test', name: 'テスト同盟', members: ['GER', 'ENG'] });
  state.countries.GER.faction = 'f-test';
  state.countries.ENG.faction = 'f-test';
}

test('人間への一言：参謀の返事に入っていれば、追加の呼び出しなしで載せる（同盟チャットは人間の同盟国がいるときだけ）', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: ['ENG'], statement: '', chat_channel: 'ally', chat_text: '一緒にポーランドを攻めないか' });
  const { room, chats } = setup({ LLM_CPU_COUNTRIES: 'GER' });
  room.start(false);
  await flush();
  // 同盟に人間がいないので、同盟チャットには書かない
  assert.equal(chats.length, 0);
  assert.equal(sent.length, 1);

  const sent2: Sent[] = [];
  fakeApi(sent2, { attack: [], defend: [], ally: [], statement: '', chat_channel: 'ally', chat_text: '一緒にポーランドを攻めないか' });
  const b = setup({ LLM_CPU_COUNTRIES: 'GER' });
  allyGerEng(b.room.state);
  b.room.start(false);
  await flush();
  assert.equal(sent2.length, 1, 'チャットのための呼び出しは増えない');
  assert.deepEqual(b.chats, [{ id: 'GER', channel: 'ally', text: '一緒にポーランドを攻めないか' }]);
  // 要約に人間のプレイヤーの国が入っている
  assert.match(sent2[0].user, /人間のプレイヤーが動かす国: .*\(ENG\)/);
});

test('人間への一言：部屋全体で1分に1回まで', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '', chat_channel: 'all', chat_text: 'ごきげんよう' });
  const { room, chats } = setup({ LLM_CPU_COUNTRIES: 'GER,SOV,ITA' });
  room.start(false);
  await flush();
  assert.equal(sent.length, 3);
  assert.equal(chats.length, 1);
});

test('宣戦したら、人間の同盟国に同盟チャットで開戦日と相手を知らせる（API が使えなくても決まった文で）', async () => {
  setLlmTransportForTest(async () => {
    throw new Error('boom');
  });
  const { room, cpu, chats } = setup({ LLM_CPU_COUNTRIES: 'GER' });
  allyGerEng(room.state);
  room.state.declarations.push({ from: 'GER', to: 'POL', daysLeft: 20, total: 20 });
  cpu.afterStaff([{ kind: 'declarationReceived', country: 'POL', from: 'GER' }]);
  await flush();
  await flush();
  const notice = chats.find((c) => c.channel === 'ally');
  assert.ok(notice, '同盟チャットに知らせていない');
  assert.equal(notice.id, 'GER');
  assert.match(notice.text, /1936年1月21日にポーランドへ攻め込む/);
});

test('挨拶：人間が同盟に加わったら同盟チャットで挨拶、全体への挨拶には1か国だけ返す', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '' }, 'よく来てくれた、同志よ。');
  const { room, cpu, chats, tick } = setup({ LLM_CPU_COUNTRIES: 'GER,SOV' });
  room.start(false);
  await flush();
  cpu.afterStaff([]);
  allyGerEng(room.state);
  cpu.afterStaff([]);
  await flush();
  assert.deepEqual(chats, [{ id: 'GER', channel: 'ally', text: 'よく来てくれた、同志よ。' }]);
  tick(61_000);
  const hello: ChatMessage = { id: 2, channel: 'all', from: 'p1', name: 'たろう', countryId: 'ENG', text: 'みなさんよろしく！', at: 0, day: 0 };
  cpu.onHumanChat(hello);
  await flush();
  assert.equal(chats.filter((c) => c.channel === 'all').length, 1);
});

const human = (text: string, channel: ChatChannel = 'all'): ChatMessage => ({ id: 9, channel, from: 'p1', name: 'たろう', countryId: 'ENG', text, at: 0, day: 0 });

test('返事：自分から話した直後でも、名前で話しかけられたら返す', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '', chat_channel: 'all', chat_text: 'ごきげんよう' }, '何か用かね。');
  const { room, cpu, chats } = setup({ LLM_CPU_COUNTRIES: 'GER' });
  room.start(false);
  await flush();
  assert.deepEqual(chats, [{ id: 'GER', channel: 'all', text: 'ごきげんよう' }]);
  // 自分から話す間隔（3分）の中でも、話しかけには返す
  cpu.onHumanChat(human('ドイツさん、どういう意味？'));
  await flush();
  assert.deepEqual(chats[1], { id: 'GER', channel: 'all', text: '何か用かね。' });
});

test('返事：続けて話しかけられたら覚えておき、間隔が空いたら返す', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '' }, '承知した。');
  const { room, cpu, chats, tick } = setup({ LLM_CPU_COUNTRIES: 'GER' });
  room.start(false);
  await flush();
  cpu.onHumanChat(human('ドイツ、聞こえる？'));
  await flush();
  cpu.onHumanChat(human('ドイツ、もう一つ質問'));
  await flush();
  assert.equal(chats.length, 1);
  tick(21_000);
  cpu.afterStaff([]);
  await flush();
  assert.equal(chats.length, 2);
  assert.ok(sent.at(-1)!.user.includes('もう一つ質問'));
});

test('返事：よく使う呼び方（中国・英国・米国など）でも話しかけられたと分かる', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '' });
  const { room, cpu, chats } = setup({ LLM_CPU_COUNTRIES: 'CHI,USA' });
  room.start(false);
  await flush();
  cpu.onHumanChat(human('中国さん元気？'));
  cpu.onHumanChat(human('米国はどうする？'));
  await flush();
  assert.deepEqual(chats.map((c) => c.id).sort(), ['CHI', 'USA']);
});

test('返事：同盟チャットは名前が無くても、同盟の CPU 国が1か国だけ返す', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '' }, '心得た。');
  const { room, cpu, chats } = setup({ LLM_CPU_COUNTRIES: 'GER,SOV' });
  room.start(false);
  await flush();
  allyGerEng(room.state);
  cpu.onHumanChat(human('どこ攻めますか？', 'ally'));
  await flush();
  assert.deepEqual(chats, [{ id: 'GER', channel: 'ally', text: '心得た。' }]);
});

test('名前なしの全体チャット：CPU 国のうち1か国だけ返す。30秒以内の2回目には返さない', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '' }, '考えておこう。');
  const { room, cpu, chats, tick } = setup({ LLM_CPU_COUNTRIES: 'GER,SOV' });
  room.start(false);
  await flush();
  cpu.onHumanChat(human('誰か一緒に攻めない？'));
  await flush();
  assert.equal(chats.length, 1);
  assert.ok(sent.at(-1)!.user.includes('名前で呼んでいません'));
  cpu.onHumanChat(human('返事ちょうだい'));
  await flush();
  assert.equal(chats.length, 1);
  tick(31_000);
  cpu.onHumanChat(human('返事ちょうだい'));
  await flush();
  assert.equal(chats.length, 2);
});

test('名前なしの全体チャット：少し前に話した CPU 国が、会話の続きとして返す', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '' }, 'そういうことだ。');
  const { room, cpu, chats, log } = setup({ LLM_CPU_COUNTRIES: 'GER,SOV' });
  room.start(false);
  await flush();
  log.push({ id: 1, channel: 'all', from: 'cpu:SOV', name: 'ソ連', countryId: 'SOV', text: '同志諸君、団結せよ。', at: 0, day: 0 });
  cpu.onHumanChat(human('どういう意味？'));
  await flush();
  assert.deepEqual(chats.map((c) => c.id), ['SOV']);
});

test('名前なしの全体チャット：人間どうしの話や、テンプレの国への呼びかけには口をはさまない', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '' });
  const { room, cpu, chats, log } = setup({ LLM_CPU_COUNTRIES: 'GER' });
  room.start(false);
  await flush();
  log.push({ id: 1, channel: 'all', from: 'p2', name: 'じろう', countryId: null, text: 'やあ', at: 0, day: 0 });
  cpu.onHumanChat(human('じろうさんどう思う？'));
  cpu.onHumanChat(human('ポーランドさん元気？'));
  await flush();
  assert.equal(chats.length, 0);
  // 話題に出ただけならテンプレの国でも返す
  cpu.onHumanChat(human('ポーランドを攻めたいな'));
  await flush();
  assert.equal(chats.length, 1);
});

test('名前なしの全体チャット：口をはさむと不自然なら「-」で返事しない', async () => {
  const sent: Sent[] = [];
  fakeApi(sent, { attack: [], defend: [], ally: [], statement: '' }, '-');
  const { room, cpu, chats } = setup({ LLM_CPU_COUNTRIES: 'GER' });
  room.start(false);
  await flush();
  cpu.onHumanChat(human('今日は眠いな'));
  await flush();
  assert.equal(sent.filter((s) => !s.tool).length, 1);
  assert.equal(chats.length, 0);
});
