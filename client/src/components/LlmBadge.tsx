import { useEffect, useState } from 'react';

type LlmStats = {
  mode: 'llm' | 'mock';
  model: string | null;
  effort: string | null;
  keyCheck: 'unchecked' | 'ok' | 'error';
  keyMessage: string;
  calls: number;
  ok: number;
  failed: number;
  lastOkAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  disabled: string | null;
  warnings: string[];
};

const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('ja-JP') : '-');

/** AIの作戦部が LLM で動いているか（/healthz を20秒ごとに確認） */
export function LlmBadge({ fallback }: { fallback: 'llm' | 'mock' }) {
  const [s, setS] = useState<LlmStats | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch('/healthz', { cache: 'no-store' });
        const json = (await res.json()) as { llm?: LlmStats };
        if (alive && json.llm) setS(json.llm);
      } catch {
        /* 通信できないときは前の表示のまま */
      }
    };
    void load();
    const id = window.setInterval(load, 20000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  if (!s) {
    return <span className={`badge ${fallback === 'llm' ? 'ok' : ''}`}>作戦部 {fallback === 'llm' ? 'LLM' : 'モック'}</span>;
  }

  const lines: string[] = [];
  let label: string;
  let cls = '';
  if (s.mode === 'mock') {
    label = 'モック';
    lines.push('AIはルールで動いています（LLMなし）', 'ANTHROPIC_API_KEY を設定すると LLM の作戦部になります');
  } else if (s.disabled || s.keyCheck === 'error') {
    label = 'LLM停止';
    cls = 'ng';
    lines.push(`止まった理由: ${s.disabled ?? s.keyMessage}`, 'いまはルールで動いています');
  } else {
    label = `LLM ${s.ok}${s.failed ? `/失敗${s.failed}` : ''}`;
    cls = s.failed > s.ok ? 'warn' : 'ok';
    lines.push(`モデル ${s.model}（effort ${s.effort}）`, `キー確認: ${s.keyCheck === 'ok' ? 'OK' : '未確認'}`);
    lines.push(`呼び出し ${s.calls}回・成功 ${s.ok}・失敗 ${s.failed}（最後の成功 ${time(s.lastOkAt)}）`);
  }
  if (s.lastError) lines.push(`最後のエラー（${time(s.lastErrorAt)}）: ${s.lastError}`);
  for (const w of s.warnings) lines.push(`注意: ${w}`);

  return (
    <span className={`badge ${cls}`} title={lines.join('\n')}>
      作戦部 {label}
    </span>
  );
}
