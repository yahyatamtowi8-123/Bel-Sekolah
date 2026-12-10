import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import {
  fetchUpstreamTtsMpeg,
  sanitizeCloudTtsParams,
} from './netlify/functions/_lib/ttsProxy';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Bel Sekolah Otomatis Dwibahasa',
          short_name: 'Bel Sekolah',
          description:
            'Sistem kontrol bel sekolah otomatis dwibahasa (Indonesia & Inggris) siap pakai secara offline.',
          theme_color: '#0f172a',
          background_color: '#f8fafc',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          lang: 'id',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/__\//, /^\/\.netlify\//],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
          navigateFallback: 'index.html',
        },
      }),
      {
        name: 'local-cloud-tts-dev-proxy',
        configureServer(server) {
          const handleTtsRequest = async (
            reqUrlStr: string,
            res: import('http').ServerResponse
          ) => {
            try {
              const reqUrl = new URL(reqUrlStr || '/', 'http://localhost');
              const parsed = sanitizeCloudTtsParams(
                reqUrl.searchParams.get('tl'),
                reqUrl.searchParams.get('q')
              );
              if (!parsed) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({ ok: false, error: 'Missing query text' }));
                return;
              }
              const audio = await fetchUpstreamTtsMpeg(parsed.tl, parsed.q);
              if (!audio) {
                res.statusCode = 502;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({ ok: false, error: 'Upstream TTS unavailable' }));
                return;
              }
              res.statusCode = 200;
              res.setHeader('Content-Type', audio.contentType);
              res.setHeader('Cache-Control', 'public, max-age=86400');
              res.end(Buffer.from(audio.bytes));
            } catch {
              res.statusCode = 500;
              res.end();
            }
          };

          server.middlewares.use('/api/tts', async (req, res, next) => {
            if (req.method !== 'GET') {
              return next();
            }
            await handleTtsRequest(req.url || '/', res);
          });

          server.middlewares.use('/.netlify/functions/', async (req, res) => {
            const reqUrl = new URL(req.url || '/', 'http://localhost');
            const fnName = reqUrl.pathname.replace(/^\/+/, '').split('/')[0];
            if (fnName === 'tts' && req.method === 'GET') {
              await handleTtsRequest(req.url || '/', res);
              return;
            }
            if (req.method === 'OPTIONS') {
              res.statusCode = 204;
              res.end();
              return;
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(
              JSON.stringify({
                ok: false,
                configured: false,
                unconfigured: true,
                fallbackMode: 'firestore_cloud',
                error:
                  'PostgreSQL/Cloud SQL belum ditautkan pada Environment Variables. Sinkronisasi berjalan via Firebase Firestore.',
              })
            );
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
