import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: false,
  },
  assetsInclude: ['**/*.md'],
  build: {
    rollupOptions: {
      // 相对于 root 解析，避免为了 __dirname 而引入 node 类型
      input: {
        // 主应用
        main: 'index.html',
        // 对照页：同一份文档交给 markstream 裸渲染，
        // 用作对比图的基线，也是排版基座的回归参照
        plain: 'plain.html',
      },
    },
  },
})
