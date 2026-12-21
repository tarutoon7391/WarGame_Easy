// 主要国8か国の独自の師団（最初から作れる）：空を飛ぶ・州を取れない・上陸の不利なし など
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
  unitCounts,
  unitShapeOf,
} from '../shared/constants';
import type { SpecialDivisionType } from '../shared/types';
import { attackPower, defensePower, terrainFactor } from '../server/src/game/combat';
import { applyCommand } from '../server/src/game/commands';
import { startWar } from '../server/src/game/diplomacy';
import { processEconomy } from '../server/src/game/economy';
import { newContext } from '../server/src/game/events';
import { findEdge, legDays } from '../server/src/game/graph';
import { updateSupply } from '../server/src/game/supply';
import { runAutoBuild } from '../server/src/ai/field';
import { advance, clearDivisions, landBorder, quietState, spawn } from './helpers';

test('主要国8か国にそれぞれ1つずつ独自の師団がある', () => {
  for (const id of MAJOR_IDS) {
    const list = Object.values(SPECIAL_DIVISIONS).filter((s) => s.country === id);
    assert.equal(list.length, 1, `${id} の独自の師団が1つではない`);
  }
});

test('独自の師団は最初から自国だけが作れる', () => {
  const state = quietState();
  const build = (countryId: string, item: SpecialDivisionType) =>
    applyCommand(state, newContext(), { type: 'build', countryId, item });
  assert.equal(build('GER', 'paratrooper'), null, '最初から作れるはず');
  assert.equal(state.countries.GER.productionQueue.at(-1)?.item, 'paratrooper');
  assert.equal(state.countries.GER.productionQueue.at(-1)?.cost, DIVISION_STATS.paratrooper.cost);
  // ソ連はドイツの師団を作れない
  assert.notEqual(build('SOV', 'paratrooper'), null);
  // ない兵科・おかしな名前ははねる
  assert.notEqual(applyCommand(state, newContext(), { type: 'build', countryId: 'GER', item: 'toString' as never }), null);
});

test('完成した独自の師団は首都に出る', () => {
  const state = quietState();
  clearDivisions(state);
  const c = state.countries.USA;
  c.manpowerPool = 1e6;
  applyCommand(state, newContext(), { type: 'build', countryId: 'USA', item: 'marine' });
  c.productionQueue[0].progress = c.productionQueue[0].cost;
  advance(state, 1);
  const made = Object.values(state.divisions).filter((d) => d.owner === 'USA' && d.type === 'marine');
  assert.equal(made.length, 1, '海兵隊ができていない');
  assert.equal(made[0].stateId, c.capital);
});

test('降下猟兵は空を飛ぶ：海をすぐ越え、海越しに攻めても沖に出ず、地形の不利もない', () => {
  const state = quietState(3);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'ENG');
  const edge = findEdge(state, 'ham', 'nen')!;
  assert.ok(edge.sea);
  assert.ok(legDays('paratrooper', edge) * 3 < legDays('infantry', edge), '海を越えるのが速くない');

  const [p] = spawn(state, 'GER', 'paratrooper', 'ham');
  spawn(state, 'ENG', 'infantry', 'nen', 3);
  advance(state, 1, [{ type: 'move', countryId: 'GER', divisionIds: [p], toStateId: 'nen' }]);
  let attacked = false;
  for (let i = 0; i < 10 && state.divisions[p]; i++) {
    advance(state, 1);
    const d = state.divisions[p];
    if (d?.attacking === 'nen') {
      attacked = true;
      assert.equal(d.afloat, false, '空を飛ぶ師団が沖に出ている');
      assert.equal(d.attackBySea, false, '空を飛ぶ師団が上陸戦の扱いになっている');
      assert.equal(d.stateId, 'ham');
      break;
    }
  }
  assert.ok(attacked, '海の向こうを攻めていない');
  assert.equal(terrainFactor(state.divisions[p], 'mountain'), 1);
  assert.equal(terrainFactor(state.divisions[p], 'river'), 1);
});

test('爆撃機隊は敵を追い出すが州は取れない', () => {
  const state = quietState(3);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'ENG');
  // 守りのない州へ飛んでも取れない
  const [b] = spawn(state, 'ENG', 'bomber', 'nen', 1);
  advance(state, 1, [{ type: 'move', countryId: 'ENG', divisionIds: [b], toStateId: 'ham' }]);
  advance(state, 10);
  assert.equal(state.states.ham.owner, 'GER', '爆撃機隊が州を取った');
  assert.equal(state.divisions[b].stateId, 'nen');
  assert.equal(state.divisions[b].attacking, null);

  // 守っている敵は叩いて追い出すが、州は空いたまま
  const [g] = spawn(state, 'GER', 'infantry', 'ham');
  state.divisions[g].org = 2;
  spawn(state, 'ENG', 'bomber', 'nen', 3);
  const bombers = Object.values(state.divisions).filter((d) => d.type === 'bomber').map((d) => d.id);
  advance(state, 1, [{ type: 'move', countryId: 'ENG', divisionIds: bombers, toStateId: 'ham' }]);
  advance(state, 6);
  assert.equal(state.states.ham.owner, 'GER', '爆撃機隊が州を取った');
  assert.ok(!state.divisions[g] || state.divisions[g].stateId !== 'ham', '守っていた師団が残っている');
  for (const id of bombers) assert.equal(state.divisions[id]?.stateId, 'nen');
});

test('重戦車は受けるダメージが半分', () => {
  const state = quietState(2);
  clearDivisions(state);
  startWar(state, newContext(), 'GER', 'FRA');
  const { from, to } = landBorder(state, 'GER', 'FRA');
  const [h] = spawn(state, 'GER', 'heavyTank', from);
  const [t] = spawn(state, 'GER', 'tank', from);
  spawn(state, 'FRA', 'infantry', to, 4);
  state.divisions[h].attacking = to;
  state.divisions[t].attacking = to;
  const h0 = state.divisions[h].org;
  const t0 = state.divisions[t].org;
  advance(state, 1);
  const lossH = h0 - state.divisions[h].org;
  const lossT = t0 - state.divisions[t].org;
  assert.ok(lossT > 0);
  assert.ok(Math.abs(lossH - lossT / 2) < 1e-6, `重戦車 ${lossH}、戦車 ${lossT}`);
});

test('海兵隊は海越しでも攻撃が落ちず、沖で待っても弱らない', () => {
  const state = quietState();
  clearDivisions(state);
  const s = state.countries.USA.capital;
  const [m] = spawn(state, 'USA', 'marine', s);
  const [i] = spawn(state, 'USA', 'infantry', s);
  const md = state.divisions[m];
  const id = state.divisions[i];
  const land = attackPower(state, md);
  md.attackBySea = true;
  id.attackBySea = true;
  assert.ok(Math.abs(attackPower(state, md) - land) < 1e-9, '海兵隊の攻撃が海越しで落ちている');
  assert.ok(attackPower(state, id) < attackPower(state, md) * 0.6);

  for (const d of [md, id]) {
    d.attackBySea = false;
    d.afloat = true;
    d.strength = 80;
  }
  processEconomy(state, new Set());
  assert.equal(state.divisions[m].strength, 80, '海兵隊が沖で弱った');
  assert.ok(state.divisions[i].strength < 80, '歩兵は沖で弱るはず');
});

test('海上機動旅団は海の移動が4分の3の日数で、海越しの攻撃も少し強い', () => {
  const state = quietState();
  const sea = state.edges.find((e) => e.sea)!;
  assert.ok(Math.abs(legDays('navalBrigade', sea) - legDays('infantry', sea) * 0.75) < 1e-9);
  const land = state.edges.find((e) => !e.sea && e.dist !== undefined)!;
  assert.equal(legDays('navalBrigade', land), legDays('infantry', land));
  clearDivisions(state);
  const s = state.countries.JAP.capital;
  const [n] = spawn(state, 'JAP', 'navalBrigade', s);
  const [i] = spawn(state, 'JAP', 'infantry', s);
  const landRatio = attackPower(state, state.divisions[n]) / attackPower(state, state.divisions[i]);
  state.divisions[n].attackBySea = true;
  state.divisions[i].attackBySea = true;
  const seaRatio = attackPower(state, state.divisions[n]) / attackPower(state, state.divisions[i]);
  assert.ok(seaRatio > landRatio * 1.1 && seaRatio < landRatio * 1.3, `海の比 ${seaRatio}、陸の比 ${landRatio}`);
});

test('遊撃隊は補給が切れても弱らず、自国の元の領土を攻めると強い', () => {
  const state = quietState();
  clearDivisions(state);
  // 補給の拠点をなくす＝どこにも補給が届かない
  state.supplyBases = {};
  const [g] = spawn(state, 'CHI', 'guerrilla', state.countries.CHI.capital);
  const [i] = spawn(state, 'CHI', 'infantry', state.countries.CHI.capital);
  updateSupply(state);
  updateSupply(state);
  assert.equal(state.divisions[g].unsupplied, 0, '遊撃隊の補給が切れている');
  assert.ok(state.divisions[i].unsupplied > 0, '歩兵は補給が切れるはず');

  const home = Object.values(state.states).find((x) => x.core === 'CHI')!;
  const away = Object.values(state.states).find((x) => x.core !== 'CHI')!;
  const d = state.divisions[g];
  d.attacking = away.id;
  const awayPower = attackPower(state, d);
  d.attacking = home.id;
  const homePower = attackPower(state, d);
  const mod = state.countries.CHI.modifiers.attack;
  assert.ok(Math.abs(homePower / awayPower - (1 + mod + 0.4) / (1 + mod)) < 1e-9);
});

test('アルピーニは山で攻めても不利にならず、山で守ると固い', () => {
  const state = quietState();
  clearDivisions(state);
  const mountain = Object.values(state.states).find((x) => x.terrain === 'mountain')!;
  const plain = Object.values(state.states).find((x) => x.terrain === 'plain')!;
  const [a] = spawn(state, 'ITA', 'alpini', plain.id);
  const [i] = spawn(state, 'ITA', 'infantry', plain.id);
  assert.equal(terrainFactor(state.divisions[a], 'mountain'), 1);
  assert.equal(terrainFactor(state.divisions[i], 'mountain'), TERRAIN_FACTOR.mountain);
  assert.equal(terrainFactor(state.divisions[a], 'river'), TERRAIN_FACTOR.river);
  const onPlain = defensePower(state, state.divisions[a]);
  state.divisions[a].stateId = mountain.id;
  const onMountain = defensePower(state, state.divisions[a]);
  const mod = state.countries.ITA.modifiers.defense;
  assert.ok(Math.abs(onMountain / onPlain - (1 + mod + 0.3) / (1 + mod)) < 1e-9);
});

test('外人部隊は人的資源が歩兵の5分の1', () => {
  assert.equal(DIVISION_STATS.legion.manpower * 5, DIVISION_STATS.infantry.manpower);
});

test('自動生産は、最初から同じ兵科の一部を独自の師団にする', () => {
  const state = quietState();
  clearDivisions(state);
  const c = state.countries.FRA;
  c.autoBuild = { factories: false, divisions: true };
  c.manpowerPool = 1e7;
  c.policy.productionRatio = { infantry: 1, tank: 0, factories: 0 };
  for (let k = 0; k < 12; k++) {
    const made: string[] = [];
    for (const cmd of runAutoBuild(state, 'FRA')) {
      applyCommand(state, newContext(), cmd);
      if (cmd.type === 'build') made.push(cmd.item);
    }
    c.productionQueue = []; // キューが空いた体にして、次を決めさせる
    for (const it of made) spawn(state, 'FRA', it as SpecialDivisionType, c.capital);
  }
  const types = Object.values(state.divisions).filter((d) => d.owner === 'FRA').map((d) => d.type);
  const special = types.filter((t) => t === 'legion').length;
  assert.ok(special > 0 && special < types.length, `外人部隊 ${special} / ${types.length}`);
  assert.ok(types.every((t) => divisionKind(t) === 'infantry'));
});

test('specialDivisionOf と canBuildDivision', () => {
  assert.equal(specialDivisionOf('JAP'), 'navalBrigade');
  assert.equal(specialDivisionOf('POL'), null);
  assert.ok(canBuildDivision({ id: 'POL' }, 'infantry'));
  assert.ok(canBuildDivision({ id: 'JAP' }, 'navalBrigade'));
  assert.ok(!canBuildDivision({ id: 'USA' }, 'navalBrigade'));
});

test('地図の印：独自の師団は三角（sp）、歩兵・戦車はそのまま。数も分けて数える', () => {
  assert.equal(unitShapeOf('infantry'), 'inf');
  assert.equal(unitShapeOf('tank'), 'tank');
  for (const t of Object.keys(SPECIAL_DIVISIONS) as SpecialDivisionType[]) assert.equal(unitShapeOf(t), 'sp');
  assert.deepEqual(unitCounts([{ type: 'infantry' }, { type: 'tank' }, { type: 'marine' }, { type: 'heavyTank' }, { type: 'infantry' }]), {
    infantry: 2,
    tank: 1,
    special: 2,
  });
});
