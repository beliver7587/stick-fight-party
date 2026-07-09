import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// 测试环境配置：base 路径为 /test/m/
export default defineConfig({
  plugins: [react()],
  base: '/test/m/',
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  build: {
    outDir: '../deploy/dist/test/mobile',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          vendor: ['socket.io-client', 'zustand'],
        },
      },
    },
  },
});