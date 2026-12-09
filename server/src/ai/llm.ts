// LLM作戦部：Anthropic API に状況の要約を渡し、tool use で方針(JSON)を返させる
import Anthropic from '@anthropic-ai/sdk';
import { COUNTRY_IDS, LLM_SETTINGS } from '../../../shared/constants';
import type { CountryId } from '../../../shared/types';
import { PERSONALITIES } from './personalities';
import type { CountrySummary } from './summary';

export type LlmConfig = {
  model: string;
  effort: 'low' | 'medium' | 'high' | null;
};

export function llmConfigFromEnv(): LlmConfig | null {
  if (process.env.LLM_MODE === 'mock') return null;
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const effortEnv = (process.env.LLM_EFFORT ?? 'low').trim();
  const effort = effortEnv === 'low' || effortEnv === 'medium' || effortEnv === 'high' ? effortEnv : null;
  return {
    // 開発中は安い Haiku 系。LLM_MODEL で差し替える
    model: process.env.LLM_MODEL?.trim() || 'claude-haiku-5-5',
    effort,
  };
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) client = new Anthropic({ timeout: LLM_SETTINGS.TIMEOUT_MS, maxRetries: 1 });
  return client;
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
- 国の id は GER(ドイツ) SOV(ソ連) ENG(イギリス) FRA(フランス) JAP(日本) です。
- ゲームは1939年12月31日に終わり、そのとき支配している州の勝利点の合計が一番多い国が勝ちます。首都を取られた国は降伏します。`;

function policyTool(self: CountryId, focusIds: string[]): Anthropic.Tool {
  const others = COUNTRY_IDS.filter((id) => id !== self);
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
        warTargets: { type: 'array', items: { type: 'string', enum: others }, description: '攻める予定の国' },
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
export async function askGeneralStaff(config: LlmConfig, self: CountryId, summary: CountrySummary): Promise<LlmResult> {
  const personality = PERSONALITIES[self];
  const focusIds = summary.availableFocuses.map((f) => f.id);
  const userText =
    `あなたの国: ${summary.self.name} (${self})\n` +
    `国の性格: ${personality.text}\n\n` +
    `状況の要約(JSON):\n${JSON.stringify(summary)}\n\n` +
    `set_policy ツールで方針を返してください。`;
  try {
    const response = await getClient().messages.create({
      model: config.model,
      max_tokens: 8000,
      system: SYSTEM_PROMPT,
      tools: [policyTool(self, focusIds)],
      tool_choice: { type: 'auto' },
      ...(config.effort ? { output_config: { effort: config.effort } } : {}),
      messages: [{ role: 'user', content: userText }],
    });
    if (response.stop_reason === 'refusal') return { ok: false, reason: 'refusal' };
    if (response.stop_reason === 'max_tokens') return { ok: false, reason: 'max_tokens' };
    const block = response.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use' && b.name === 'set_policy',
    );
    if (!block) return { ok: false, reason: 'set_policy が呼ばれなかった' };
    return { ok: true, input: block.input };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return { ok: false, reason: 'APIキーが無効', fatal: true };
    if (err instanceof Anthropic.PermissionDeniedError) return { ok: false, reason: '権限がない', fatal: true };
    if (err instanceof Anthropic.NotFoundError) return { ok: false, reason: `モデルが見つからない (${config.model})`, fatal: true };
    if (err instanceof Anthropic.BadRequestError) return { ok: false, reason: `リクエスト不正: ${err.message}` };
    if (err instanceof Anthropic.RateLimitError) return { ok: false, reason: 'レート制限' };
    if (err instanceof Anthropic.APIConnectionTimeoutError) return { ok: false, reason: 'タイムアウト' };
    if (err instanceof Anthropic.APIError) return { ok: false, reason: `APIエラー ${err.status ?? ''}` };
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
