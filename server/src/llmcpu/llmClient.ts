// LLM CPU国（試作）が API を呼ぶのは、必ずこのファイルを通す。
// - キーは環境変数 ANTHROPIC_API_KEY からサーバー側でだけ読む。値はログにもエラーにも出さない
// - どんな失敗でも例外は投げず { ok: false, reason } を返す（呼んだ側はテンプレ動作のまま続ける）
// - 続けて失敗したら、しばらく呼ぶのをやめる。キー無効・残高不足などは再起動まで止める
import Anthropic from '@anthropic-ai/sdk';
import { LLM_CPU_DEFAULTS, type LlmCpuConfig } from './config';

export type LlmOk<T> = { ok: true; value: T };
export type LlmFail = { ok: false; reason: string; /** 呼ばずに断った（停止中・スイッチオフなど） */ skipped?: boolean };
export type LlmResult<T> = LlmOk<T> | LlmFail;

/** API に渡すもの（SDK の型をそのまま使う） */
export type LlmRequest = {
  system: string;
  user: string;
  maxTokens: number;
  /** 指定すると、このツールを1回呼ばせてその入力(JSON)を返す */
  tool?: Anthropic.Tool;
};

/** 画面や /healthz に出してよい状態（キーは絶対に入れない） */
export const llmCpuStats = {
  calls: 0,
  ok: 0,
  failed: 0,
  skipped: 0,
  failStreak: 0,
  /** この時刻（ミリ秒）までは呼ばない */
  coolingUntil: 0,
  /** 致命的な失敗で、再起動まで止めた理由 */
  stopped: null as string | null,
  lastError: null as string | null,
  lastOkAt: null as string | null,
};

let config: LlmCpuConfig | null = null;
let client: Anthropic | null = null;
/** テスト用：本物の API の代わりに呼ぶ関数 */
let fakeTransport: ((req: Anthropic.MessageCreateParamsNonStreaming) => Promise<Anthropic.Message>) | null = null;

/** 起動時に1回呼ぶ。スイッチオフならクライアントを作らない */
export function initLlmClient(c: LlmCpuConfig): void {
  config = c;
  client = null;
}

export function setLlmTransportForTest(fn: typeof fakeTransport): void {
  fakeTransport = fn;
}

export function resetLlmClientForTest(): void {
  Object.assign(llmCpuStats, { calls: 0, ok: 0, failed: 0, skipped: 0, failStreak: 0, coolingUntil: 0, stopped: null, lastError: null, lastOkAt: null });
  client = null;
}

function getClient(): Anthropic {
  if (!client) {
    const key = (process.env.ANTHROPIC_API_KEY ?? '').trim().replace(/^["']|["']$/g, '');
    // 再試行はしない（待ち時間がタイムアウトの何倍にも延びるため）。失敗したらその回は諦める
    client = new Anthropic({ apiKey: key, timeout: config?.timeoutMs ?? LLM_CPU_DEFAULTS.TIMEOUT_MS, maxRetries: 0 });
  }
  return client;
}

/** 今呼べるか。呼べないなら理由 */
export function unavailableReason(now = Date.now()): string | null {
  if (!config || !config.enabled) return config?.reason ?? '未設定';
  if (llmCpuStats.stopped) return `停止中: ${llmCpuStats.stopped}`;
  if (now < llmCpuStats.coolingUntil) return `連続失敗のため休止中（あと${Math.ceil((llmCpuStats.coolingUntil - now) / 1000)}秒）`;
  return null;
}

/** 失敗の理由を日本語にする。キーの値は入らない（SDK のメッセージも使わない） */
function classify(err: unknown, model: string): { reason: string; fatal: boolean } {
  if (err instanceof Anthropic.AuthenticationError) return { reason: 'APIキーが無効', fatal: true };
  if (err instanceof Anthropic.PermissionDeniedError) return { reason: 'このキーには権限がない', fatal: true };
  if (err instanceof Anthropic.NotFoundError) return { reason: `モデルが見つからない (${model})`, fatal: true };
  if (err instanceof Anthropic.EnforcedSpendLimitReachedError) return { reason: '月の利用上限に達した', fatal: true };
  if (err instanceof Anthropic.APIError && (err.status === 402 || err.type === 'billing_error')) return { reason: '残高・支払いの問題（クレジット切れなど）', fatal: true };
  if (err instanceof Anthropic.RateLimitError) return { reason: 'レート制限', fatal: false };
  if (err instanceof Anthropic.APIConnectionTimeoutError) return { reason: 'タイムアウト', fatal: false };
  if (err instanceof Anthropic.APIConnectionError) return { reason: 'APIにつながらない', fatal: false };
  if (err instanceof Anthropic.BadRequestError) return { reason: 'リクエストが不正', fatal: false };
  if (err instanceof Anthropic.APIError) return { reason: `APIエラー ${err.status ?? ''}`.trim(), fatal: false };
  return { reason: '予期しないエラー', fatal: false };
}

function fail(reason: string, fatal: boolean): LlmFail {
  llmCpuStats.failed++;
  llmCpuStats.failStreak++;
  llmCpuStats.lastError = reason;
  if (fatal) {
    llmCpuStats.stopped = reason;
    console.warn(`[LLM CPU] ${reason}。再起動まで API を呼びません（CPUはテンプレで動きます）`);
  } else if (llmCpuStats.failStreak >= LLM_CPU_DEFAULTS.FAIL_STREAK) {
    llmCpuStats.coolingUntil = Date.now() + LLM_CPU_DEFAULTS.COOLDOWN_MS;
    llmCpuStats.failStreak = 0;
    console.warn(`[LLM CPU] ${LLM_CPU_DEFAULTS.FAIL_STREAK}回続けて失敗（${reason}）。${LLM_CPU_DEFAULTS.COOLDOWN_MS / 60_000}分休みます`);
  }
  return { ok: false, reason };
}

function skip(reason: string): LlmFail {
  llmCpuStats.skipped++;
  return { ok: false, reason, skipped: true };
}

async function send(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> {
  if (fakeTransport) {
    // テストでもタイムアウトは本物と同じに効かせる
    const ms = config?.timeoutMs ?? LLM_CPU_DEFAULTS.TIMEOUT_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        fakeTransport(params),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Anthropic.APIConnectionTimeoutError()), ms);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  return await getClient().messages.create(params);
}

/** 1回呼ぶ。tool を渡せば JSON（ツールの入力）、渡さなければ文章を返す */
export async function askLlm(req: LlmRequest & { tool: Anthropic.Tool }): Promise<LlmResult<unknown>>;
export async function askLlm(req: LlmRequest & { tool?: undefined }): Promise<LlmResult<string>>;
export async function askLlm(req: LlmRequest): Promise<LlmResult<unknown>> {
  const why = unavailableReason();
  if (why) return skip(why);
  const model = config!.model;
  llmCpuStats.calls++;
  try {
    const response = await send({
      model,
      max_tokens: req.maxTokens,
      system: req.system,
      // 考える量は少なめ（速く・安く）
      output_config: { effort: 'low' },
      ...(req.tool ? { tools: [req.tool], tool_choice: { type: 'auto' as const } } : {}),
      messages: [{ role: 'user', content: req.user }],
    });
    if (response.stop_reason === 'refusal') return fail('断られた', false);
    if (response.stop_reason === 'max_tokens') return fail('長すぎて途中で切れた', false);
    let value: unknown;
    if (req.tool) {
      const block = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use' && b.name === req.tool!.name);
      if (!block) return fail(`${req.tool.name} が呼ばれなかった`, false);
      value = block.input;
    } else {
      value = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('')
        .trim();
      if (!value) return fail('返事が空', false);
    }
    llmCpuStats.ok++;
    llmCpuStats.failStreak = 0;
    llmCpuStats.lastOkAt = new Date().toISOString();
    return { ok: true, value };
  } catch (err) {
    const { reason, fatal } = classify(err, model);
    return fail(reason, fatal);
  }
}

/** 接続テスト：とても短い呼び出しを1回だけして、届くか・使えるかを返す（成功/失敗と理由だけ） */
export async function testConnection(): Promise<{ ok: boolean; reason: string }> {
  // 停止中・休止中でも、確かめるときは1回だけ呼ぶ（スイッチオフ・キー無しのときは呼ばない）
  if (!config || !config.enabled) return { ok: false, reason: config?.reason ?? '未設定' };
  const model = config.model;
  try {
    const response = await send({
      model,
      max_tokens: 200,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: '「OK」とだけ返してください。' }],
    });
    // 返事が来れば、キー・残高・モデル名はすべて通っている
    llmCpuStats.stopped = null;
    llmCpuStats.coolingUntil = 0;
    llmCpuStats.failStreak = 0;
    return { ok: true, reason: `${model} から返事あり（${response.stop_reason ?? '完了'}）` };
  } catch (err) {
    return { ok: false, reason: classify(err, model).reason };
  }
}

/** 画面右上の「作戦部」バッジ用（/healthz の llm。今までの形に合わせる。キーは入れない） */
export function badgeStats() {
  const s = llmCpuStats;
  return {
    mode: config?.enabled ? ('llm' as const) : ('mock' as const),
    model: config?.enabled ? config.model : null,
    effort: config?.enabled ? 'low' : null,
    keyCheck: s.stopped ? ('error' as const) : s.lastOkAt ? ('ok' as const) : ('unchecked' as const),
    keyMessage: s.stopped ?? '',
    calls: s.calls,
    ok: s.ok,
    failed: s.failed,
    lastOkAt: s.lastOkAt,
    lastError: s.lastError,
    lastErrorAt: null,
    disabled: s.stopped,
    warnings: [] as string[],
  };
}
