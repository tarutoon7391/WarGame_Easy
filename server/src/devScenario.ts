// 開発用：環境変数 WG_SCENARIO を付けて起動したときだけ、決まった場面から始める（画面の確認用。本番では使わない）
import type { GameState } from '../../shared/types';
import { startWar } from './game/diplomacy';
import { newContext } from './game/events';
import { spawnDivision } from './game/state';

export function applyDevScenario(state: GameState, name: string): void {
  const ctx = newContext();
  if (name === 'offshore') {
    // ドイツで見る：北イングランドの沖で待機する師団と、アルザスの手前で立て直している師団
    startWar(state, ctx, 'GER', 'ENG');
    startWar(state, ctx, 'GER', 'FRA');
    for (let i = 0; i < 3; i++) {
      const d = spawnDivision(state, 'GER', i === 0 ? 'tank' : 'infantry', 'ham', 0.15);
      d.afloat = true;
      d.haltedAt = 'nen';
      d.goal = 'nen';
      d.strength = 80;
    }
    for (let i = 0; i < 6; i++) spawnDivision(state, 'ENG', 'infantry', 'nen', 1);
    for (let i = 0; i < 2; i++) {
      const d = spawnDivision(state, 'GER', 'infantry', 'rhl', 0.1);
      d.haltedAt = 'als';
      d.goal = 'als';
    }
    for (let i = 0; i < 5; i++) spawnDivision(state, 'FRA', 'infantry', 'als', 1);
  }
  if (name === 'pocket') {
    // ドイツで見る：フランスの奥で切り離された（補給切れの）師団
    startWar(state, ctx, 'GER', 'FRA');
    const pocket = Object.values(state.states).find((s) => s.name === 'オルレアン') ?? state.states.lyo;
    pocket.owner = 'GER';
    for (let i = 0; i < 4; i++) {
      const d = spawnDivision(state, 'GER', i === 0 ? 'tank' : 'infantry', pocket.id, 0.6);
      d.unsupplied = 5;
    }
  }
}
