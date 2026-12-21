import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const COMPRESSIBLE_EXT_RE = /\.(js|mjs|css|html|svg|json|webmanifest|txt|xml)$/i;
const MIN_COMPRESS_BYTES = 1024;

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Plugin SSOT Regra 0800 (zero dependÃªncias externas):
 * PrÃ©-comprime artefatos de produÃ§Ã£o em Brotli (qualidade mÃ¡xima 11) + fallback Gzip (nÃ­vel 9).
 */
function sousaRegra0800BrotliPlugin(): Plugin {
  return {
    name: 'sousa-regra-0800-brotli-compression',
    apply: 'build',
    closeBundle(error?: Error): void {
      if (error) return;
      const distDir = path.resolve(import.meta.dirname, 'dist');
      if (!fs.existsSync(distDir)) return;

      for (const filePath of walkFiles(distDir)) {
        if (!COMPRESSIBLE_EXT_RE.test(filePath)) continue;
        const raw = fs.readFileSync(filePath);
        if (raw.length < MIN_COMPRESS_BYTES) continue;

        const br = zlib.brotliCompressSync(raw, {
          params: {
            [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
            [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
            [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
          },
        });
        if (br.length < raw.length) {
          fs.writeFileSync(`${filePath}.br`, br);
        }

        const gz = zlib.gzipSync(raw, {level: 9});
        if (gz.length < raw.length) {
          fs.writeFileSync(`${filePath}.gz`, gz);
        }
      }
    },
  };
}

/**
 * MinificaÃ§Ã£o leve do index.html em build de produÃ§Ã£o (remove comentÃ¡rios e espaÃ§os entre tags).
 */
function sousaMinifyIndexHtmlPlugin(): Plugin {
  return {
    name: 'sousa-minify-index-html',
    apply: 'build',
    transformIndexHtml(html: string): string {
      return html
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/>\s+</g, '><')
        .trim();
    },
  };
}

export default defineConfig(() => {
  return {
    base: '/sousa-sphere-app/',
    plugins: [
      react(),
      tailwindcss(),
      sousaMinifyIndexHtmlPlugin(),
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
          id: '/sousa-sphere-app/',
          name: 'SOUSA Sphere â€” Os 10 Mundos em Uma Esfera Soberana',
          short_name: 'SOUSA Sphere',
          description:
            'Rede social soberana do ecossistema SOUSA 2.0 (sousasphere.com Â· Regra 0800), consolidada na Filosofia Grega, no Direito Romano e na TradiÃ§Ã£o Judaico-CristÃ£.',
          theme_color: '#0A1642',
          background_color: '#FFFFFF',
          display: 'standalone',
          start_url: '/sousa-sphere-app/',
          scope: '/sousa-sphere-app/',
          icons: [
            {src: './pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
            {src: './pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
            {src: './pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      sousaRegra0800BrotliPlugin(),
    ],
    build: {
      target: ['es2020', 'chrome87', 'safari14', 'firefox78', 'edge88'],
      minify: 'oxc',
      cssMinify: 'lightningcss',
      cssCodeSplit: true,
      sourcemap: false,
      assetsInlineLimit: 4096,
      modulePreload: {polyfill: false},
      reportCompressedSize: true,
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/src/master/') || id.includes('\\src\\master\\')) {
              return 'sousa-sphere-master';
            }
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase';
            }
            if (id.includes('node_modules/@vis.gl')) {
              return 'vendor-maps';
            }
            if (id.includes('node_modules/@google/genai')) {
              return 'vendor-genai';
            }
            if (id.includes('node_modules/motion') || id.includes('node_modules/framer-motion')) {
              return 'vendor-motion';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâ€”file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
