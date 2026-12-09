// ローカル用：プロジェクト直下の .env を読む（Railway では Variables がそのまま環境変数に入るので不要）。
// APIキーは PC 全体の環境変数に入れないこと（Claude Code がそのキーを拾って API 課金に切り替わるため）。
import fs from 'node:fs';

if (fs.existsSync('.env')) {
  try {
    process.loadEnvFile('.env');
    console.log('.env を読み込みました');
  } catch (err) {
    console.warn('.env を読めませんでした:', err instanceof Error ? err.message : err);
  }
}
