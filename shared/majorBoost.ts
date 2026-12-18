// 弱い主要国（日本・イタリア・中華民国）の強化案。ゲーム開始時の数字だけを変える（師団の種類は別の作業）。
// ACTIVE_BOOSTS に入れた案だけが本番で効く（2026年12月18日、トーンさんが J3・I1・I3・C1 を選んだ）。
// 試すときは環境変数 WG_BOOST=J1,I2 のように並べると、その案だけを使う（サーバー側だけ）
import type { CountryId, Modifiers, State } from './types';

export type BoostId = 'J1' | 'J2' | 'J3' | 'I1' | 'I2' | 'I3' | 'C1' | 'C2' | 'C3';

export type Boost = {
  country: CountryId;
  /** 画面や報告で使う短い名前 */
  label: string;
  /** 本土（中核で自分が持っている州）の工場枠を合わせてこれだけ増やす（大きい州から順に1つずつ配る） */
  slots?: number;
  /** 開始時の民需工場・軍需工場を足す（大きい州から順に、枠を広げて置く） */
  civ?: number;
  mil?: number;
  /** 本土の州の1日の人的資源をこの倍にする */
  manpowerMult?: number;
  /** 開始時の補正を足す（+0.1 = +10%） */
  mods?: Partial<Pick<Modifiers, 'attack' | 'defense' | 'production' | 'construction' | 'manpower'>>;
};

export const BOOSTS: Record<BoostId, Boost> = {
  // ---- 日本：人的資源が1936年中に尽きて、師団を補充できないまま中国と戦って崩れる ----
  J1: { country: 'JAP', label: '日本：人的資源を1.6倍', manpowerMult: 1.6 },
  J2: { country: 'JAP', label: '日本：工場枠+12・工場+6', slots: 12, civ: 3, mil: 3 },
  J3: { country: 'JAP', label: '日本：攻撃+10%・防御+15%', mods: { attack: 0.1, defense: 0.15 } },
  // ---- イタリア：1937年末に工場枠で頭打ちし、その後2年間伸びない ----
  I1: { country: 'ITA', label: 'イタリア：工場枠+12・工場+6', slots: 12, civ: 3, mil: 3 },
  I2: { country: 'ITA', label: 'イタリア：生産+20%・建設+20%', mods: { production: 0.2, construction: 0.2 } },
  I3: { country: 'ITA', label: 'イタリア：人的資源1.3倍・防御+15%', manpowerMult: 1.3, mods: { defense: 0.15 } },
  // ---- 中華民国：工場が民10・軍3と極端に少なく、軍需工場16で止まる ----
  C1: { country: 'CHI', label: '中華民国：工場枠+10・工場+10', slots: 10, civ: 5, mil: 5 },
  C2: { country: 'CHI', label: '中華民国：人的資源1.5倍', manpowerMult: 1.5 },
  C3: { country: 'CHI', label: '中華民国：生産+25%・攻撃+10%', mods: { production: 0.25, attack: 0.1 } },
};

/** 本番で効かせる案（トーンさんが選んだもの） */
export const ACTIVE_BOOSTS: BoostId[] = ['J3', 'I1', 'I3', 'C1'];

/** 今回の試合で使う案（環境変数 WG_BOOST があればそちら） */
export function activeBoosts(): BoostId[] {
  const env = typeof process !== 'undefined' ? process.env?.WG_BOOST : undefined;
  if (env === undefined) return ACTIVE_BOOSTS;
  // WG_BOOST= （空）なら案なし＝前の数字で試せる
  return env
    .split(',')
    .map((x) => x.trim())
    .filter((x): x is BoostId => x in BOOSTS);
}

/** 州の大きさの順（工場の多い州→枠の多い州→ID）。工場や枠を配る順番 */
function bigFirst(list: State[]): State[] {
  return [...list].sort(
    (a, b) =>
      b.civFactories + b.milFactories - (a.civFactories + a.milFactories) || b.factorySlots - a.factorySlots || (a.id < b.id ? -1 : 1),
  );
}

/** 開始時の州と補正に案を当てる（州は書き換えてよい写し、mods は国ごとの補正） */
export function applyBoosts(
  states: Record<string, State>,
  modsOf: (c: CountryId) => Modifiers | undefined,
  ids: BoostId[] = activeBoosts(),
): void {
  for (const id of ids) {
    const b = BOOSTS[id];
    const home = bigFirst(Object.values(states).filter((s) => s.owner === b.country && s.core === b.country));
    if (!home.length) continue;
    // 工場枠：大きい州から順に1つずつ
    for (let i = 0; i < (b.slots ?? 0); i++) home[i % home.length].factorySlots += 1;
    // 工場：大きい州から順に1つずつ置き、枠が足りなければ広げる
    const place = (n: number, kind: 'civFactories' | 'milFactories') => {
      for (let i = 0; i < n; i++) {
        const s = home[i % home.length];
        s[kind] += 1;
        s.factorySlots = Math.max(s.factorySlots, s.civFactories + s.milFactories);
      }
    };
    place(b.civ ?? 0, 'civFactories');
    place(b.mil ?? 0, 'milFactories');
    if (b.manpowerMult) for (const s of home) s.manpower = Math.round(s.manpower * b.manpowerMult * 10) / 10;
    const m = modsOf(b.country);
    if (m && b.mods) for (const [k, v] of Object.entries(b.mods)) m[k as 'attack'] += v as number;
  }
}
