import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// クライアントは client/ 以下。ビルド結果は client/dist（サーバーが配信する）
// メニューに出す「いつビルドした版か」（日本時間）。スマホで古い版が残っていないか確かめるため
const BUILD = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ');

export default defineConfig({
  define: { __BUILD__: JSON.stringify(BUILD) },
  root: 'client',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
