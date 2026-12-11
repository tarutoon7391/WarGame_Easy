// 宣戦布告・同盟・降伏
import { BALANCE } from '../../../shared/constants';
import type { CountryId, GameState } from '../../../shared/types';
import type { TickContext } from './events';
import { neighbors } from './graph';
import { spawnDivision } from './state';
import {
  activeCountries,
  addNews,
  alliesOf,
  atWar,
  countryName,
  enemiesOf,
  isFriendly,
  newId,
  sameFaction,
  victoryPointsOf,
} from './helpers';

export function warPrepDays(state: GameState, from: CountryId, to: CountryId): number {
  const m = state.countries[from].modifiers;
  const base = state.countries[to].major ? BALANCE.WAR_PREP_DAYS : BALANCE.WAR_PREP_DAYS_MINOR;
  return Math.max(0, Math.round(base + m.warPrepAll + (m.warPrep[to] ?? 0)));
}

/** 宣戦布告を通告する（準備日数のあと開戦） */
export function beginDeclaration(state: GameState, ctx: TickContext, from: CountryId, to: CountryId): void {
  let days = warPrepDays(state, from, to);
  // 同盟の解除を通告中の相手：同盟が切れてから開戦する
  if (sameFaction(state, from, to)) {
    const left = Math.max(exitOf(state, from)?.daysLeft ?? 0, exitOf(state, to)?.daysLeft ?? 0);
    days = Math.max(days, left, 1);
  }
  if (days <= 0) {
    addNews(state, 'war', `${countryName(state, from)}が${countryName(state, to)}に宣戦布告した。`, [from, to]);
    startWar(state, ctx, from, to);
    return;
  }
  state.declarations.push({ from, to, daysLeft: days, total: days });
  // 主要国に宣戦を通告された小国は、開戦を待たずに総動員して国境を固める
  if (state.countries[to].resilient && state.countries[from].major) mobilizeMinor(state, to, from);
  addNews(
    state,
    'declaration',
    `${countryName(state, from)}が${countryName(state, to)}に宣戦布告を通告した（開戦まで${days}日）。`,
    [from, to],
  );
  ctx.events.push({ kind: 'declarationReceived', country: to, from });
}

export function advanceDeclarations(state: GameState, ctx: TickContext): void {
  const remaining = [];
  for (const d of state.declarations) {
    d.daysLeft -= 1;
    if (d.daysLeft > 0) {
      remaining.push(d);
      continue;
    }
    const a = state.countries[d.from];
    const b = state.countries[d.to];
    if (a.capitulated || b.capitulated || sameFaction(state, d.from, d.to) || atWar(state, d.from, d.to)) continue;
    addNews(state, 'war', `${a.name}と${b.name}が開戦した。`, [d.from, d.to]);
    startWar(state, ctx, d.from, d.to);
  }
  state.declarations = remaining;
}

function addWar(state: GameState, ctx: TickContext, a: CountryId, b: CountryId): boolean {
  if (a === b || atWar(state, a, b)) return false;
  if (state.countries[a].capitulated || state.countries[b].capitulated) return false;
  // 主要国に攻められた小国は総動員する（まだなら）
  const mobilize = [a, b].filter((x) => state.countries[x].resilient && state.countries[x === a ? b : a].major);
  state.wars.push({ a, b, since: state.day });
  ctx.events.push({ kind: 'warStarted', country: a, enemy: b });
  ctx.events.push({ kind: 'warStarted', country: b, enemy: a });
  // 敵どうしになった国の間の宣戦準備・同盟提案は取り消す
  state.declarations = state.declarations.filter(
    (d) => !((d.from === a && d.to === b) || (d.from === b && d.to === a)),
  );
  state.proposals = state.proposals.filter((p) => !((p.from === a && p.to === b) || (p.from === b && p.to === a)));
  for (const x of mobilize) mobilizeMinor(state, x, x === a ? b : a);
  return true;
}

/**
 * 小国の総動員：予備役をすぐ師団にする（人的資源は使わない。組織力は7割から。1ゲームに1度だけ）。
 * 半分は首都、残りは攻めてくる国（enemy）との国境の州に分けて置く
 */
export function mobilizeMinor(state: GameState, c: CountryId, enemy?: CountryId): number {
  const country = state.countries[c];
  if (country.mobilized || country.capitulated) return 0;
  const capital = state.states[country.capital];
  if (!capital || capital.owner !== c) return 0;
  country.mobilized = true;
  let daily = 0;
  let states = 0;
  for (const s of Object.values(state.states)) {
    if (s.owner !== c || s.core !== c) continue;
    daily += s.manpower;
    states += 1;
  }
  const n = Math.min(
    country.major ? BALANCE.RESILIENT_MAJOR_MOBILIZE_MAX : BALANCE.MINOR_MOBILIZE_MAX,
    Math.ceil(daily / BALANCE.MINOR_MOBILIZE_PER) + Math.ceil(states / BALANCE.MINOR_MOBILIZE_PER_STATES),
  );
  if (n <= 0) return 0;
  const border = enemy
    ? Object.values(state.states)
        .filter((s) => s.owner === c && neighbors(state, s.id).some((nb) => !nb.edge.sea && state.states[nb.id].owner === enemy))
        .sort((x, y) => y.victoryPoints - x.victoryPoints || (x.id < y.id ? -1 : 1))
        .map((s) => s.id)
    : [];
  for (let i = 0; i < n; i++) {
    const at = border.length && i % 2 === 1 ? border[((i - 1) / 2) % border.length] : capital.id;
    spawnDivision(state, c, 'infantry', at, 0.7);
  }
  addNews(state, 'war', `${country.name}は総動員をかけ、${n}個師団を新たに編成した。`, [c]);
  return n;
}

/** 開戦。同盟国は自動で参戦する（小国を攻めるときは、攻める側の同盟国は加わらない） */
export function startWar(state: GameState, ctx: TickContext, attacker: CountryId, defender: CountryId): void {
  const atkSide = state.countries[defender].major ? [attacker, ...alliesOf(state, attacker)] : [attacker];
  const defSide = [defender, ...alliesOf(state, defender)];
  const joined = new Set<CountryId>();
  for (const x of atkSide) {
    for (const y of defSide) {
      if (addWar(state, ctx, x, y)) {
        if (x !== attacker) joined.add(x);
        if (y !== defender) joined.add(y);
      }
    }
  }
  for (const c of joined) {
    addNews(state, 'war', `${countryName(state, c)}が同盟に従って参戦した。`, [c]);
  }
}

export function proposeAlliance(state: GameState, ctx: TickContext, from: CountryId, to: CountryId): void {
  state.proposals.push({ from, to, day: state.day });
  addNews(state, 'alliance', `${countryName(state, from)}が${countryName(state, to)}に同盟を提案した。`, [from, to]);
  ctx.events.push({ kind: 'allianceProposal', country: to, from });
}

export function expireProposals(state: GameState): void {
  state.proposals = state.proposals.filter((p) => {
    if (state.day - p.day < BALANCE.ALLIANCE_PROPOSAL_EXPIRE_DAYS) return true;
    addNews(state, 'alliance', `${countryName(state, p.to)}は${countryName(state, p.from)}の同盟提案に答えなかった。`, [
      p.from,
      p.to,
    ]);
    return false;
  });
}

/** 2国（とその陣営）が同じ陣営になれるか */
/** 同盟の解除を通告中なら、その通告（自国が出したもの） */
export function exitOf(state: GameState, c: CountryId) {
  return (state.allianceExits ?? []).find((e) => e.country === c);
}

/**
 * 同盟の解除を通告する。すぐには抜けず、ALLIANCE_EXIT_DAYS 日たつと抜ける。
 * それまでは同盟国のまま（互いの領土を通れる）。通告は同盟国に届く
 */
export function noticeLeaveAlliance(state: GameState, ctx: TickContext, c: CountryId): string | null {
  const country = state.countries[c];
  const faction = state.factions.find((f) => f.id === country.faction);
  if (!faction) return '同盟を結んでいません';
  if (exitOf(state, c)) return 'すでに同盟の解除を通告しています';
  const days = BALANCE.ALLIANCE_EXIT_DAYS;
  state.allianceExits ??= [];
  state.allianceExits.push({ country: c, daysLeft: days, total: days });
  const others = faction.members.filter((m) => m !== c);
  // 抜ける国とやりとり中の同盟提案は取り消す
  state.proposals = state.proposals.filter((p) => p.from !== c && p.to !== c);
  addNews(
    state,
    'alliance',
    `${country.name}が${faction.name}からの離脱を通告した（解除まで${days}日）。`,
    [c, ...others],
  );
  for (const m of others) ctx.events.push({ kind: 'allianceExitNotice', country: m, from: c });
  return null;
}

/** 同盟の解除通告を取り消す（同盟はそのまま続く） */
export function cancelLeaveAlliance(state: GameState, c: CountryId): string | null {
  const e = exitOf(state, c);
  if (!e) return '同盟の解除を通告していません';
  state.allianceExits = state.allianceExits.filter((x) => x !== e);
  const country = state.countries[c];
  const faction = state.factions.find((f) => f.id === country.faction);
  addNews(state, 'alliance', `${country.name}が同盟の解除通告を取り消した${faction ? `（${faction.name}）` : ''}。`, [c, ...(faction?.members.filter((m) => m !== c) ?? [])]);
  return null;
}

/** 解除通告の日数を進め、期限が来た国を同盟から抜けさせる */
export function advanceAllianceExits(state: GameState): void {
  if (!state.allianceExits?.length) return;
  const remaining = [];
  let changed = false;
  for (const e of state.allianceExits) {
    const c = state.countries[e.country];
    if (c.capitulated || !c.faction) continue; // 降伏した・同盟が先になくなった
    e.daysLeft -= 1;
    if (e.daysLeft > 0) {
      remaining.push(e);
      continue;
    }
    leaveAlliance(state, e.country);
    changed = true;
  }
  state.allianceExits = remaining;
  // 抜けた国の師団が元の同盟国の領土にいたら、近くの自国の州へ戻す
  if (changed) relocateStranded(state);
}

/**
 * 同盟（陣営）から抜ける。残りが1国になったら同盟そのものがなくなる。
 * 戦争はそのまま（すでに戦っている相手とは戦い続ける）。元の同盟国の州にいる師団は、次の日に近くの自国の州へ戻る
 */
export function leaveAlliance(state: GameState, c: CountryId): string | null {
  const country = state.countries[c];
  const faction = state.factions.find((f) => f.id === country.faction);
  if (!faction) return '同盟を結んでいません';
  const others = faction.members.filter((m) => m !== c);
  const oldName = faction.name;
  country.faction = null;
  faction.members = others;
  if (others.length < 2) {
    for (const m of others) state.countries[m].faction = null;
    state.factions = state.factions.filter((f) => f.id !== faction.id);
  } else {
    faction.name = others.length > 2 ? `${state.countries[others[0]].name}陣営` : `${state.countries[others[0]].name}・${state.countries[others[1]].name}同盟`;
  }
  // 元の同盟国とやりとり中の提案は取り消す
  state.proposals = state.proposals.filter((p) => !((p.from === c && others.includes(p.to)) || (p.to === c && others.includes(p.from))));
  addNews(state, 'alliance', `${country.name}が${oldName}から離脱した。`, [c, ...others]);
  return null;
}

export function canAlly(state: GameState, a: CountryId, b: CountryId): string | null {
  if (!state.alliances) return 'このゲームは「同盟なし」です';
  if (a === b) return '自国とは同盟できません';
  const ca = state.countries[a];
  const cb = state.countries[b];
  if (ca.capitulated || cb.capitulated) return '降伏した国とは同盟できません';
  if (!ca.major || !cb.major) return '小国とは同盟できません';
  if (sameFaction(state, a, b)) return 'すでに同盟しています';
  if (exitOf(state, a) || exitOf(state, b)) return '同盟の解除を通告中です';
  const sideA = [a, ...alliesOf(state, a)];
  const sideB = [b, ...alliesOf(state, b)];
  for (const x of sideA) for (const y of sideB) if (atWar(state, x, y)) return '戦争中の陣営とは同盟できません';
  if (state.declarations.some((d) => sideA.includes(d.from) && sideB.includes(d.to)) ||
      state.declarations.some((d) => sideB.includes(d.from) && sideA.includes(d.to))) {
    return '宣戦布告を通告中の相手とは同盟できません';
  }
  return null;
}

/** 同盟成立。陣営をまとめ、互いの戦争に参加する */
export function formAlliance(state: GameState, ctx: TickContext, a: CountryId, b: CountryId): boolean {
  if (canAlly(state, a, b)) return false;
  const ca = state.countries[a];
  const cb = state.countries[b];
  let factionId: string;
  if (!ca.faction && !cb.faction) {
    factionId = newId(state, 'f');
    state.factions.push({ id: factionId, name: `${ca.name}・${cb.name}同盟`, members: [a, b] });
  } else if (ca.faction && !cb.faction) {
    factionId = ca.faction;
    state.factions.find((f) => f.id === factionId)!.members.push(b);
  } else if (!ca.faction && cb.faction) {
    factionId = cb.faction;
    state.factions.find((f) => f.id === factionId)!.members.push(a);
  } else {
    // 両方に陣営がある → a の陣営に合流
    factionId = ca.faction!;
    const fa = state.factions.find((f) => f.id === ca.faction)!;
    const fb = state.factions.find((f) => f.id === cb.faction)!;
    fa.members.push(...fb.members);
    state.factions = state.factions.filter((f) => f.id !== fb.id);
  }
  const faction = state.factions.find((f) => f.id === factionId)!;
  for (const m of faction.members) state.countries[m].faction = factionId;
  if (faction.members.length > 2) {
    faction.name = `${state.countries[faction.members[0]].name}陣営`;
  }

  addNews(state, 'alliance', `${ca.name}と${cb.name}が同盟を結んだ（${faction.name}）。`, [a, b]);

  // 陣営の誰かが戦っている相手とは、全員が戦争状態になる
  for (const m of faction.members) {
    const enemies = new Set<CountryId>();
    // 小国との戦争は、その国だけの戦争（同盟国は加わらない）
    for (const x of faction.members) for (const e of enemiesOf(state, x)) if (state.countries[e].major) enemies.add(e);
    for (const e of enemies) {
      if (faction.members.includes(e)) continue;
      if (addWar(state, ctx, m, e)) {
        addNews(state, 'war', `${countryName(state, m)}が同盟に従って${countryName(state, e)}と戦争状態に入った。`, [m, e]);
      }
    }
  }
  return true;
}

/**
 * 州の支配を変える。同盟国の中核州なら元の国へ返す。
 * 首都の隣の州なら元の持ち主に出来事を知らせる。
 */
export function captureState(state: GameState, ctx: TickContext, stateId: string, by: CountryId): void {
  const s = state.states[stateId];
  const prev = s.owner;
  let newOwner = by;
  if (s.core !== by && s.core !== prev && !state.countries[s.core].capitulated && sameFaction(state, s.core, by)) {
    newOwner = s.core; // 同盟国の領土を解放
  }
  if (newOwner === prev) return;
  s.owner = newOwner;
  // 失った州の建設は取り消す
  const prevCountry = state.countries[prev];
  prevCountry.constructionQueue = prevCountry.constructionQueue.filter((q) => q.stateId !== stateId);

  if (s.victoryPoints >= 8 || s.isCapital) {
    addNews(state, 'capture', `${countryName(state, by)}が${s.name}を占領した。`, [by, prev]);
  }
  const prevCapital = prevCountry.capital;
  if (neighbors(state, prevCapital).some((n) => n.id === stateId)) {
    ctx.events.push({ kind: 'capitalNeighborLost', country: prev, stateId });
  }
}

/** 首都を取られた国は降伏する（小国は、領土がまだ大きく残っていれば首都を移して戦い続ける） */
export function checkCapitulations(state: GameState, ctx: TickContext): void {
  for (const c of activeCountries(state)) {
    const capital = state.states[c.capital];
    if (capital.owner !== c.id && atWar(state, c.id, capital.owner)) {
      if (c.resilient && relocateCapital(state, c.id)) continue;
      capitulate(state, ctx, c.id);
    }
  }
}

/**
 * 首都の移転（重慶遷都のように）。元の領土（首都以外の中核州）のうち、勝利点で半分以上・州の数で4割以上をまだ持っていれば、
 * 持っている中核州で一番大きな町（勝利点→工場→元の首都から遠い順）を新しい首都にして補給の拠点にする
 */
export function relocateCapital(state: GameState, c: CountryId): boolean {
  const country = state.countries[c];
  // 失った首都そのものは数えない（首都は大きな町なので、入れると首都を失っただけで半分を割ってしまう）
  const core = Object.values(state.states).filter((s) => s.core === c && s.id !== country.capital);
  const held = core.filter((s) => s.owner === c);
  const vp = (list: typeof core) => list.reduce((sum, s) => sum + s.victoryPoints, 0);
  if (held.length === 0) return false;
  if (vp(held) < vp(core) * BALANCE.MINOR_RELOCATE_VP_RATIO) return false;
  if (held.length < core.length * BALANCE.MINOR_RELOCATE_STATE_RATIO) return false;
  const old = state.states[country.capital];
  const dist = (s: (typeof core)[number]) => Math.hypot(s.x - old.x, s.y - old.y);
  const next = [...held].sort(
    (a, b) =>
      b.victoryPoints - a.victoryPoints ||
      b.civFactories + b.milFactories - (a.civFactories + a.milFactories) ||
      dist(b) - dist(a) ||
      (a.id < b.id ? -1 : 1),
  )[0];
  old.isCapital = false;
  next.isCapital = true;
  country.capital = next.id;
  const bases = (state.supplyBases[c] ??= []);
  if (!bases.includes(next.id)) bases.push(next.id);
  // 新しい首都で生産が続けられるように、完成待ちの師団もそのまま
  addNews(state, 'capitulation', `${country.name}は首都${old.name}を失ったが、首都を${next.name}へ移して戦いを続ける。`, [c]);
  return true;
}

export function capitulate(state: GameState, ctx: TickContext, loser: CountryId): void {
  const c = state.countries[loser];
  if (c.capitulated) return;
  const enemies = enemiesOf(state, loser).filter((e) => !state.countries[e].capitulated);

  // 主導国 = 降伏国の中核州を一番多く占領している敵（主要国を優先。同数なら勝利点が多い国）
  let leader: CountryId | null = null;
  let best = -1;
  for (const e of enemies) {
    const held = Object.values(state.states).filter((s) => s.core === loser && s.owner === e).length;
    const score = (state.countries[e].major ? 1e6 : 0) + held * 1000 + victoryPointsOf(state, e);
    if (score > best) {
      best = score;
      leader = e;
    }
  }

  if (leader) {
    for (const s of Object.values(state.states)) {
      if (s.owner === loser) s.owner = leader;
    }
  }
  for (const d of Object.values(state.divisions)) {
    if (d.owner === loser) delete state.divisions[d.id];
  }
  state.wars = state.wars.filter((w) => w.a !== loser && w.b !== loser);
  state.declarations = state.declarations.filter((d) => d.from !== loser && d.to !== loser);
  state.proposals = state.proposals.filter((p) => p.from !== loser && p.to !== loser);
  state.allianceExits = (state.allianceExits ?? []).filter((e) => e.country !== loser);
  if (c.faction) {
    const f = state.factions.find((x) => x.id === c.faction);
    if (f) {
      f.members = f.members.filter((m) => m !== loser);
      if (f.members.length < 2) {
        for (const m of f.members) state.countries[m].faction = null;
        state.factions = state.factions.filter((x) => x.id !== f.id);
      }
    }
    c.faction = null;
  }
  for (const oc of Object.values(state.countries)) {
    oc.offensives = oc.offensives.filter((t) => t !== loser);
  }
  c.capitulated = true;
  c.capitulatedDay = state.day;
  c.offensives = [];
  c.productionQueue = [];
  c.constructionQueue = [];
  c.currentFocus = null;

  const text = !leader
    ? `${c.name}が降伏した。`
    : c.major
      ? `${c.name}が降伏した。残りの領土は${countryName(state, leader)}のものになった。`
      : `${c.name}が降伏し、${countryName(state, leader)}に併合された。工場と人的資源は${countryName(state, leader)}のものになる。`;
  addNews(state, 'capitulation', text, leader ? [loser, leader] : [loser]);
  ctx.events.push({ kind: 'capitulated', country: loser });
  relocateStranded(state);
}

/**
 * 味方でない州に取り残された師団を、一番近い味方の州へ移す（なければ消える）。
 * 降伏や同盟の変化で起きる。
 */
export function relocateStranded(state: GameState): void {
  for (const d of Object.values(state.divisions)) {
    const owner = state.states[d.stateId].owner;
    if (isFriendly(state, d.owner, owner)) continue;
    // 幅優先で一番近い味方の州
    const seen = new Set([d.stateId]);
    let frontier = [d.stateId];
    let found: string | null = null;
    while (frontier.length && !found) {
      const next: string[] = [];
      for (const id of frontier) {
        for (const n of neighbors(state, id)) {
          if (seen.has(n.id)) continue;
          seen.add(n.id);
          if (state.states[n.id].owner === d.owner || isFriendly(state, d.owner, state.states[n.id].owner)) {
            found = n.id;
            break;
          }
          next.push(n.id);
        }
        if (found) break;
      }
      frontier = next;
    }
    if (!found) {
      delete state.divisions[d.id];
      continue;
    }
    d.stateId = found;
    d.path = [];
    d.moveTo = null;
    d.moveDaysLeft = 0;
    d.attacking = null;
    d.attackBySea = false;
    d.goal = null;
    d.haltedAt = null;
    d.afloat = false;
    d.returnLeft = 0;
    d.returnTotal = 0;
    d.unsupplied = 0;
    d.frontStateId = null;
  }
}
