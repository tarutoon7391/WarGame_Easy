// IF世界線・年表
import assert from 'node:assert/strict';
import test from 'node:test';
import { MAJOR_IDS } from '../shared/constants';
import { isoToDay } from '../shared/dates';
import { PERSONALITIES } from '../server/src/ai/personalities';
import { HISTORICAL, ROUTES, personalityOf, routeById } from '../server/src/ai/routes';
import { loadGameData } from '../server/src/data';
import { buildView } from '../server/src/game/view';
import { createInitialState } from '../server/src/game/state';
import { Room } from '../server/src/room';
import { advance } from './helpers';

const aiState = (seed: number, ifRoutes: boolean) => createInitialState({ roomId: 't', humanCountries: [], seed, ifRoutes });

test('道の定義：国・相手・国家方針・日付がすべて実在する', () => {
  const data = loadGameData();
  const countries = new Set(data.countries.map((c) => c.id));
  const focuses = new Map(data.focuses.map((f) => [f.id, f.country]));
  const ids = new Set<string>();
  for (const r of ROUTES) {
    assert.ok(!ids.has(r.id), `${r.id} が重複`);
    ids.add(r.id);
    assert.ok(MAJOR_IDS.includes(r.country), r.id);
    assert.ok(r.weight > 0 && r.name && r.headline && r.directive, r.id);
    assert.ok(isoToDay(r.revealAt) >= 0 && isoToDay(r.revealAt) < 1460, `${r.id} の日付`);
    const patches = [{ c: r.country, p: r.patch }, ...Object.entries(r.also ?? {}).map(([c, p]) => ({ c, p: p! }))];
    for (const { c, p } of patches) {
      assert.ok(MAJOR_IDS.includes(c), `${r.id}: ${c}`);
      for (const f of p.focusOrder ?? []) assert.ok(f === 'CHOICE' || focuses.get(f) === c, `${r.id}: 方針 ${f}`);
      for (const f of p.focusChoice ?? []) assert.equal(focuses.get(f), c, `${r.id}: 方針 ${f}`);
      for (const w of [...(p.warPlans ?? []), ...(p.addWarPlans ?? [])]) {
        assert.ok(countries.has(w.target) && w.target !== c, `${r.id}: 相手 ${w.target}`);
        assert.ok(isoToDay(w.earliest) >= 0, `${r.id}: 日付`);
        if (w.requiresFocus) assert.equal(focuses.get(w.requiresFocus), c, `${r.id}: 方針 ${w.requiresFocus}`);
        if (w.whenTargetAtWarWith) assert.ok(countries.has(w.whenTargetAtWarWith));
      }
      const lists = [p.dropWarTargets, p.friendly, p.addFriendly, p.dropFriendly, p.protects, p.addProtects, p.preferredAllies?.map((a) => a.country)];
      for (const list of lists) for (const x of list ?? []) assert.ok(countries.has(x), `${r.id}: ${x}`);
      // 同盟できるのは主要国だけ。守る約束は小国に
      for (const a of p.preferredAllies ?? []) assert.ok(MAJOR_IDS.includes(a.country), `${r.id}: 同盟相手 ${a.country}`);
      for (const x of [...(p.protects ?? []), ...(p.addProtects ?? [])]) assert.ok(!MAJOR_IDS.includes(x), `${r.id}: 守る相手 ${x}`);
    }
  }
  // どの主要国にも、史実と違う道が2つ以上ある
  for (const id of MAJOR_IDS) assert.ok(ROUTES.filter((r) => r.country === id).length >= 2, id);
});

test('史実モードでは全員が史実どおり。IF世界線は同じ種なら同じ結果で、種によって変わる', () => {
  const plain = aiState(1, false);
  for (const id of MAJOR_IDS) {
    assert.equal(plain.routes[id], HISTORICAL);
    assert.deepEqual(personalityOf(plain, id), PERSONALITIES[id]);
  }
  const seen = new Set<string>();
  let changed = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const a = aiState(seed, true);
    const b = aiState(seed, true);
    assert.deepEqual(a.routes, b.routes, `種 ${seed}`);
    for (const id of MAJOR_IDS) {
      const r = a.routes[id];
      assert.ok(r === HISTORICAL || routeById(r)?.country === id, `${id}: ${r}`);
      if (r !== HISTORICAL) {
        changed++;
        seen.add(r);
      }
    }
  }
  // 40ゲームで、1ゲームあたり平均2〜4.5か国が違う道を選び、ほとんどの道が1度は出る
  assert.ok(changed / 40 > 2 && changed / 40 < 4.5, `平均 ${changed / 40}`);
  assert.ok(seen.size >= ROUTES.length - 3, `出た道 ${seen.size}/${ROUTES.length}`);
});

test('道は性格を上書きする（独ソ提携：ドイツはソ連と戦わず、ソ連もドイツの提案を受ける）', () => {
  const state = aiState(1, true);
  for (const id of MAJOR_IDS) state.routes[id] = HISTORICAL;
  state.routes.GER = 'ger_soviet_pact';
  const ger = personalityOf(state, 'GER');
  assert.ok(!ger.warPlans.some((w) => w.target === 'SOV'));
  assert.deepEqual(ger.preferredAllies.map((a) => a.country), ['SOV']);
  assert.ok(ger.text.includes('今回の国の方針'));
  const sov = personalityOf(state, 'SOV');
  assert.ok(sov.friendly.includes('GER'));
  assert.ok(!sov.warPlans.some((w) => w.target === 'GER'));
  assert.ok(sov.warPlans.some((w) => w.target === 'FIN'), 'ほかの計画は残る');
  // 元の定義は書き換えない
  assert.ok(PERSONALITIES.GER.warPlans.some((w) => w.target === 'SOV'));
  assert.ok(!PERSONALITIES.SOV.friendly.includes('GER'));
  // 人間が動かしている国の道は働かない（ほかの国への上書きも消える）
  state.countries.GER.controller = 'human';
  assert.deepEqual(personalityOf(state, 'GER'), PERSONALITIES.GER);
  assert.ok(!personalityOf(state, 'SOV').friendly.includes('GER'));
});

test('道はその日が来たらニュースで明かされる（1回だけ。人間の国は明かさない。画面には道の一覧を送らない）', () => {
  const state = aiState(1, true);
  for (const id of MAJOR_IDS) state.routes[id] = HISTORICAL;
  state.routes.ITA = 'ita_early_axis'; // 1936-10-25
  state.routes.FRA = 'fra_preventive'; // 1936-09-01
  state.countries.FRA.controller = 'human';
  const reveal = isoToDay('1936-10-25');
  advance(state, reveal);
  assert.equal(state.worldline.length, 0);
  assert.ok(!('routes' in buildView(state, 'GER')), '明かされる前の道は画面に送らない');
  advance(state, 3);
  assert.deepEqual(state.worldline.map((w) => w.country), ['ITA']);
  assert.equal(state.news.filter((n) => n.kind === 'worldline').length, 1);
  assert.ok(state.chronicle.some((c) => c.kind === 'worldline'), '年表にも残る');
  advance(state, 30);
  assert.equal(state.worldline.length, 1);
  assert.equal(buildView(state, 'GER').worldline[0].name, '枢軸の前倒し');
});

test('勝利点の移り変わりを30日ごとに記録する', () => {
  const state = aiState(1, false);
  advance(state, 95);
  assert.deepEqual(state.history.map((h) => h.day), [0, 30, 60, 90]);
  for (const id of MAJOR_IDS) assert.ok(state.history[0].vp[id] > 0, id);
});

test('IF世界線で最後まで動く（ロビーの設定がゲームに伝わる）', () => {
  const room = new Room({ id: 'r', humanCountries: [], seed: 7, ifRoutes: true, llm: null });
  room.start(false);
  assert.equal(room.state.ifRoutes, true);
  room.runDays(400);
  assert.ok(room.state.day >= 400 || room.state.gameOver);
});

test('道を自分で決める：指定した国はくじを引かず、その道になる。おかしな指定は捨てる', async () => {
  const { sanitizeFixedRoutes } = await import('../server/src/ai/routes');
  const fixed = sanitizeFixedRoutes({ GER: 'ger_soviet_pact', JAP: 'jap_south', ENG: 'historical', FRA: 'ger_west_first', ITA: 42, XXX: 'x' });
  assert.deepEqual(fixed, { GER: 'ger_soviet_pact', JAP: 'jap_south', ENG: 'historical' }, '他国の道・変な値は捨てる');
  assert.deepEqual(sanitizeFixedRoutes(null), {});
  for (let seed = 1; seed <= 5; seed++) {
    const state = createInitialState({ roomId: 't', humanCountries: ['USA'], seed, ifRoutes: true, fixedRoutes: fixed });
    assert.equal(state.routes.GER, 'ger_soviet_pact');
    assert.equal(state.routes.JAP, 'jap_south');
    assert.equal(state.routes.ENG, HISTORICAL);
  }
  // 史実モードでは指定があっても全員が史実
  const plain = createInitialState({ roomId: 't', humanCountries: [], seed: 1, ifRoutes: false, fixedRoutes: fixed });
  assert.equal(plain.routes.GER, HISTORICAL);
});
