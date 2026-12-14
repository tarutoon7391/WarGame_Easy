// 複数人ルーム（ロビー・国の取り合い・開始・退出）のテスト
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { MATCH_SETTINGS } from '../shared/constants';
import type { CountryId } from '../shared/types';
import { Match, newCode, normalizeCode, normalizeName, type Player } from '../server/src/match';
import { Room } from '../server/src/room';

const rooms: Room[] = [];
after(() => rooms.forEach((r) => r.dispose()));

function makeRoom(code: string) {
  return (humans: CountryId[]) => {
    const room = new Room({ id: code, humanCountries: humans, llm: null, seed: 7 });
    room.start(false); // 時計は動かさない
    rooms.push(room);
    return room;
  };
}

function player(m: Match, name: string): Player {
  const p = m.addPlayer(name);
  assert.equal(typeof p, 'object', `参加できるはず: ${p}`);
  return p as Player;
}

describe('ルームの基本', () => {
  it('招待コードは決まった文字だけで5文字。重複しない', () => {
    const used = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const code = newCode((c) => used.has(c));
      assert.equal(code.length, MATCH_SETTINGS.CODE_LENGTH);
      assert.ok([...code].every((ch) => MATCH_SETTINGS.CODE_CHARS.includes(ch)));
      assert.ok(!used.has(code));
      used.add(code);
    }
  });

  it('コードは小文字・空白・ハイフンを直して受け付ける', () => {
    assert.equal(normalizeCode(' ab-3kd '), 'AB3KD');
    assert.equal(normalizeCode(undefined), '');
  });

  it('名前：空なら「名無し」、長すぎたら切る、かぶったら番号を付ける', () => {
    assert.equal(normalizeName('   '), '名無し');
    assert.equal(normalizeName(123), '名無し');
    assert.equal([...normalizeName('あ'.repeat(30))].length, MATCH_SETTINGS.NAME_MAX);
    const m = new Match('AAAAA');
    player(m, 'たると');
    assert.equal(player(m, 'たると').name, 'たると2');
    assert.equal(player(m, 'たると').name, 'たると3');
  });

  it('最初に入った人がホスト。MAX_PLAYERS 人で満員', () => {
    const m = new Match('AAAAA');
    const a = player(m, 'A');
    for (let i = 0; i < MATCH_SETTINGS.MAX_PLAYERS - 1; i++) player(m, `P${i}`);
    assert.equal(m.hostId, a.id);
    assert.match(String(m.addPlayer('あふれた人')), /満員/);
  });
});

describe('国の取り合い', () => {
  it('ほかの人が選んだ国は選べない。手放したら選べる', () => {
    const m = new Match('AAAAA');
    const a = player(m, 'A');
    const b = player(m, 'B');
    assert.equal(m.pick(a.id, 'GER'), null);
    assert.match(String(m.pick(b.id, 'GER')), /Aさんが選んでいます/);
    assert.equal(m.pick(a.id, 'SOV'), null); // 乗り換え
    assert.equal(m.pick(b.id, 'GER'), null);
    assert.equal(m.pick(b.id, null), null);
    assert.equal(b.countryId, null);
  });

  it('同じ国を選び直しても問題ない', () => {
    const m = new Match('AAAAA');
    const a = player(m, 'A');
    assert.equal(m.pick(a.id, 'ENG'), null);
    assert.equal(m.pick(a.id, 'ENG'), null);
  });
});

describe('ゲーム開始', () => {
  it('ホストだけが始められる。国を選んでいない人がいると始められない', () => {
    const m = new Match('BBBBB');
    const a = player(m, 'A');
    const b = player(m, 'B');
    m.pick(a.id, 'GER');
    assert.match(String(m.start(b.id, makeRoom(m.code))), /ホストだけ/);
    assert.match(String(m.start(a.id, makeRoom(m.code))), /Bさんが国を選んでいません/);
    m.pick(b.id, 'FRA');
    assert.equal(m.start(a.id, makeRoom(m.code)), null);
    assert.equal(m.phase, 'playing');
    const c = m.room!.state.countries;
    assert.equal(c.GER.controller, 'human');
    assert.equal(c.FRA.controller, 'human');
    assert.equal(c.SOV.controller, 'ai');
    assert.equal(c.ENG.controller, 'ai');
    assert.equal(c.JAP.controller, 'ai');
  });

  it('国を選ばずに切断している人は、開始のときに外れる', () => {
    const m = new Match('CCCCC');
    const a = player(m, 'A');
    const b = player(m, 'B');
    m.pick(a.id, 'JAP');
    m.setConnected(b.id, false);
    assert.equal(m.start(a.id, makeRoom(m.code)), null);
    assert.deepEqual(
      m.players.map((p) => p.name),
      ['A'],
    );
  });

  it('始まったあとは参加も国の変更もできない', () => {
    const m = new Match('DDDDD');
    const a = player(m, 'A');
    m.pick(a.id, 'SOV');
    m.start(a.id, makeRoom(m.code));
    assert.match(String(m.addPlayer('遅刻')), /始まって/);
    assert.match(String(m.pick(a.id, 'GER')), /変えられません/);
  });
});

describe('退出・ホスト', () => {
  it('ホストが抜けたら、つながっている次の人がホストになる', () => {
    const m = new Match('EEEEE');
    const a = player(m, 'A');
    const b = player(m, 'B');
    const c = player(m, 'C');
    m.setConnected(b.id, false);
    m.removePlayer(a.id);
    assert.equal(m.hostId, c.id);
    m.removePlayer(c.id);
    assert.equal(m.hostId, b.id); // 切断中しか残っていなければその人
    m.removePlayer(b.id);
    assert.ok(m.empty);
    assert.equal(m.hostId, null);
  });

  it('ゲーム中に抜けた国は AI が引き継ぎ、次の日から AI が命令を出す', () => {
    const m = new Match('FFFFF');
    const a = player(m, 'A');
    const b = player(m, 'B');
    m.pick(a.id, 'GER');
    m.pick(b.id, 'ENG');
    m.start(a.id, makeRoom(m.code));
    const room = m.room!;
    const eng = room.state.countries.ENG;
    assert.equal(eng.controller, 'human');
    room.runDays(5);
    assert.equal(eng.productionQueue.length + eng.constructionQueue.length, 0, '人間の国は勝手に動かない');

    m.removePlayer(b.id);
    assert.equal(eng.controller, 'ai');
    assert.equal(eng.policySource, 'mock', '作戦部の方針がすぐ入る');
    assert.ok(room.state.news.some((n) => n.text.includes('Bが退出') && n.text.includes('AIが引き継ぐ')));
    room.runDays(3);
    assert.ok(eng.productionQueue.length + eng.constructionQueue.length > 0, 'AI が生産・建設を始める');
    assert.equal(room.state.countries.GER.controller, 'human', 'ほかの人の国はそのまま');
  });

  it('速度・一時停止はホストだけ。ホストが切断中ならほかの人も操作できる', () => {
    const m = new Match('GGGGG');
    const a = player(m, 'A');
    const b = player(m, 'B');
    assert.ok(m.canControl(a.id));
    assert.ok(!m.canControl(b.id));
    m.setConnected(a.id, false);
    assert.ok(m.canControl(b.id));
  });

  it('画面に送る形に token は入らない', () => {
    const m = new Match('HHHHH');
    const a = player(m, 'A');
    const v = m.view(a.id);
    assert.equal(v.you, a.id);
    assert.equal(v.players[0].host, true);
    assert.ok(!JSON.stringify(v).includes(a.token));
  });
});

it('IF世界線の設定：最初はON。変えられるのはホストだけで、ロビーの間だけ', () => {
  const m = new Match('WWWWW');
  const host = m.addPlayer('ほすと') as Player;
  const guest = m.addPlayer('げすと') as Player;
  assert.equal(m.view(host.id).ifRoutes, true);
  assert.ok(m.setOption(guest.id, { ifRoutes: false }), 'ホスト以外は変えられない');
  assert.equal(m.ifRoutes, true);
  assert.equal(m.setOption(host.id, { ifRoutes: false }), null);
  assert.equal(m.view(guest.id).ifRoutes, false);
  assert.equal(m.setOption(host.id, { ifRoutes: 'yes' }), null, '変な値は無視');
  assert.equal(m.ifRoutes, false);
});

it('サドンデスの設定：最初はなし。ホストだけがロビーで変えられる', () => {
  const m = new Match('SSSSS');
  const host = m.addPlayer('ほすと') as Player;
  const guest = m.addPlayer('げすと') as Player;
  assert.equal(m.view(host.id).suddenDeath, false);
  assert.ok(m.setOption(guest.id, { suddenDeath: true }));
  assert.equal(m.suddenDeath, false);
  assert.equal(m.setOption(host.id, { suddenDeath: true }), null);
  assert.equal(m.view(guest.id).suddenDeath, true);
});

describe('チャット', () => {
  it('世界は全員に、同盟は同じ同盟の人だけに届く', async () => {
  const { formAlliance } = await import('../server/src/game/diplomacy');
  const { newContext } = await import('../server/src/game/events');
  const m = new Match('CHAT1');
  const a = m.addPlayer('あ') as { id: string };
  const b = m.addPlayer('い') as { id: string };
  const c = m.addPlayer('う') as { id: string };
  m.pick(a.id, 'GER');
  m.pick(b.id, 'ITA');
  m.pick(c.id, 'FRA');
  m.start(a.id, (humans) => new Room({ id: 'CHAT1', humanCountries: humans, llm: null }));
  m.room!.dispose();
  assert.equal(typeof m.postChat(a.id, 'ally', 'やあ'), 'string', '同盟がないと同盟チャットは使えない');
  formAlliance(m.room!.state, newContext(), 'GER', 'ITA');
  const r = m.postChat(a.id, 'ally', '一緒に行こう');
  assert.notEqual(typeof r, 'string');
  assert.deepEqual((r as { to: string[] }).to.sort(), [a.id, b.id].sort());
  await new Promise((res) => setTimeout(res, 450));
  m.postChat(c.id, 'all', 'こんにちは');
  assert.equal(m.chatHistory(c.id).length, 1, 'フランスには同盟チャットが見えない');
  assert.equal(m.chatHistory(b.id).length, 2);
});
});
