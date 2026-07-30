import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

/**
 * Serves `api/judge.ts` during `vite dev`.
 *
 * In production that file is a Vercel function; there is no Vercel in dev, so
 * the same module is loaded through Vite's SSR pipeline and mounted at the same
 * path. One handler, two hosts — the alternative is a dev-only mock, which is
 * the kind of thing that works right up until it diverges from the real one.
 */
function judgeApi(env: Record<string, string>): Plugin {
  return {
    name: 'antinomie:judge-api',
    configureServer(server) {
      // The function reads process.env; in dev the key lives in .env.local,
      // which Vite loads but does not put on process.env by itself
      for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL', 'JUDGE_MODEL', 'JUDGE_EFFORT']) {
        if (env[k] && !process.env[k]) process.env[k] = env[k]
      }
      server.middlewares.use('/api/judge', async (req, res, next) => {
        if (req.method !== 'POST' && req.method !== 'GET') return next()
        try {
          const mod = await server.ssrLoadModule('/api/judge.ts')
          await (mod as { default: (q: unknown, s: unknown) => Promise<void> }).default(req, res)
        } catch (e) {
          res.statusCode = 200
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ ok: false, error: e instanceof Error ? e.message : 'dev-error' }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [vue(), judgeApi(env)],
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
  }
})
