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
      // Resolved relative to root, avoiding node types just for __dirname
      input: {
        // Main application
        main: 'index.html',
        // Control page: the same document rendered bare by markstream.
        // Serves as the comparison baseline and as a typography regression reference.
        plain: 'plain.html',
      },
    },
  },
})
