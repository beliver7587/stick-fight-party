/**
 * Vite 生产环境构建配置 - 移动端
 * 
 * 功能：
 * 1. 自动添加哈希后缀，避免浏览器缓存问题
 * 2. 支持多环境构建（生产版 base: '/mobile/'，测试版 base: '/test/mobile/'）
 * 3. 长期缓存策略（哈希资源缓存1年，HTML不缓存）
 * 
 * 构建：
 * - 生产版：bun run build:prod
 * - 测试版：bun run build:test
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// 从环境变量读取构建模式（prod/test）
const BUILD_MODE = process.env.BUILD_MODE || 'prod';

export default defineConfig({
  plugins: [react()],
  
  // 多环境 base 路径（移动端短路径 /m/）
  base: BUILD_MODE === 'test' ? '/test/m/' : '/m/',
  
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  
  build: {
    // 输出到暂存目录
    outDir: BUILD_MODE === 'test' 
      ? '../deploy/dist/test/mobile' 
      : '../deploy/dist/prod/mobile',
    emptyOutDir: true,
    
    chunkSizeWarningLimit: 1500,
    
    // 哈希配置（核心）
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name].[hash:8].js',
        assetFileNames: 'assets/[name].[hash:8].[ext]',
        
        manualChunks: {
          react: ['react', 'react-dom'],
          vendor: ['socket.io-client', 'zustand'],
        },
        
        hashCharacters: 'base36',
      },
    },
    
    sourcemap: false,
    minify: 'esbuild',
    esbuild: {
      drop: ['console', 'debugger'],
    },
    target: 'es2020',
  },
  
  server: {
    port: 5174,
    host: true,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        ws: true,
      },
    },
  },
});