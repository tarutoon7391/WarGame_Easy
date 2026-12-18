// 参謀：ゲーム内で1か月に1回、要約を LLM に渡して大方針（攻める・守る・同盟・一言）を決めさせる
// 日々の師団の動かし方は既存の現場層（field.ts）に任せる。ここでは「どの相手を優先するか」を渡すだけ
import type Anthropic from '@anthropic-ai/sdk';
import { LLM_SETTINGS } from '../../../shared/constants';
import type { CountryId, GameState, Policy } from '../../../shared/types';
import { sanitizePolicy } from '../ai/policy';
import { personalityOf } from '../ai/routes';

/** 参謀が決める大方針 */
export type Strategy = {
  attack: CountryId[];
  defend: CountryId[];
  ally: CountryId[];
  statement: string;
};

export const STRATEGY_TOOL: Anthropic.Tool = {
  name: 'set_strategy',
  description: 'これから約1か月の大方針を決める。必ず1回だけ呼ぶ。',
  strict: true,
  input_schema: {
    type: 'object',
    properties: {
      attack: { type: 'array', items: { type: 'string' }, description: '攻める（宣戦布告する）相手の国id。なければ空' },
      defend: { type: 'array', items: { type: 'string' }, description: '国境の守りを厚くする相手の国id。なければ空' },
      ally: { type: 'array', items: { type: 'string' }, description: '同盟を申し込む主要国の国id。なければ空' },
      statement: { type: 'string', description: '指導部の一言。日本語で80字以内' },
    },
    required: ['attack', 'defend', 'ally', 'statement'],
    additionalProperties: false,
  },
};

export const STRATEGY_SYSTEM = `あなたは1936〜1939年を舞台にした戦略シミュレーションゲームで、ある国の「参謀」を担当します。
状況の要約を読み、これから約1か月の大方針を決めて、必ず set_strategy ツールを1回だけ呼んでください。

ルール:
- 決めるのは大方針だけです。師団の動かし方・生産・戦闘の結果は決めません。
- attack は宣戦布告する相手。準備に日数がかかり、相手の同盟国も参戦します。勝ち目のない戦争は避けてください。今は誰とも戦わないなら空にします。
- defend は国境の守りを厚くしたい相手（攻めてきそうな隣国など）。
- ally は同盟を申し込む主要国。
- statement はニュース欄に出る、その国の指導部らしい一言。日本語で80字以内。
- 国の指定には要約に書かれている国id（GER など）を使います。
- 要約に書かれていないことは推測で決めつけないでください。`;

export function strategyPrompt(state: GameState, self: CountryId, summary: string, previous: Strategy | null): string {
  const prev = previous
    ? `前月の方針: 攻める=${previous.attack.join(',') || 'なし'} 守る=${previous.defend.join(',') || 'なし'} 同盟=${previous.ally.join(',') || 'なし'}`
    : '前月の方針: なし（最初の月）';
  return [`あなたの国: ${state.countries[self].name}(${self})`, `国の性格: ${personalityOf(state, self).text}`, prev, '', summary].join('\n');
}

function idList(state: GameState, self: CountryId, raw: unknown): CountryId[] {
  if (!Array.isArray(raw)) return [];
  const out: CountryId[] = [];
  for (const x of raw) {
    if (typeof x !== 'string') continue;
    const id = x.trim().toUpperCase() as CountryId;
    const c = state.countries[id];
    if (!c || id === self || c.capitulated || out.includes(id)) continue;
    out.push(id);
  }
  return out.slice(0, 4);
}

/** LLM の返事を検査して Strategy にする。形が違えば null */
export function parseStrategy(state: GameState, self: CountryId, raw: unknown): Strategy | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const statement = typeof r.statement === 'string' ? [...r.statement.replace(/\s+/g, ' ').trim()].slice(0, LLM_SETTINGS.STATEMENT_MAX).join('') : '';
  return { attack: idList(state, self, r.attack), defend: idList(state, self, r.defend), ally: idList(state, self, r.ally), statement };
}

/**
 * 今のテンプレの方針に、参謀の大方針を重ねる
 * 生産・国家方針・同盟への返事はテンプレのまま。攻める相手・同盟を申し込む相手・一言を差し替え、守る相手を足す
 */
export function mergeStrategy(state: GameState, self: CountryId, base: Policy, s: Strategy): Policy | null {
  const merged = sanitizePolicy(
    state,
    self,
    { ...base, warTargets: s.attack, allianceProposals: s.ally, statement: s.statement || base.statement },
    base,
  );
  if (!merged) return null;
  return { ...merged, guardTargets: s.defend };
}
