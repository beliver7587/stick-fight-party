/**
 * Vite 生产环境构建配置 - PC端
 * 
 * 功能：
 * 1. 自动添加哈希后缀，避免浏览器缓存问题
 * 2. 支持多环境构建（生产版 base: '/pc/'，测试版 base: '/test/pc/'）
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
  
  // 多环境 base 路径
  base: BUILD_MODE === 'test' ? '/test/pc/' : '/pc/',
  
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  
  build: {
    // 输出到暂存目录（由部署脚本移动到最终位置）
    outDir: BUILD_MODE === 'test' 
      ? '../deploy/dist/test/pc' 
      : '../deploy/dist/prod/pc',
    emptyOutDir: true,
    
    // 代码分割警告阈值
    chunkSizeWarningLimit: 1500,
    
    // 哈希配置（核心：自动添加哈希后缀）
    rollupOptions: {
      output: {
        // JS文件哈希格式：[name].[8位哈希].js
        entryFileNames: 'assets/[name].[hash:8].js',
        
        // CSS文件哈希格式：[name].[8位哈希].css
        assetFileNames: 'assets/[name].[hash:8].[ext]',
        
        // 代码分割（保持原有配置）
        manualChunks: {
          pixi: ['pixi.js'],
          react: ['react', 'react-dom'],
          vendor: ['gsap', 'qrcode.react', 'socket.io-client', 'zustand'],
        },
        
        // 确保哈希基于内容变化
        hashCharacters: 'base36',
      },
    },
    
    // 生成 sourcemap（生产环境可选关闭）
    sourcemap: false,
    
    // 压缩配置
    minify: 'esbuild',
    esbuild: {
      drop: ['console', 'debugger'], // 生产环境移除console
    },
    
    // 目标浏览器
    target: 'es2020',
  },
  
  // 开发服务器（构建时不使用）
  server: {
    port: 5173,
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