// 戦争貢献度：降伏した国の残りの領土を、一緒に戦った国で分けるときの割合
//
// 貢献度 = 取っている降伏国の元の領土（州ごとに 勝利点+1）＋ 首都を落とした国への上乗せ
// 分け方：
//   1. 占領している州は、そのまま占領している国のもの（今までどおり）
//   2. 降伏国が持っていた同盟側の国の中核州は、元の国へ返す
//   3. 残りの州を貢献度の割合で分ける。それぞれ自分の領土に隣り合う州から順に取っていく
import type { CountryId, GameState } from '../../../shared/types';
import { neighbors } from './graph';
import { sameFaction } from './helpers';

export const CONTRIBUTION = {
  /** 首都を落とした国への上乗せ：降伏国の元の領土の重み（州ごとの 勝利点+1 の合計）に対する割合 */
  CAPITAL_SHARE: 0.25,
  /** 貢献度の割合がこれより小さい国は、残りの領土を分けてもらえない（取った州はそのまま） */
  MIN_SHARE: 0.1,
};

/** 州の重み（停戦の戦況 warBalance と同じ数え方） */
const weightOf = (s: { victoryPoints: number }) => s.victoryPoints + 1;

/**
 * 降伏する国 loser に対する、戦った国ごとの戦争貢献度（数値）。
 * 取っている元の領土（勝利点+1）と、首都を落とした国への上乗せの合計
 */
export function warContribution(state: GameState, loser: CountryId, enemies: CountryId[]): Map<CountryId, number> {
  const out = new Map<CountryId, number>(enemies.map((e) => [e, 0]));
  let coreTotal = 0;
  for (const s of Object.values(state.states)) {
    if (s.core !== loser) continue;
    coreTotal += weightOf(s);
    if (out.has(s.owner)) out.set(s.owner, out.get(s.owner)! + weightOf(s));
  }
  const capitalOwner = state.states[state.countries[loser].capital]?.owner;
  if (capitalOwner && out.has(capitalOwner)) {
    out.set(capitalOwner, out.get(capitalOwner)! + coreTotal * CONTRIBUTION.CAPITAL_SHARE);
  }
  return out;
}

/**
 * 貢献度の割合（合計1）。MIN_SHARE より小さい国は外して割り直す（一番大きい国は必ず残す）。
 * 誰も貢献していなければ空
 */
export function contributionShares(contrib: Map<CountryId, number>): Map<CountryId, number> {
  const sorted = [...contrib].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const total = sorted.reduce((a, [, v]) => a + v, 0);
  if (total <= 0) return new Map();
  const kept = sorted.filter(([, v], i) => i === 0 || v / total >= CONTRIBUTION.MIN_SHARE);
  const keptTotal = kept.reduce((a, [, v]) => a + v, 0);
  return new Map(kept.map(([c, v]) => [c, v / keptTotal]));
}

export type TerritorySplit = {
  /** 州ID → 新しい持ち主 */
  owners: Map<string, CountryId>;
  /** 残りの領土を分けた国と、その割合（貢献度の大きい順） */
  shares: [CountryId, number][];
};

/**
 * 降伏国 loser が持っている州の行き先を決める（state は書き換えない）。
 * enemies：降伏国と戦っていた（降伏していない）国
 */
export function splitTerritory(state: GameState, loser: CountryId, enemies: CountryId[]): TerritorySplit {
  const owners = new Map<string, CountryId>();
  const shareMap = contributionShares(warContribution(state, loser, enemies));
  const shares = [...shareMap];
  const held = Object.values(state.states)
    .filter((s) => s.owner === loser)
    .sort((a, b) => (a.id < b.id ? -1 : 1));

  // 同盟側の国の中核州は元の国へ返す
  const remaining: typeof held = [];
  for (const s of held) {
    const core = state.countries[s.core];
    const friendlyCore =
      s.core !== loser && core && !core.capitulated && enemies.some((e) => e === s.core || sameFaction(state, e, s.core));
    if (friendlyCore) owners.set(s.id, s.core);
    else remaining.push(s);
  }
  if (!remaining.length || !shares.length) return { owners, shares };

  const parts = shares.map(([c]) => c);
  if (parts.length === 1) {
    for (const s of remaining) owners.set(s.id, parts[0]);
    return { owners, shares };
  }

  // 貢献度の割合ぶんの重みを、隣り合う州から順に取っていく
  const total = remaining.reduce((a, s) => a + weightOf(s), 0);
  const quota = new Map(parts.map((c) => [c, total * shareMap.get(c)!]));
  const got = new Map(parts.map((c) => [c, 0]));
  const deficit = (c: CountryId) => quota.get(c)! - got.get(c)!;
  const unassigned = new Set(remaining.map((s) => s.id));
  /** 今その国のものになっている州（分けた分も入れる） */
  const ownerNow = (id: string): CountryId | undefined => owners.get(id) ?? (unassigned.has(id) ? undefined : state.states[id].owner);
  const frontier = new Map(parts.map((c) => [c, new Set<string>()]));
  for (const id of unassigned) {
    for (const n of neighbors(state, id)) {
      const o = ownerNow(n.id);
      if (o && frontier.has(o)) frontier.get(o)!.add(id);
    }
  }
  const ownedBy = (c: CountryId) => Object.values(state.states).filter((s) => ownerNow(s.id) === c);

  const assign = (id: string, c: CountryId) => {
    owners.set(id, c);
    unassigned.delete(id);
    got.set(c, got.get(c)! + weightOf(state.states[id]));
    for (const f of frontier.values()) f.delete(id);
    for (const n of neighbors(state, id)) if (unassigned.has(n.id)) frontier.get(c)!.add(n.id);
  };
  /** 隣り合う州のうち、その国の州と多く接している州（同じなら勝利点の多い州） */
  const pickAdjacent = (c: CountryId): string => {
    let best = '';
    let bestKey = [-1, -1];
    for (const id of [...frontier.get(c)!].sort()) {
      const touch = neighbors(state, id).filter((n) => ownerNow(n.id) === c).length;
      const key = [touch, state.states[id].victoryPoints];
      if (key[0] > bestKey[0] || (key[0] === bestKey[0] && key[1] > bestKey[1])) {
        best = id;
        bestKey = key;
      }
    }
    return best;
  };
  /** 隣り合う州がないとき：その国の州から一番近い州 */
  const pickNearest = (c: CountryId): string => {
    const mine = ownedBy(c);
    let best = '';
    let bestD = Infinity;
    for (const id of [...unassigned].sort()) {
      const s = state.states[id];
      for (const m of mine) {
        const d = Math.hypot(s.x - m.x, s.y - m.y);
        if (d < bestD) {
          bestD = d;
          best = id;
        }
      }
    }
    return best || [...unassigned].sort()[0];
  };

  // 割り当て分に対して取れた割合が一番少ない国から1州ずつ取る（大きい国が先に全部取ってしまわないように）
  const filled = (c: CountryId) => got.get(c)! / quota.get(c)!;
  while (unassigned.size) {
    const order = [...parts].sort((a, b) => filled(a) - filled(b) || (a < b ? -1 : 1));
    // 割り当て分を使い切った後の端数は、隣り合う国のうち取れた割合が少ない国へ
    const c = order.find((x) => deficit(x) > 0) ?? order.find((x) => frontier.get(x)!.size > 0) ?? order[0];
    assign(frontier.get(c)!.size > 0 ? pickAdjacent(c) : pickNearest(c), c);
  }
  return { owners, shares };
}
