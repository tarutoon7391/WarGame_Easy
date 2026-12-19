// 1936年1月1日の初期状態を作る
import { BALANCE, DEFAULT_SPEED, DIVISION_STATS, MAJOR_IDS } from '../../../shared/constants';
import type { Country, CountryId, Division, GameState, Policy, State } from '../../../shared/types';
import { loadGameData, minorFocusScale } from '../data';
import { rollRoutes } from '../ai/routes';
import { computeSupplyBases } from './supply';
import { applyBoosts } from '../../../shared/majorBoost';

export function defaultPolicy(): Policy {
  return {
    nextFocusId: null,
    productionRatio: { infantry: 0.5, tank: 0.1, factories: 0.4 },
    warTargets: [],
    allianceProposals: [],
    allianceResponses: [],
    statement: '',
  };
}

export function createInitialState(opts: {
  roomId: string;
  humanCountries: CountryId[];
  seed?: number;
  /** IF世界線を使う（AIの主要国が史実と違う道を選ぶことがある） */
  ifRoutes?: boolean;
  /** 道をくじで決めずに指定する国（国 → 道のID か 'historical'） */
  fixedRoutes?: Record<CountryId, string>;
  /** 同盟あり（省略時はあり） */
  alliances?: boolean;
  /** サドンデス（省略時はなし） */
  suddenDeath?: boolean;
}): GameState {
  const data = loadGameData();
  const states: Record<string, State> = {};
  for (const s of data.states) states[s.id] = { ...s };

  const countries = {} as Record<CountryId, Country>;
  for (const c of data.countries) {
    const capital = data.states.find((s) => s.owner === c.id && s.isCapital);
    if (!capital) throw new Error(`${c.id} の首都がありません`);
    // 人間が選んだ小国：人口が少なすぎて動けないので、裏で人的資源を上乗せする（弱い国ほど多い）
    const human = opts.humanCountries.includes(c.id);
    let bonusPool = 0;
    let manpowerDaily = 0;
    if (human && c.minor) {
      const owned = data.states.filter((s) => s.owner === c.id);
      const scale = minorFocusScale(
        owned.reduce((a, s) => a + s.civFactories + s.milFactories, 0),
        c.divisions.reduce((a, d) => a + d.count, 0),
        c.id,
      );
      bonusPool = Math.round(BALANCE.MINOR_PLAYER_MANPOWER_START * scale);
      manpowerDaily = BALANCE.MINOR_PLAYER_MANPOWER_DAILY * scale;
    }
    countries[c.id] = {
      id: c.id,
      name: c.name,
      major: !c.minor,
      resilient: !!c.minor || !!c.resilient,
      color: c.color,
      textColor: c.textColor,
      controller: opts.humanCountries.includes(c.id) ? 'human' : 'ai',
      capital: capital.id,
      manpowerPool: c.manpowerPool + bonusPool,
      manpowerDaily,
      productionQueue: [],
      constructionQueue: [],
      focusDone: [],
      currentFocus: null,
      modifiers: {
        attack: 0,
        // 小国は祖国防衛で守りに強い（攻め落とされにくく、攻めた側は時間がかかる）
        defense: c.minor ? BALANCE.MINOR_DEFENSE_BONUS : c.resilient ? BALANCE.RESILIENT_MAJOR_DEFENSE_BONUS : 0,
        manpower: 0,
        production: 0,
        construction: 0,
        seaAttack: BALANCE.START_SEA_ATTACK[c.id] ?? 0,
        warPrep: {},
        warPrepAll: 0,
      },
      faction: null,
      offensives: [],
      capitulated: false,
      capitulatedDay: null,
      mobilized: false,
      policy: defaultPolicy(),
      policySource: 'default',
      policyDay: -999,
    };
  }

  // 弱い主要国の強化案（shared/majorBoost.ts。選んだ案だけ）
  applyBoosts(states, (c) => countries[c]?.modifiers);

  const state: GameState = {
    roomId: opts.roomId,
    day: 0,
    speed: DEFAULT_SPEED,
    paused: false,
    states,
    edges: data.edges,
    countries,
    divisions: {},
    wars: [],
    declarations: [],
    allianceExits: [],
    joinRequests: [],
    warPacts: [],
    loans: [],
    peaceOffers: [],
    truces: [],
    peaceAsks: {},
    playerCountries: [...opts.humanCountries],
    proposals: [],
    factions: [],
    battles: [],
    news: [],
    nextId: 0,
    rngState: (opts.seed ?? Math.floor(Math.random() * 2 ** 31)) | 0,
    gameOver: null,
    supplyBases: {},
    supplyLog: {},
    ifRoutes: opts.ifRoutes ?? false,
    alliances: opts.alliances ?? true,
    suddenDeath: opts.suddenDeath ?? false,
    routes: {},
    worldline: [],
    chronicle: [],
    history: [],
  };
  state.supplyBases = computeSupplyBases(state);
  rollRoutes(state, opts.fixedRoutes);

  for (const c of data.countries) {
    for (const d of c.divisions) {
      for (let i = 0; i < d.count; i++) {
        spawnDivision(state, c.id, d.type, d.stateId, 1);
      }
    }
  }
  for (const id of MAJOR_IDS) {
    if (!state.countries[id]?.major) throw new Error(`countries.json に主要国 ${id} がありません`);
  }
  for (const [a, b] of data.wars) state.wars.push({ a, b, since: 0 });
  return state;
}

export function spawnDivision(
  state: GameState,
  owner: CountryId,
  type: Division['type'],
  stateId: string,
  orgRatio = BALANCE.NEW_DIVISION_ORG_RATIO,
): Division {
  state.nextId += 1;
  const div: Division = {
    id: `d${state.nextId}`,
    owner,
    type,
    stateId,
    strength: 100,
    org: DIVISION_STATS[type].maxOrg * orgRatio,
    path: [],
    goal: null,
    haltedAt: null,
    afloat: false,
    returnLeft: 0,
    returnTotal: 0,
    unsupplied: 0,
    moveTo: null,
    moveDaysLeft: 0,
    moveDaysTotal: 0,
    attacking: null,
    attackBySea: false,
    front: null,
    frontStateId: null,
    rallyFrom: null,
  };
  state.divisions[div.id] = div;
  return div;
}
