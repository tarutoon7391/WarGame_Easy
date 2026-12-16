// ヨーロッパ以外の国を取ったときの見えない上乗せ
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAPTURE_BONUS, captureFactoryBonus, NO_CAPTURE_BONUS } from '../shared/captureBonus';
import type { CountryId, GameState } from '../shared/types';
import { loadGameData } from '../server/src/data';
import { dailyManpower } from '../server/src/game/economy';
import { factoryTotals, ownFactoryTotals } from '../server/src/game/helpers';
import { quietState } from './helpers';

function give(state: GameState, core: CountryId, to: CountryId): void {
  for (const s of Object.values(state.states)) if (s.core === core) s.owner = to;
}

function bonusOf(core: CountryId): { civ: number; mil: number } {
  let civ = 0;
  let mil = 0;
  for (const s of loadGameData().states) {
    if (s.core !== core) continue;
    civ += s.captureCiv ?? 0;
    mil += s.captureMil ?? 0;
  }
  return { civ, mil };
}

test('上乗せがない国のリストは、実在する国だけ', () => {
  for (const c of NO_CAPTURE_BONUS) assert.ok(loadGameData().countries.some((x) => x.id === c), `${c} という国はない`);
});

test('上乗せの数：もともとの工場の25%か、ヨーロッパ並みとの差の半分の多いほう、最低1つ', () => {
  assert.equal(captureFactoryBonus(3, 2), 1); // 3つの国は1つ
  assert.equal(captureFactoryBonus(0, 0), 1);
  assert.equal(captureFactoryBonus(13, 113), 16); // 中国：差 45.2-13=32.2 の半分
  assert.equal(captureFactoryBonus(48, 90), 12); // アメリカ：差はないので25%
});

test('ヨーロッパ以外の国にはすべて上乗せがあり、ヨーロッパとソ連にはない', () => {
  for (const c of loadGameData().countries) {
    const b = bonusOf(c.id);
    if (NO_CAPTURE_BONUS.has(c.id)) assert.equal(b.civ + b.mil, 0, `${c.id} に上乗せがある`);
    else assert.ok(b.civ + b.mil >= 1, `${c.id} に上乗せがない`);
  }
  assert.deepEqual(bonusOf('CHI'), { civ: 8, mil: 8 });
});

test('はじめは誰にも効いていない（自分の州では効かない）', () => {
  const state = quietState(1);
  let civ = 0;
  for (const s of Object.values(state.states)) civ += s.civFactories;
  let total = 0;
  for (const c of Object.keys(state.countries) as CountryId[]) total += ownFactoryTotals(state, c).civ;
  assert.equal(total, civ);
});

test('日本が中国を全部取ると、中国の上乗せが日本の工場と人的資源に入り、返すと消える', () => {
  const state = quietState(1);
  const before = factoryTotals(state, 'JAP');
  const mpBefore = dailyManpower(state, 'JAP');
  let chiCiv = 0;
  let chiMil = 0;
  let chiMp = 0;
  for (const s of Object.values(state.states)) {
    if (s.core !== 'CHI') continue;
    chiCiv += s.civFactories;
    chiMil += s.milFactories;
    chiMp += s.manpower;
  }
  give(state, 'CHI', 'JAP');
  const after = factoryTotals(state, 'JAP');
  assert.equal(after.civ, before.civ + chiCiv + 8);
  assert.equal(after.mil, before.mil + chiMil + 8);
  const mod = 1 + state.countries.JAP.modifiers.manpower;
  const expected = mpBefore + chiMp * (0.3 + CAPTURE_BONUS.MANPOWER) * mod;
  assert.ok(Math.abs(dailyManpower(state, 'JAP') - expected) < 1e-6);
  give(state, 'CHI', 'CHI');
  assert.deepEqual(factoryTotals(state, 'JAP'), before);
});

test('ヨーロッパの国を取っても上乗せはない', () => {
  const state = quietState(1);
  const before = factoryTotals(state, 'GER');
  let fra = 0;
  for (const s of Object.values(state.states)) if (s.core === 'FRA') fra += s.civFactories + s.milFactories;
  give(state, 'FRA', 'GER');
  const after = factoryTotals(state, 'GER');
  assert.equal(after.civ + after.mil, before.civ + before.mil + fra);
});
