import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// クライアントは client/ 以下。ビルド結果は client/dist（サーバーが配信する）
export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
