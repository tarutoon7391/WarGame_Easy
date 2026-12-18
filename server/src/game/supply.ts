// 補給。師団は「補給の拠点」と味方の州（自国・同盟国）でつながっていないと補給が切れる。
// 拠点＝首都と、本国から離れた土地（植民地・飛び地）ごとの中心の州。海上ルートも補給を通す（港があれば海から届く）。
// 敵に後ろの州を取られて切り離される＝包囲。補給が切れた師団は回復できず、弱り、やがて消える
import { BALANCE, DIVISION_STATS } from '../../../shared/constants';
import type { CountryId, GameState } from '../../../shared/types';
import { neighbors } from './graph';
import { addNews } from './helpers';

/** 国または陣営を表す印。同じ印どうしは味方 */
function sideOf(state: GameState, c: CountryId): string {
  return state.countries[c].faction ?? c;
}

/**
 * ゲーム開始時の補給の拠点を決める。
 * 国ごとに、陸でつながった自国の州のかたまりを作り、首都のないかたまりでは一番大きな町（勝利点→工場→ID順）を拠点にする
 */
export function computeSupplyBases(state: GameState): Record<CountryId, string[]> {
  const out: Record<CountryId, string[]> = {};
  const seen = new Set<string>();
  const ids = Object.keys(state.states).sort();
  for (const start of ids) {
    if (seen.has(start)) continue;
    const owner = state.states[start].owner;
    const comp: string[] = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const id = stack.pop()!;
      comp.push(id);
      for (const n of neighbors(state, id)) {
        if (n.edge.sea || seen.has(n.id) || state.states[n.id].owner !== owner) continue;
        seen.add(n.id);
        stack.push(n.id);
      }
    }
    const capital = state.countries[owner].capital;
    let base = comp.includes(capital) ? capital : comp[0];
    if (base !== capital) {
      const score = (id: string) => {
        const s = state.states[id];
        return s.victoryPoints * 100 + (s.civFactories + s.milFactories) * 10 + s.factorySlots;
      };
      for (const id of comp.sort()) if (score(id) > score(base)) base = id;
    }
    (out[owner] ??= []).push(base);
  }
  for (const list of Object.values(out)) list.sort();
  return out;
}

/** 今、補給が届いている州（持ち主の側から見て） */
export function suppliedStates(state: GameState): Set<string> {
  // 拠点として働く州：持ち主が降伏しておらず、今も本人か同盟国が持っている
  const sources = new Set<string>();
  for (const [c, list] of Object.entries(state.supplyBases)) {
    const country = state.countries[c];
    if (!country || country.capitulated) continue;
    const side = sideOf(state, c);
    for (const id of list) if (sideOf(state, state.states[id].owner) === side) sources.add(id);
  }
  const supplied = new Set<string>();
  for (const start of sources) {
    if (supplied.has(start)) continue;
    const side = sideOf(state, state.states[start].owner);
    const stack = [start];
    supplied.add(start);
    while (stack.length) {
      const id = stack.pop()!;
      for (const n of neighbors(state, id)) {
        if (supplied.has(n.id) || sideOf(state, state.states[n.id].owner) !== side) continue;
        supplied.add(n.id);
        stack.push(n.id);
      }
    }
  }
  return supplied;
}

/**
 * 師団ごとに「補給が切れて何日目か」を更新する（毎日・占領のあと）。
 * 主要国のまとまった数が新しく切り離されたら、ニュースで知らせる
 */
export function updateSupply(state: GameState): void {
  const supplied = suppliedStates(state);
  const newlyCut = new Map<CountryId, { count: number; at: Map<string, number> }>();
  const stillCut = new Set<CountryId>();
  for (const d of Object.values(state.divisions)) {
    // 沖にいる師団は船の上（別の決まりで消耗する）
    // 遊撃隊（独自の師団）は補給が切れても弱らない
    if (d.afloat || supplied.has(d.stateId) || DIVISION_STATS[d.type].noSupply) {
      d.unsupplied = 0;
      continue;
    }
    d.unsupplied += 1;
    stillCut.add(d.owner);
    // 1〜2日で道が開き直ることも多いので、猶予を過ぎて弱り始めた日に「包囲された」と数える
    if (d.unsupplied === BALANCE.SUPPLY_GRACE_DAYS + 1) {
      let rec = newlyCut.get(d.owner);
      if (!rec) newlyCut.set(d.owner, (rec = { count: 0, at: new Map() }));
      rec.count += 1;
      rec.at.set(d.stateId, (rec.at.get(d.stateId) ?? 0) + 1);
    }
  }

  for (const [c, rec] of [...newlyCut.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const country = state.countries[c];
    if (!country.major || rec.count < BALANCE.POCKET_NEWS_MIN) continue;
    const log = (state.supplyLog[c] ??= { lost: 0, newsDay: -999 });
    if (state.day - log.newsDay < BALANCE.POCKET_NEWS_GAP_DAYS) continue;
    log.newsDay = state.day;
    const where = [...rec.at.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
    addNews(state, 'war', `${country.name}の${rec.count}個師団が${state.states[where].name}付近で包囲された（補給切れ）。`, [c]);
  }
  // 包囲が解けた（または全滅した）国：補給切れで失った師団をまとめて知らせる
  for (const [c, log] of Object.entries(state.supplyLog)) {
    if (stillCut.has(c) || log.lost <= 0) continue;
    if (log.lost >= 2 && state.countries[c].major) {
      addNews(state, 'war', `補給を断たれた${state.countries[c].name}の${log.lost}個師団が壊滅した。`, [c]);
    }
    log.lost = 0;
  }
}

/** 補給切れで師団が消えたことを記録する（ニュース用） */
export function noteSupplyLoss(state: GameState, c: CountryId): void {
  const log = (state.supplyLog[c] ??= { lost: 0, newsDay: -999 });
  log.lost += 1;
}

/** 補給切れで弱っているか（猶予の日数を過ぎている） */
export function isStarving(d: { unsupplied: number }): boolean {
  return d.unsupplied > BALANCE.SUPPLY_GRACE_DAYS;
}
