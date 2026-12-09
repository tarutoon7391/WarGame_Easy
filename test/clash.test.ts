// 同じ道を向かい合って進む敵どうしは、すれ違わずに激突する
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Command, DivisionType, GameState } from '../shared/types';
import { startWar } from '../server/src/game/diplomacy';
import { newContext } from '../server/src/game/events';
import { neighbors } from '../server/src/game/graph';
import { runDay } from '../server/src/game/tick';
import { clearDivisions, landBorder, quietState, spawn } from './helpers';

type Opts = { seed?: number; ger?: [DivisionType, number]; fra?: [DivisionType, number]; fraDelay?: number; days?: number };

/** 独（X）と仏（Y）がお互いの州へ攻め込む。毎日の戦闘を記録する */
function headOn(o: Opts = {}) {
  const state = quietState(o.seed ?? 7);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'FRA');
  const { from: X, to: Y } = landBorder(state, 'GER', 'FRA');
  const [gt, gn] = o.ger ?? ['infantry', 2];
  const [ft, fn] = o.fra ?? ['infantry', 2];
  const ger = spawn(state, 'GER', gt, X, gn);
  const fra = spawn(state, 'FRA', ft, Y, fn);
  const log: { day: number; battles: GameState['battles']; divisions: GameState['divisions']; xOwner: string; yOwner: string }[] = [];
  for (let day = 0; day < (o.days ?? 30); day++) {
    const q: Command[] = [];
    if (day === 0) q.push({ type: 'move', countryId: 'GER', divisionIds: ger, toStateId: Y });
    if (day === (o.fraDelay ?? 0)) q.push({ type: 'move', countryId: 'FRA', divisionIds: fra, toStateId: X });
    runDay(state, newContext(), q);
    log.push({ day, battles: structuredClone(state.battles), divisions: structuredClone(state.divisions), xOwner: state.states[X].owner, yOwner: state.states[Y].owner });
  }
  const first = log.find((l) => l.battles.length > 0);
  return { state, X, Y, ger, fra, log, first };
}

test('同時に攻め合うと、道の途中でぶつかって戦闘になる（到着を待たない）', () => {
  const { log, first } = headOn();
  assert.ok(first, '戦闘が起きていない');
  // 歩兵は1州5日。すれ違っていたころは5日目（day 4）まで戦闘がなかった
  assert.ok(first.day < 4, `ぶつかるのが遅い（day ${first.day}）`);
  for (const l of log) assert.ok(l.battles.length <= 1, `day ${l.day} に戦闘が${l.battles.length}つ（同じ道で二重になっている）`);
});

test('激突した相手は、その日のうちに進軍をやめて自分の州を守る（入れ替わらない）', () => {
  const { state, X, Y, ger, fra, first, log } = headOn();
  const attacker = first!.battles[0].attackers[0];
  const [atkIds, defIds, defHome] = attacker === 'GER' ? [ger, fra, Y] : [fra, ger, X];
  assert.equal(first!.battles[0].stateId, defHome, '守る側の州で戦っていない');
  // ぶつかった日から戦闘が終わるまで、押し戻された側は進まない
  for (const l of log.filter((x) => x.day >= first!.day)) {
    for (const id of defIds) {
      const d = l.divisions[id];
      if (!d) continue;
      assert.equal(d.stateId, defHome, `day ${l.day}: 押し戻された側が自分の州にいない`);
      assert.equal(d.moveTo, null, `day ${l.day}: 押し戻された側がまだ進んでいる`);
      assert.equal(d.attacking, null, `day ${l.day}: 押し戻された側が攻撃している`);
    }
  }
  assert.ok(atkIds.some((id) => first!.divisions[id]?.attacking === defHome), '押し込んだ側が攻撃していない');
  // 両方の州が同時に相手のものになる（すれ違って入れ替わる）ことはない
  assert.ok(!(state.states[X].owner === 'FRA' && state.states[Y].owner === 'GER'), '州が入れ替わった');
});

test('速い戦車が先に押し込む（戦車 vs 歩兵）', () => {
  const { Y, first } = headOn({ ger: ['tank', 2], fra: ['infantry', 2] });
  assert.equal(first!.battles[0].stateId, Y);
  assert.deepEqual(first!.battles[0].attackers, ['GER']);
});

test('先に出発した側が押し込む', () => {
  const { Y, first } = headOn({ fraDelay: 2 });
  assert.equal(first!.battles[0].stateId, Y);
  assert.deepEqual(first!.battles[0].attackers, ['GER']);
  const g = headOn({ fraDelay: 0, ger: ['infantry', 2], fra: ['tank', 2] });
  assert.deepEqual(g.first!.battles[0].attackers, ['FRA'], '逆に仏の戦車なら仏が押し込む');
});

test('まったく同じ条件なら、どちらが押し込むかはゲームごとのくじ（同じ種なら同じ結果）', () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 20; seed++) {
    const a = headOn({ seed, days: 4 }).first!.battles[0].attackers[0];
    const b = headOn({ seed, days: 4 }).first!.battles[0].attackers[0];
    assert.equal(a, b, '同じ種で結果が変わった');
    seen.add(a);
  }
  assert.deepEqual([...seen].sort(), ['FRA', 'GER'], 'いつも同じ側が押し込んでいる');
});

test('攻撃を受けている道を逆向きに進もうとしても、その場で止められる', () => {
  const state = quietState(3);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'FRA');
  const { from: X, to: Y } = landBorder(state, 'GER', 'FRA');
  const ger = spawn(state, 'GER', 'tank', X, 3);
  const fra = spawn(state, 'FRA', 'infantry', Y, 2);
  runDay(state, newContext(), [{ type: 'move', countryId: 'GER', divisionIds: ger, toStateId: Y }]);
  for (let i = 0; i < 5 && !state.battles.length; i++) runDay(state, newContext(), []);
  assert.equal(state.battles.length, 1, '独の攻撃が始まっていない');
  runDay(state, newContext(), [{ type: 'move', countryId: 'FRA', divisionIds: fra, toStateId: X }]);
  for (const id of fra) {
    const d = state.divisions[id];
    if (!d) continue;
    assert.equal(d.moveTo, null, '攻撃されている道をすり抜けて進んでいる');
    assert.equal(d.attacking, null);
  }
  assert.ok(state.battles.length <= 1);
});

test('別々の道なら止めない（側面からの攻撃はそのまま）', () => {
  const state = quietState(5);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'FRA');
  // 仏の州2つと接する独の州を探す
  let X = '';
  let Y = '';
  let Z = '';
  for (const s of Object.values(state.states)) {
    if (s.owner !== 'GER' || s.isCapital) continue;
    const fr = neighbors(state, s.id).filter((n) => state.states[n.id].owner === 'FRA' && !n.edge.sea && !state.states[n.id].isCapital);
    if (fr.length >= 2) [X, Y, Z] = [s.id, fr[0].id, fr[1].id];
  }
  assert.ok(X, '仏の州2つと接する独の州がない');
  const ger = spawn(state, 'GER', 'infantry', X, 2);
  const fra = spawn(state, 'FRA', 'infantry', Z, 2);
  spawn(state, 'FRA', 'infantry', Y, 1);
  runDay(state, newContext(), [
    { type: 'move', countryId: 'GER', divisionIds: ger, toStateId: Y },
    { type: 'move', countryId: 'FRA', divisionIds: fra, toStateId: X },
  ]);
  for (let i = 0; i < 6; i++) runDay(state, newContext(), []);
  const at = state.battles.map((b) => b.stateId).sort();
  assert.deepEqual(at, [X, Y].sort(), `X と Y の両方で戦闘になるはず: ${at}`);
});
