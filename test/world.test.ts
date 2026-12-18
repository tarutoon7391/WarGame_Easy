// 全世界の国（2026年12月に足した46か国）が遊べる形で入っているか
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGameData, MINOR_SCALE_BONUS } from '../server/src/data';
import { NO_CAPTURE_BONUS } from '../shared/captureBonus';

const ADDED = [
  'BEN', 'TOG', 'GAM', 'GNB', 'EQG', 'RWA', 'BDI', 'LES', 'SWZ', 'COM', 'CPV', 'STP', 'MUS', 'SEY',
  'SUR', 'BLZ', 'BAH', 'TRI', 'BRB', 'GRN', 'VCT', 'LCA', 'KNA', 'ATG', 'DMA',
  'BRU', 'TLS', 'FIJ', 'SOL', 'VAN', 'SAM', 'TON', 'KIR', 'PLW', 'FSM', 'MHL', 'NRU', 'TUV', 'MDV',
  'BHR', 'MLT', 'MCO', 'SMR', 'VAT', 'LIE', 'AND',
];

test('全世界の国：198か国あり、足した46か国はどれも首都を持つ小国', () => {
  const d = loadGameData();
  assert.equal(d.countries.length, 198);
  assert.equal(new Set(ADDED).size, 46);
  for (const id of ADDED) {
    const c = d.countries.find((x) => x.id === id);
    assert.ok(c?.minor, `${id} は小国`);
    const caps = d.states.filter((s) => s.owner === id && s.isCapital);
    assert.equal(caps.length, 1, `${id} の首都は1つ`);
  }
});

test('全世界の国：足した国はどれも陸路か海上ルートで外の国とつながっている（攻めたり攻められたりできる）', () => {
  const d = loadGameData();
  const owner = new Map(d.states.map((s) => [s.id, s.owner]));
  for (const id of ADDED) {
    const out = d.edges.filter((e) => (owner.get(e.a) === id) !== (owner.get(e.b) === id));
    assert.ok(out.length > 0, `${id} が孤立している`);
  }
});

test('全世界の国：足した国にも今の決め方で倍率（小さい国・孤立した国の上乗せ）が付く', () => {
  for (const id of ADDED) {
    const v = MINOR_SCALE_BONUS[id];
    assert.ok(v >= 1.2 && v <= 1.8, `${id} の倍率 ${v}`);
  }
  // 島だけの1州の国は 1.2 + 0.3（1州）+ 0.3（島）= 1.8
  for (const id of ['BHR', 'MLT', 'FIJ', 'TUV', 'BAH']) assert.equal(MINOR_SCALE_BONUS[id], 1.8);
  // 欧州の国は取ったときの上乗せなし、それ以外はあり
  for (const id of ['MLT', 'MCO', 'SMR', 'VAT', 'LIE', 'AND']) assert.ok(NO_CAPTURE_BONUS.has(id));
  for (const id of ['BEN', 'FIJ', 'BHR', 'SUR']) assert.ok(!NO_CAPTURE_BONUS.has(id));
});
