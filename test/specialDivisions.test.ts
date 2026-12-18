import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DIVISION_STATS,
  MAJOR_IDS,
  SPECIAL_DIVISIONS,
  TERRAIN_FACTOR,
  canBuildDivision,
  divisionKind,
  specialDivisionOf,
} from '../shared/constants';
import type { SpecialDivisionType } from '../shared/types';
import { attackPower, defensePower, terrainFactor } from '../server/src/game/combat';
import { applyCommand } from '../server/src/game/commands';
import { newContext } from '../server/src/game/events';
import { runAutoBuild } from '../server/src/ai/field';
import { getFocus } from '../server/src/data';
import { advance, clearDivisions, quietState, spawn } from './helpers';

test('主要国8か国にそれぞれ1つずつ独自の師団があり、解禁の国家方針はその国のもの', () => {
  for (const id of MAJOR_IDS) {
    const list = Object.values(SPECIAL_DIVISIONS).filter((s) => s.country === id);
    assert.equal(list.length, 1, `${id} の独自の師団が1つではない`);
    const f = getFocus(list[0].unlock);
    assert.ok(f, `${id} の解禁の国家方針がない`);
    assert.equal(f!.country, id);
    assert.equal(f!.name, list[0].unlockName, `${id} の解禁の国家方針の名前が違う`);
  }
});

test('独自の師団は、解禁の国家方針を終えるまで作れず、ほかの国は作れない', () => {
  const state = quietState();
  const ger = state.countries.GER;
  const build = (countryId: string, item: SpecialDivisionType) =>
    applyCommand(state, newContext(), { type: 'build', countryId, item });
  assert.notEqual(build('GER', 'panzerGrenadier'), null, '解禁前に作れてしまう');
  ger.focusDone.push('ger_panzer');
  assert.equal(build('GER', 'panzerGrenadier'), null);
  assert.equal(ger.productionQueue.at(-1)?.item, 'panzerGrenadier');
  assert.equal(ger.productionQueue.at(-1)?.cost, DIVISION_STATS.panzerGrenadier.cost);
  // ソ連はドイツの師団を作れない（方針を終えていても）
  state.countries.SOV.focusDone.push('ger_panzer');
  assert.notEqual(build('SOV', 'panzerGrenadier'), null);
  // ない兵科・おかしな名前ははねる
  assert.notEqual(applyCommand(state, newContext(), { type: 'build', countryId: 'GER', item: 'toString' as never }), null);
});

test('完成した独自の師団は首都に出る', () => {
  const state = quietState();
  clearDivisions(state);
  const c = state.countries.USA;
  c.focusDone.push('usa_armored');
  c.manpowerPool = 1e6;
  applyCommand(state, newContext(), { type: 'build', countryId: 'USA', item: 'massArmor' });
  c.productionQueue[0].progress = c.productionQueue[0].cost;
  advance(state, 1);
  const made = Object.values(state.divisions).filter((d) => d.owner === 'USA' && d.type === 'massArmor');
  assert.equal(made.length, 1, '量産機甲ができていない');
  assert.equal(made[0].stateId, c.capital);
});

test('アルピーニは山でも地形の不利を受けない（ほかの師団は受ける）', () => {
  const state = quietState();
  clearDivisions(state);
  const anyState = Object.keys(state.states)[0];
  const [a] = spawn(state, 'ITA', 'alpini', anyState);
  const [i] = spawn(state, 'ITA', 'infantry', anyState);
  assert.equal(terrainFactor(state.divisions[a], 'mountain'), 1);
  assert.equal(terrainFactor(state.divisions[i], 'mountain'), TERRAIN_FACTOR.mountain);
  assert.equal(terrainFactor(state.divisions[a], 'river'), TERRAIN_FACTOR.river);
});

test('遊撃隊は自国の元の領土で守ると防御が上がる', () => {
  const state = quietState();
  clearDivisions(state);
  const home = Object.values(state.states).find((s) => s.core === 'CHI')!;
  const away = Object.values(state.states).find((s) => s.core !== 'CHI')!;
  const [g1] = spawn(state, 'CHI', 'guerrilla', home.id);
  const [g2] = spawn(state, 'CHI', 'guerrilla', away.id);
  const ratio = defensePower(state, state.divisions[g1]) / defensePower(state, state.divisions[g2]);
  const mod = state.countries.CHI.modifiers.defense;
  assert.ok(Math.abs(ratio - (1 + mod + 0.2) / (1 + mod)) < 1e-9, `比が ${ratio}`);
});

test('コマンドは海越しの攻撃が強い', () => {
  const state = quietState();
  clearDivisions(state);
  const s = state.countries.ENG.capital;
  const [c] = spawn(state, 'ENG', 'commando', s);
  const [i] = spawn(state, 'ENG', 'infantry', s);
  const cd = state.divisions[c];
  const id = state.divisions[i];
  const landRatio = attackPower(state, cd) / attackPower(state, id);
  cd.attackBySea = true;
  id.attackBySea = true;
  const seaRatio = attackPower(state, cd) / attackPower(state, id);
  assert.ok(seaRatio > landRatio * 1.4, `海越しの比 ${seaRatio}、陸の比 ${landRatio}`);
});

test('自動生産は、解禁後に同じ兵科の一部を独自の師団にする', () => {
  const state = quietState();
  clearDivisions(state);
  const c = state.countries.SOV;
  c.autoBuild = { factories: false, divisions: true };
  c.manpowerPool = 1e7;
  c.policy.productionRatio = { infantry: 1, tank: 0, factories: 0 };
  const items = () => {
    const out: string[] = [];
    for (let k = 0; k < 12; k++) {
      for (const cmd of runAutoBuild(state, 'SOV')) {
        applyCommand(state, newContext(), cmd);
        if (cmd.type === 'build') out.push(cmd.item);
      }
      c.productionQueue = []; // キューが空いた体にして、次を決めさせる
      // 決めた分を師団として置いたことにする
      for (const it of out.splice(0)) spawn(state, 'SOV', it as SpecialDivisionType, c.capital);
    }
    return Object.values(state.divisions).filter((d) => d.owner === 'SOV').map((d) => d.type);
  };
  const before = items();
  assert.ok(!before.includes('guardsRifle'), '解禁前に作っている');
  c.focusDone.push('sov_deep');
  clearDivisions(state);
  const after = items();
  const special = after.filter((t) => t === 'guardsRifle').length;
  assert.ok(special > 0 && special < after.length, `親衛 ${special} / ${after.length}`);
  assert.ok(after.every((t) => divisionKind(t) === 'infantry'));
});

test('specialDivisionOf と canBuildDivision', () => {
  assert.equal(specialDivisionOf('JAP'), 'ginrin');
  assert.equal(specialDivisionOf('POL'), null);
  assert.ok(canBuildDivision({ id: 'POL', focusDone: [] }, 'infantry'));
  assert.ok(!canBuildDivision({ id: 'JAP', focusDone: [] }, 'ginrin'));
  assert.ok(canBuildDivision({ id: 'JAP', focusDone: ['jap_south'] }, 'ginrin'));
});
