// 同盟国への貸し出し（工場・人的資源）。同盟でなくなる（解除・降伏）と返ってくる
import type { CountryId, GameState, Loan } from '../../../shared/types';
import { addNews, countryName, lentFactories, newId, ownFactoryTotals, sameFaction } from './helpers';

/** いま新しく貸せる工場の数（自国の工場 − 貸し出し中） */
export function lendableFactories(state: GameState, c: CountryId): { civ: number; mil: number } {
  const own = ownFactoryTotals(state, c);
  const lent = lentFactories(state, c);
  return { civ: Math.max(0, own.civ - lent.civ), mil: Math.max(0, own.mil - lent.mil) };
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

/** 貸し出す。同じ相手への貸し出しがあれば、そこに足す */
export function lend(state: GameState, from: CountryId, to: CountryId, rawCiv: unknown, rawMil: unknown, rawManpower: unknown): string | null {
  if (!Object.hasOwn(state.countries, to) || from === to) return '相手国が正しくありません';
  const a = state.countries[from];
  const b = state.countries[to];
  if (b.capitulated) return '相手はすでに降伏しています';
  if (!sameFaction(state, from, to)) return '貸し出せるのは同盟国だけです';
  const civ = count(rawCiv);
  const mil = count(rawMil);
  const manpower = count(rawManpower);
  if (civ + mil + manpower <= 0) return '貸し出す量を選んでください';
  const free = lendableFactories(state, from);
  if (civ > free.civ) return `貸せる民需工場は${free.civ}つまでです`;
  if (mil > free.mil) return `貸せる軍需工場は${free.mil}つまでです`;
  if (manpower > Math.floor(a.manpowerPool)) return `貸せる人的資源は${Math.floor(a.manpowerPool).toLocaleString()}までです`;
  state.loans ??= [];
  let loan = state.loans.find((l) => l.from === from && l.to === to);
  if (!loan) {
    loan = { id: newId(state, 'l'), from, to, civ: 0, mil: 0, manpower: 0, day: state.day };
    state.loans.push(loan);
  }
  loan.civ += civ;
  loan.mil += mil;
  loan.manpower += manpower;
  a.manpowerPool -= manpower;
  b.manpowerPool += manpower;
  addNews(state, 'alliance', `${a.name}が${b.name}に${describe({ civ, mil, manpower })}を貸し出した。`, [from, to]);
  return null;
}

function describe(x: { civ: number; mil: number; manpower: number }): string {
  const parts: string[] = [];
  if (x.civ) parts.push(`民需工場${x.civ}`);
  if (x.mil) parts.push(`軍需工場${x.mil}`);
  if (x.manpower) parts.push(`人的資源${x.manpower.toLocaleString()}`);
  return parts.join('・');
}

/** 貸し出しを終える。人的資源は借りた国に残っている分だけ戻る（工場は数え方が戻るだけ） */
export function returnLoan(state: GameState, loan: Loan, reason: string): void {
  state.loans = (state.loans ?? []).filter((l) => l !== loan);
  const a = state.countries[loan.from];
  const b = state.countries[loan.to];
  const back = Math.min(loan.manpower, Math.max(0, Math.floor(b.manpowerPool)));
  b.manpowerPool -= back;
  if (!a.capitulated) a.manpowerPool += back;
  if (a.capitulated) return;
  const what = describe({ civ: loan.civ, mil: loan.mil, manpower: back });
  if (what) addNews(state, 'alliance', `${reason}、${b.name}に貸していた${what}が${a.name}に戻った。`, [loan.from, loan.to]);
}

/** 返してもらう（貸した国から）・返す（借りた国から） */
export function recallLoan(state: GameState, c: CountryId, loanId: string): string | null {
  const loan = (state.loans ?? []).find((l) => l.id === loanId && (l.from === c || l.to === c));
  if (!loan) return 'その貸し出しはありません';
  returnLoan(state, loan, loan.from === c ? `${countryName(state, c)}が貸し出しを打ち切り` : `${countryName(state, c)}が借りていたものを返し`);
  return null;
}

/** 同盟でなくなった（解除・降伏）貸し出しを返す。毎日はじめに呼ぶ */
export function settleLoans(state: GameState): void {
  for (const loan of [...(state.loans ?? [])]) {
    const a = state.countries[loan.from];
    const b = state.countries[loan.to];
    if (a.capitulated || b.capitulated) returnLoan(state, loan, `${a.capitulated ? a.name : b.name}の降伏で`);
    else if (!sameFaction(state, loan.from, loan.to)) returnLoan(state, loan, '同盟が切れたため');
  }
}
