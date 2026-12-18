// LLM CPU国（試作）の接続テスト。ゲームを始めずに「今 API に届くか」を1回だけ確かめる
// 使い方: npx tsx scripts/llm-cpu-test.ts
// 結果は「成功/失敗と理由」だけ出す。キーの値は出さない
// スイッチ LLM_CPU_ENABLED がオフでも、キーがあれば確かめる（ゲームには影響しない）
import '../server/src/env';
import { readLlmCpuConfig } from '../server/src/llmcpu/config';
import { initLlmClient, testConnection } from '../server/src/llmcpu/llmClient';

const config = readLlmCpuConfig({ ...process.env, LLM_CPU_ENABLED: '1' });
initLlmClient(config);
const result = await testConnection();
console.log(`LLM CPU 接続テスト: ${result.ok ? '成功' : '失敗'}（${result.reason}）`);
process.exitCode = result.ok ? 0 : 1;
