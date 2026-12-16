// 停戦：戦争中の2国が戦いを止める。今の前線のまま止まる（TRUCE_DAYS を決めれば、その間は互いに宣戦できない）
import { BALANCE } from '../../../shared/constants';
import type { CountryId, GameState } from '../../../shared/types';
import { haltAction, startReturn } from './orders';
import { addNews, atWar, countryName, divisionsOf, newId } from './helpers';

const pairOf = (a: CountryId, b: CountryId) => (x: { a: CountryId; b: CountryId }) => (x.a === a && x.b === b) || (x.a === b && x.b === a);
const askKey = (from: CountryId, to: CountryId) => `${from}>${to}`;

/** 停戦中なら、互いに宣戦できない残りの日数（停戦していなければ 0） */
export function truceLeft(state: GameState, a: CountryId, b: CountryId): number {
  const t = (state.truces ?? []).find(pairOf(a, b));
  return t ? Math.max(0, t.until - state.day) : 0;
}

/** もう一度申し込めるまでの日数（0 なら申し込める） */
export function peaceAskWait(state: GameState, from: CountryId, to: CountryId): number {
  const last = state.peaceAsks?.[askKey(from, to)];
  if (last === undefined) return 0;
  return Math.max(0, last + BALANCE.PEACE_RETRY_DAYS - state.day);
}

/**
 * 2国の戦争の具合。勝利点（なければ1）で数える。
 * aTook：a が取っている b の元の領土、bTook：b が取っている a の元の領土
 */
export function warBalance(state: GameState, a: CountryId, b: CountryId) {
  let aTook = 0;
  let bTook = 0;
  let aCore = 0;
  let bCore = 0;
  for (const s of Object.values(state.states)) {
    const w = s.victoryPoints + 1;
    if (s.core === a) aCore += w;
    if (s.core === b) bCore += w;
    if (s.core === b && s.owner === a) aTook += w;
    if (s.core === a && s.owner === b) bTook += w;
  }
  return { aTook, bTook, aCore, bCore };
}

/**
 * AIの国（ai）が、other からの停戦の申し込みを受けるか。
 * 始まったばかり・勝っているなら断る。負けているなら受ける。
 * どちらも取ったり取られたりしていなければ、相手より強くないか、長く続いているなら受ける
 */
export function aiPeaceAnswer(state: GameState, ai: CountryId, other: CountryId): { accept: boolean; reason: string } {
  const war = state.wars.find(pairOf(ai, other));
  const days = war ? state.day - war.since : 0;
  if (days < BALANCE.PEACE_MIN_WAR_DAYS) return { accept: false, reason: '戦いは始まったばかり' };
  const b = warBalance(state, ai, other);
  if (b.aTook > b.bTook) return { accept: false, reason: '戦況は有利' };
  if (b.bTook > b.aTook) return { accept: true, reason: '' };
  const mine = divisionsOf(state, ai).length;
  const theirs = divisionsOf(state, other).length;
  if (mine <= theirs || days >= BALANCE.PEACE_STALEMATE_DAYS) return { accept: true, reason: '' };
  return { accept: false, reason: 'まだ戦える' };
}

/** AIの国（ai）から、人が動かす国（other）へ停戦を申し込みたいか：しばらく戦って、負けているとき */
export function aiWantsPeace(state: GameState, ai: CountryId, other: CountryId): boolean {
  const war = state.wars.find(pairOf(ai, other));
  if (!war || state.day - war.since < BALANCE.PEACE_AI_ASK_DAYS) return false;
  const b = warBalance(state, ai, other);
  return b.bTook > b.aTook;
}

/** 停戦を申し込めるか（申し込めないなら理由） */
export function canProposePeace(state: GameState, from: CountryId, to: CountryId): string | null {
  if (from === to || !state.countries[to]) return '相手国が正しくありません';
  if (state.countries[from].capitulated || state.countries[to].capitulated) return '降伏した国とはできません';
  if (!atWar(state, from, to)) return 'その国とは戦争していません';
  if ((state.peaceOffers ?? []).some((o) => o.from === from && o.to === to)) return 'すでに停戦を申し込んでいます';
  const wait = peaceAskWait(state, from, to);
  if (wait > 0) return `あと${wait}日は、もう一度申し込めません`;
  return null;
}

/** 停戦を申し込む。相手から申し込みが来ていれば、そのまま成立。AIの国はその場で答える */
export function proposePeace(state: GameState, from: CountryId, to: CountryId): string | null {
  // 相手からの申し込みが届いている → 受けたのと同じ
  const reverse = (state.peaceOffers ?? []).find((o) => o.from === to && o.to === from);
  if (reverse && atWar(state, from, to)) return respondPeace(state, from, reverse.id, true);
  const reason = canProposePeace(state, from, to);
  if (reason) return reason;
  state.peaceAsks ??= {};
  state.peaceAsks[askKey(from, to)] = state.day;
  const target = state.countries[to];
  if (target.controller === 'ai') {
    const answer = aiPeaceAnswer(state, to, from);
    if (answer.accept) {
      makePeace(state, from, to, `${target.name}が${countryName(state, from)}の停戦の申し込みを受け入れた。`);
    } else {
      addNews(state, 'peace', `${target.name}は${countryName(state, from)}の停戦の申し込みを断った（${answer.reason}）。`, [from, to]);
    }
    return null;
  }
  state.peaceOffers ??= [];
  state.peaceOffers.push({ id: newId(state, 'pc'), from, to, day: state.day, daysLeft: BALANCE.PEACE_OFFER_DAYS });
  addNews(state, 'peace', `${countryName(state, from)}が${target.name}に停戦を申し込んだ。`, [from, to]);
  return null;
}

/** 停戦の申し込みに答える（申し込まれた国だけ） */
export function respondPeace(state: GameState, country: CountryId, offerId: string, accept: boolean): string | null {
  const offer = (state.peaceOffers ?? []).find((o) => o.id === offerId && o.to === country);
  if (!offer) return 'その停戦の申し込みはありません';
  state.peaceOffers = state.peaceOffers.filter((o) => o !== offer);
  if (!atWar(state, offer.from, offer.to)) return 'その戦争はもう終わっています';
  if (!accept) {
    addNews(state, 'peace', `${countryName(state, country)}は${countryName(state, offer.from)}の停戦の申し込みを断った。`, [offer.from, country]);
    return null;
  }
  makePeace(state, offer.from, country, `${countryName(state, country)}が${countryName(state, offer.from)}の停戦の申し込みを受け入れた。`);
  return null;
}

/**
 * 停戦の成立。2国の戦争を終わらせる（TRUCE_DAYS が1日以上なら、その間は互いに宣戦できなくする）。
 * 占領地は今の持ち主のまま（PEACE_RETURN_OCCUPIED なら元の国へ返す）。
 * 相手の州へ向かっていた・攻めていた師団は止まり、海の上の師団は帰る
 */
export function makePeace(state: GameState, a: CountryId, b: CountryId, lead?: string): void {
  if (!atWar(state, a, b)) return;
  state.wars = state.wars.filter((w) => !pairOf(a, b)(w));
  state.truces = (state.truces ?? []).filter((t) => !pairOf(a, b)(t));
  if (BALANCE.TRUCE_DAYS > 0) state.truces.push({ a, b, since: state.day, until: state.day + BALANCE.TRUCE_DAYS });
  state.peaceOffers = (state.peaceOffers ?? []).filter((o) => !((o.from === a && o.to === b) || (o.from === b && o.to === a)));
  state.countries[a].offensives = state.countries[a].offensives.filter((t) => t !== b);
  state.countries[b].offensives = state.countries[b].offensives.filter((t) => t !== a);

  if (BALANCE.PEACE_RETURN_OCCUPIED) {
    for (const s of Object.values(state.states)) {
      if ((s.core === a && s.owner === b) || (s.core === b && s.owner === a)) s.owner = s.core;
    }
  }

  for (const d of Object.values(state.divisions)) {
    if (d.owner !== a && d.owner !== b) continue;
    const other = d.owner === a ? b : a;
    const theirs = (sid: string | null) => !!sid && state.states[sid]?.owner === other;
    if (theirs(d.goal)) d.goal = null;
    if (d.afloat && (theirs(d.attacking) || theirs(d.haltedAt))) {
      if (d.returnLeft <= 0) startReturn(state, d);
      d.goal = null;
      continue;
    }
    if (theirs(d.attacking) || theirs(d.moveTo)) {
      haltAction(d);
      d.goal = null;
    }
    if (!d.afloat && theirs(d.haltedAt)) d.haltedAt = null;
    // 道の途中に相手の州があれば、道を作り直させる
    if (d.path.some((sid) => theirs(sid))) d.path = [];
  }

  const both = `${countryName(state, a)}と${countryName(state, b)}`;
  const tail = BALANCE.PEACE_RETURN_OCCUPIED ? '占領地は元の国へ返された' : '今の前線で戦いが止まる';
  addNews(state, 'peace', `${lead ? `${lead}` : ''}${both}が停戦した。${tail}${BALANCE.TRUCE_DAYS > 0 ? `（${BALANCE.TRUCE_DAYS}日間は互いに宣戦できない）` : ''}。`, [a, b]);
}

/** 毎日：答えのない申し込みは流れる。終わった戦争の申し込み・期間の過ぎた停戦は消す */
export function advancePeace(state: GameState): void {
  if (state.peaceOffers?.length) {
    state.peaceOffers = state.peaceOffers.filter((o) => {
      if (!atWar(state, o.from, o.to)) return false;
      o.daysLeft -= 1;
      if (o.daysLeft > 0) return true;
      addNews(state, 'peace', `${countryName(state, o.to)}は${countryName(state, o.from)}の停戦の申し込みに答えなかった。`, [o.from, o.to]);
      return false;
    });
  }
  if (state.truces?.length) {
    state.truces = state.truces.filter((t) => {
      if (state.countries[t.a].capitulated || state.countries[t.b].capitulated) return false;
      if (t.until > state.day) return true;
      addNews(state, 'peace', `${countryName(state, t.a)}と${countryName(state, t.b)}の停戦の期間が終わった。`, [t.a, t.b]);
      return false;
    });
  }
}
