// LLM CPU国（試作）の設定。環境変数はここでだけ読む
// キーの値そのものはどこにも出さない（ログ・画面・GitHub）
import { MAJOR_IDS } from '../../../shared/constants';
import type { CountryId } from '../../../shared/types';

export type LlmCpuConfig = {
  /** 機能全体が動くか（スイッチがオン かつ キーがある） */
  enabled: boolean;
  /** 動かない理由（ログ用。キーの値は入れない） */
  reason: string;
  model: string;
  /** LLM CPUにする国の数（1〜8） */
  count: number;
  /** 国の指定（空なら AI が動かす主要国の先頭から count か国） */
  countries: CountryId[];
  /** LLM_CPU_COUNTRIES=all のとき true：AI が動かす主要国を全部 LLM CPU にする */
  allMajors: boolean;
  /** チャット係が同じ国で続けて話すまでの最短の間隔（ミリ秒） */
  chatIntervalMs: number;
  /** 名前で話しかけられたときの返事を、同じ国で続けて出すまでの最短の間隔（ミリ秒）。自分から話す間隔とは別 */
  replyIntervalMs: number;
  /** 1部屋あたりの API 呼び出しの上限（超えたらその部屋はテンプレに戻す）。Infinity なら上限なし */
  roomCallLimit: number;
  /** 1回の呼び出しのタイムアウト（ミリ秒） */
  timeoutMs: number;
};

export const LLM_CPU_DEFAULTS = {
  MODEL: 'claude-haiku-5-5',
  COUNT: 2,
  MAX_COUNT: 8,
  ROOM_CALL_LIMIT: 300,
  CHAT_INTERVAL_SEC: 180,
  REPLY_INTERVAL_SEC: 20,
  TIMEOUT_MS: 10_000,
  /** 続けてこの回数失敗したら、しばらく呼ぶのをやめる */
  FAIL_STREAK: 3,
  /** 呼ぶのをやめる時間（ミリ秒） */
  COOLDOWN_MS: 5 * 60_000,
};

function truthy(v: string | undefined): boolean {
  return ['1', 'true', 'on', 'yes'].includes((v ?? '').trim().toLowerCase());
}

function intEnv(v: string | undefined, def: number, min: number, max: number): number {
  const n = Number((v ?? '').trim());
  if (!v || !Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

/** 環境変数から設定を作る。env を渡せばテストでも使える */
export function readLlmCpuConfig(env: NodeJS.ProcessEnv = process.env): LlmCpuConfig {
  const switchOn = truthy(env.LLM_CPU_ENABLED);
  const hasKey = !!(env.ANTHROPIC_API_KEY ?? '').trim();
  const rawCountries = (env.LLM_CPU_COUNTRIES ?? '').trim();
  const allMajors = rawCountries.toLowerCase() === 'all';
  const countries = (allMajors ? '' : rawCountries)
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s): s is CountryId => (MAJOR_IDS as string[]).includes(s));
  const base = {
    model: (env.LLM_MODEL ?? '').trim() || LLM_CPU_DEFAULTS.MODEL,
    count: intEnv(env.LLM_CPU_COUNT, LLM_CPU_DEFAULTS.COUNT, 1, LLM_CPU_DEFAULTS.MAX_COUNT),
    countries: [...new Set(countries)].slice(0, LLM_CPU_DEFAULTS.MAX_COUNT),
    allMajors,
    chatIntervalMs: intEnv(env.LLM_CPU_CHAT_INTERVAL_SEC, LLM_CPU_DEFAULTS.CHAT_INTERVAL_SEC, 10, 3600) * 1000,
    replyIntervalMs: intEnv(env.LLM_CPU_REPLY_INTERVAL_SEC, LLM_CPU_DEFAULTS.REPLY_INTERVAL_SEC, 5, 600) * 1000,
    // none（または unlimited）で上限なし。試しに遊ぶとき用
    roomCallLimit: ['none', 'unlimited'].includes((env.LLM_CPU_ROOM_CALL_LIMIT ?? '').trim().toLowerCase())
      ? Infinity
      : intEnv(env.LLM_CPU_ROOM_CALL_LIMIT, LLM_CPU_DEFAULTS.ROOM_CALL_LIMIT, 0, 10_000),
    timeoutMs: LLM_CPU_DEFAULTS.TIMEOUT_MS,
  };
  if (!switchOn) return { ...base, enabled: false, reason: 'LLM_CPU_ENABLED がオフ' };
  if (!hasKey) return { ...base, enabled: false, reason: 'ANTHROPIC_API_KEY がない' };
  const who = base.allMajors ? 'AIの主要国すべて' : base.countries.length ? base.countries.join(',') : `AIの主要国の先頭${base.count}か国`;
  return { ...base, enabled: true, reason: `モデル ${base.model}・${who}・${Number.isFinite(base.roomCallLimit) ? `1部屋${base.roomCallLimit}回まで` : '1部屋の上限なし'}` };
}

/** 起動時に1行だけ出すログ */
export function startupLine(config: LlmCpuConfig): string {
  return `LLM CPU: ${config.enabled ? '有効' : '無効'}（${config.reason}）`;
}
