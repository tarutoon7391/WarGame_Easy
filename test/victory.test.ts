// 勝敗の決まり方（通常・サドンデス）
import assert from 'node:assert/strict';
import test from 'node:test';
import { BALANCE, END_DAY } from '../shared/constants';
import { isoToDay } from '../shared/dates';
import type { GameOver } from '../shared/types';
import { createInitialState } from '../server/src/game/state';
import { checkVictory } from '../server/src/game/tick';
import { buildStaticData } from '../server/src/game/view';

const make = (suddenDeath: boolean) => createInitialState({ roomId: 't', humanCountries: [], seed: 1, suddenDeath });

test('通常は1939年末に勝利点で終わる', () => {
  const s = make(false);
  s.day = END_DAY;
  checkVictory(s);
  assert.equal(s.gameOver?.reason, 'victoryPoints');
  assert.ok(s.news.some((n) => n.text.includes('1939年12月31日')));
});

test('サドンデスは1939年末では終わらず、主要国が1つの陣営だけになったら終わる', () => {
  const s = make(true);
  s.day = END_DAY + 30;
  checkVictory(s);
  assert.equal(s.gameOver, null, '1939年末で終わってしまった');
  assert.equal(buildStaticData(s).endDay, isoToDay(BALANCE.SUDDEN_DEATH_LIMIT));
  // ドイツとイタリアが同じ陣営で残り、ほかは降伏
  s.factions.push({ id: 'axis', name: '枢軸', members: ['GER', 'ITA'] });
  s.countries.GER.faction = 'axis';
  s.countries.ITA.faction = 'axis';
  for (const c of ['SOV', 'ENG', 'FRA', 'JAP', 'CHI']) s.countries[c].capitulated = true;
  checkVictory(s);
  assert.equal(s.gameOver, null, 'アメリカが残っているのに終わった');
  s.countries.USA.capitulated = true;
  checkVictory(s);
  const over = s.gameOver as GameOver | null;
  assert.equal(over?.reason, 'suddenDeath');
  assert.ok(['GER', 'ITA'].includes(over!.winner));
  assert.ok(s.news.some((n) => n.text.includes('サドンデス決着')));
});

test('人が選んだ小国も勝ち負けに数える：小国が残っていれば終わらず、同じ陣営に入るか降伏したら終わる', () => {
  const s = createInitialState({ roomId: 't', humanCountries: ['FIN'], seed: 1, suddenDeath: true });
  s.day = END_DAY + 30;
  for (const c of ['SOV', 'ENG', 'FRA', 'ITA', 'JAP', 'USA', 'CHI']) s.countries[c].capitulated = true;
  checkVictory(s);
  assert.equal(s.gameOver, null, '人のフィンランドが残っているのに終わった');
  // 同じ陣営に入れば、その陣営の勝ちで終わる
  s.factions.push({ id: 'north', name: '北方同盟', members: ['GER', 'FIN'] });
  s.countries.GER.faction = 'north';
  s.countries.FIN.faction = 'north';
  checkVictory(s);
  assert.equal((s.gameOver as GameOver | null)?.reason, 'suddenDeath');
});

test('人が選んだ小国が最後の1国になれば、その小国の勝ち。AIの小国は数えない', () => {
  const s = createInitialState({ roomId: 't', humanCountries: ['FIN'], seed: 1, suddenDeath: false });
  for (const c of ['SOV', 'ENG', 'FRA', 'ITA', 'JAP', 'USA', 'CHI', 'GER']) s.countries[c].capitulated = true;
  checkVictory(s);
  const over = s.gameOver as GameOver | null;
  assert.equal(over?.reason, 'conquest');
  assert.equal(over?.winner, 'FIN');
  // AIだけの試合では、小国がいくつ残っていても主要国が1つになれば終わる
  const t = make(false);
  for (const c of ['SOV', 'ENG', 'FRA', 'ITA', 'JAP', 'USA', 'CHI']) t.countries[c].capitulated = true;
  checkVictory(t);
  assert.equal((t.gameOver as GameOver | null)?.winner, 'GER');
});

test('人が選んだ小国は、終了日の勝利点でも1位になれる', () => {
  const s = createInitialState({ roomId: 't', humanCountries: ['FIN'], seed: 1, suddenDeath: false });
  for (const st of Object.values(s.states)) st.owner = 'FIN';
  s.day = END_DAY;
  checkVictory(s);
  assert.equal(s.gameOver?.reason, 'victoryPoints');
  assert.equal(s.gameOver?.winner, 'FIN');
});

test('サドンデスでも、打ち切りの日を過ぎたら勝利点で終わる', () => {
  const s = make(true);
  s.day = isoToDay(BALANCE.SUDDEN_DEATH_LIMIT);
  checkVictory(s);
  assert.equal(s.gameOver?.reason, 'victoryPoints');
  assert.ok(s.news.some((n) => n.text.includes('打ち切り')));
});

test('国家方針：どの主要国にも15個以上あり、前提の方針はすべて実在する', async () => {
  const { loadGameData } = await import('../server/src/data');
  const { MAJOR_IDS } = await import('../shared/constants');
  const fs = loadGameData().focuses;
  const ids = new Set(fs.map((f) => f.id));
  for (const id of MAJOR_IDS) assert.ok(fs.filter((f) => f.country === id).length >= 15, id);
  for (const f of fs) for (const r of [...f.requires, ...(f.requiresAny ?? []), ...(f.exclusive ?? [])]) assert.ok(ids.has(r), `${f.id} → ${r}`);
});
