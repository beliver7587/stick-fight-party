import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// 测试环境配置：base 路径为 /test/pc/
export default defineConfig({
  plugins: [react()],
  base: '/test/pc/',
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  build: {
    outDir: '../deploy/dist/test/pc',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: {
          pixi: ['pixi.js'],
          react: ['react', 'react-dom'],
          vendor: ['gsap', 'qrcode.react', 'socket.io-client', 'zustand'],
        },
      },
    },
  },
});