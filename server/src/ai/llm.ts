// LLM作戦部：Anthropic API に状況の要約を渡し、tool use で方針(JSON)を返させる
import Anthropic from '@anthropic-ai/sdk';
import { LLM_SETTINGS, MAJOR_IDS } from '../../../shared/constants';
import type { CountryId } from '../../../shared/types';
import { PERSONALITIES } from './personalities';
import type { CountrySummary } from './summary';

export type LlmConfig = {
  model: string;
  effort: 'low' | 'medium' | 'high' | null;
};

/** 画面や /healthz に出す LLM の状態（キーそのものは絶対に入れない） */
export const llmStats = {
  mode: 'mock' as 'llm' | 'mock',
  model: null as string | null,
  effort: null as string | null,
  keyCheck: 'unchecked' as 'unchecked' | 'ok' | 'error',
  keyMessage: '',
  calls: 0,
  ok: 0,
  failed: 0,
  lastOkAt: null as string | null,
  lastError: null as string | null,
  lastErrorAt: null as string | null,
  /** 致命的なエラー（キー無効・残高不足など）でサーバー全体の LLM を止めた理由 */
  disabled: null as string | null,
  warnings: [] as string[],
};

// よくある書き間違い。SDK が読むのは ANTHROPIC_API_KEY だけ
const WRONG_KEY_NAMES = [
  'CLAUDE_API_KEY',
  'CLAUDE_KEY',
  'CLAUDE_API_TOKEN',
  'ANTHROPIC_KEY',
  'ANTHROPIC_APIKEY',
  'ANTHROPIC_API_TOKEN',
  'ANTHROPIC_TOKEN',
  'ANTHOROPIC_API_KEY',
  'ANTRHOPIC_API_KEY',
  'ANTHROPIC_API_KEYS',
  'API_KEY',
];

let apiKey: string | null = null;

function cleanKey(raw: string): string {
  let k = raw.trim();
  if ((k.startsWith('"') && k.endsWith('"')) || (k.startsWith("'") && k.endsWith("'"))) k = k.slice(1, -1).trim();
  return k;
}

export function llmConfigFromEnv(): LlmConfig | null {
  const warnings: string[] = [];
  const finish = (config: LlmConfig | null): LlmConfig | null => {
    llmStats.warnings = warnings;
    for (const w of warnings) console.warn(`[作戦部] 注意: ${w}`);
    return config;
  };
  const raw = process.env.ANTHROPIC_API_KEY;
  if (!raw) {
    for (const name of WRONG_KEY_NAMES) {
      if (process.env[name]) warnings.push(`${name} が設定されていますが、読まれるのは ANTHROPIC_API_KEY だけです。変数名を ANTHROPIC_API_KEY に直してください`);
    }
  }
  if (process.env.ANTHROPIC_AUTH_TOKEN) {
    warnings.push('ANTHROPIC_AUTH_TOKEN が設定されています。このゲームでは使わないので消してください（ANTHROPIC_API_KEY だけでよい）');
  }
  if (process.env.LLM_MODE === 'mock' || !raw) return finish(null);

  const key = cleanKey(raw);
  if (key !== raw) warnings.push('ANTHROPIC_API_KEY の前後に空白か引用符が入っていたので取り除いて使います');
  if (key.startsWith('sk-ant-oat')) {
    warnings.push('ANTHROPIC_API_KEY に Claude Code のログイン用トークン (sk-ant-oat…) が入っています。Console で作った APIキー (sk-ant-api…) を入れてください');
    return finish(null);
  }
  if (!key.startsWith('sk-ant-api')) warnings.push('ANTHROPIC_API_KEY が sk-ant-api で始まっていません。Console で作った APIキーか確認してください');
  apiKey = key;

  const effortEnv = (process.env.LLM_EFFORT ?? 'low').trim();
  const effort = effortEnv === 'low' || effortEnv === 'medium' || effortEnv === 'high' ? effortEnv : null;
  const config: LlmConfig = {
    // 開発中は安い Haiku 系。LLM_MODEL で差し替える
    model: process.env.LLM_MODEL?.trim() || 'claude-haiku-5-5',
    effort,
  };
  llmStats.mode = 'llm';
  llmStats.model = config.model;
  llmStats.effort = effort;
  return finish(config);
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) client = new Anthropic({ apiKey: apiKey ?? undefined, timeout: LLM_SETTINGS.TIMEOUT_MS, maxRetries: 1 });
  return client;
}

/** 起動時のキー確認。モデル一覧の取得は無料（残高があるかまでは分からない） */
export async function verifyApiKey(): Promise<void> {
  if (!apiKey) return;
  try {
    await getClient().models.list({ limit: 1 });
    llmStats.keyCheck = 'ok';
    llmStats.keyMessage = 'APIキーは有効です';
    console.log('[作戦部] APIキーの確認: OK（残高は最初の呼び出しで分かります）');
  } catch (err) {
    const { reason } = classifyError(err, llmStats.model ?? '');
    llmStats.keyCheck = 'error';
    llmStats.keyMessage = reason;
    console.warn(`[作戦部] APIキーの確認に失敗: ${reason}`);
  }
}

function classifyError(err: unknown, model: string): { reason: string; fatal?: boolean } {
  if (err instanceof Anthropic.AuthenticationError) return { reason: 'APIキーが無効です（Console で作り直して ANTHROPIC_API_KEY に入れ直す）', fatal: true };
  if (err instanceof Anthropic.PermissionDeniedError) return { reason: 'このキーには権限がありません', fatal: true };
  if (err instanceof Anthropic.NotFoundError) return { reason: `モデルが見つかりません (${model})`, fatal: true };
  // 月の利用上限（ワークスペースや組織の Spend limit）に達した
  if (err instanceof Anthropic.EnforcedSpendLimitReachedError) return { reason: '月の利用上限に達しました（Console の Limits を確認）', fatal: true };
  if (err instanceof Anthropic.APIError && (err.status === 402 || err.type === 'billing_error')) {
    return { reason: `支払い・残高の問題: ${err.apiMessage ?? err.message}`, fatal: true };
  }
  if (err instanceof Anthropic.BadRequestError) return { reason: `リクエスト不正: ${err.apiMessage ?? err.message}` };
  if (err instanceof Anthropic.RateLimitError) return { reason: 'レート制限' };
  if (err instanceof Anthropic.APIConnectionTimeoutError) return { reason: 'タイムアウト' };
  if (err instanceof Anthropic.APIError) return { reason: `APIエラー ${err.status ?? ''} ${err.apiMessage ?? ''}`.trim() };
  return { reason: err instanceof Error ? err.message : String(err) };
}

function recordResult(result: LlmResult): LlmResult {
  const now = new Date().toISOString();
  if (result.ok) {
    llmStats.ok++;
    llmStats.lastOkAt = now;
  } else {
    llmStats.failed++;
    llmStats.lastError = result.reason;
    llmStats.lastErrorAt = now;
    if (result.fatal && !llmStats.disabled) llmStats.disabled = result.reason;
  }
  return result;
}

const SYSTEM_PROMPT = `あなたは1936〜1939年を舞台にした戦略シミュレーションゲームで、ある国の「作戦部」を担当します。
状況の要約(JSON)と国の性格を読んで、これから約1か月の国家方針を決め、必ず set_policy ツールを1回だけ呼んで答えてください。

ルール:
- あなたが決めるのは方針だけです。数値の計算や戦闘の結果は決めません。
- nextFocusId は availableFocuses の id から選びます。選べるものがなければ null。
- productionRatio は infantry(歩兵)・tank(戦車)・factories(工場の建設を重視する度合い) の比率で、合計が1.0になるようにします。
- warTargets は攻める予定の国の id。宣戦布告には準備日数がかかり、相手の同盟国も参戦します。勝ち目のない戦争は避けてください。
- allianceProposals は同盟を申し込む国の id。allianceResponses は incomingAllianceProposals への返事です。
- statement は画面のニュース欄に出す、その国の指導部らしい一言です。日本語で80字以内。
- 主要国の id は GER(ドイツ) SOV(ソ連) ENG(イギリス) FRA(フランス) ITA(イタリア) JAP(日本) USA(アメリカ) です。
- それ以外は小国です（minors に載っています）。小国は自分からは攻めず、同盟もしません。小国が攻められても、ほかの国が小国のために参戦することはありません（小国は自分だけで戦います）。小国に宣戦すると10日で開戦し、首都を取ると降伏して、全土（工場・人的資源ごと）が自国に併合されます。
- 同盟を申し込めるのは主要国だけです。
- ゲームは1939年12月31日に終わり、そのとき支配している州の勝利点の合計が一番多い主要国が勝ちます。首都を取られた国は降伏します。`;

function policyTool(self: CountryId, focusIds: string[], targets: CountryId[]): Anthropic.Tool {
  const others = MAJOR_IDS.filter((id) => id !== self);
  return {
    name: 'set_policy',
    description: 'この国のこれから約1か月の方針を決める。必ず1回だけ呼ぶ。',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        nextFocusId:
          focusIds.length > 0
            ? { anyOf: [{ type: 'string', enum: focusIds }, { type: 'null' }], description: '次に進める国家方針のid' }
            : { type: 'null', description: '選べる国家方針がない' },
        productionRatio: {
          type: 'object',
          properties: {
            infantry: { type: 'number', description: '歩兵の生産比率' },
            tank: { type: 'number', description: '戦車の生産比率' },
            factories: { type: 'number', description: '工場建設を重視する比率' },
          },
          required: ['infantry', 'tank', 'factories'],
          additionalProperties: false,
        },
        warTargets: { type: 'array', items: { type: 'string', enum: targets }, description: '攻める予定の国（主要国・小国）' },
        allianceProposals: { type: 'array', items: { type: 'string', enum: others }, description: '同盟を申し込む国' },
        allianceResponses: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              from: { type: 'string', enum: others },
              accept: { type: 'boolean' },
            },
            required: ['from', 'accept'],
            additionalProperties: false,
          },
          description: '届いている同盟提案への返事',
        },
        statement: { type: 'string', description: 'ニュース欄に出す一言（日本語、80字以内）' },
      },
      required: ['nextFocusId', 'productionRatio', 'warTargets', 'allianceProposals', 'allianceResponses', 'statement'],
      additionalProperties: false,
    },
  };
}

export type LlmResult = { ok: true; input: unknown } | { ok: false; reason: string; fatal?: boolean };

/** 作戦部を呼ぶ。失敗しても例外は投げず、理由を返す（呼び出し側は前の方針のまま続ける） */
export async function askGeneralStaff(
  config: LlmConfig,
  self: CountryId,
  summary: CountrySummary,
  /** 国の性格の文（IF世界線の方針を足したもの）。省略時は史実の性格 */
  personalityText?: string,
): Promise<LlmResult> {
  const personality = { text: personalityText ?? PERSONALITIES[self].text };
  const focusIds = summary.availableFocuses.map((f) => f.id);
  const userText =
    `あなたの国: ${summary.self.name} (${self})\n` +
    `国の性格: ${personality.text}\n\n` +
    `状況の要約(JSON):\n${JSON.stringify(summary)}\n\n` +
    `set_policy ツールで方針を返してください。`;
  llmStats.calls++;
  try {
    const response = await getClient().messages.create({
      model: config.model,
      max_tokens: 8000,
      system: SYSTEM_PROMPT,
      tools: [policyTool(self, focusIds, [...summary.others.map((o) => o.id), ...summary.minors.map((m) => m.id)])],
      tool_choice: { type: 'auto' },
      ...(config.effort ? { output_config: { effort: config.effort } } : {}),
      messages: [{ role: 'user', content: userText }],
    });
    if (response.stop_reason === 'refusal') return recordResult({ ok: false, reason: 'refusal' });
    if (response.stop_reason === 'max_tokens') return recordResult({ ok: false, reason: 'max_tokens' });
    const block = response.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use' && b.name === 'set_policy',
    );
    if (!block) return recordResult({ ok: false, reason: 'set_policy が呼ばれなかった' });
    return recordResult({ ok: true, input: block.input });
  } catch (err) {
    return recordResult({ ok: false, ...classifyError(err, config.model) });
  }
}
