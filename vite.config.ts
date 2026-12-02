import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  // La base coincide con el nombre del repositorio en GitHub Pages.
  // Con dominio propio o app nativa (Capacitor, modos «nativa» y «nativa-demo»), va en la raíz: VITE_BASE=/
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const base = process.env.VITE_BASE ?? env.VITE_BASE ?? '/valverde-cuenta/'
  // Dentro de la app nativa no hace falta service worker: los archivos ya van en el paquete.
  const nativa = (process.env.VITE_NATIVA ?? env.VITE_NATIVA) === '1'

  return {
    base,
    // La web lleva además la presentación (/presentacion/), que no va dentro de la app nativa.
    build: nativa
      ? { outDir: 'dist-nativa', emptyOutDir: true }
      : { rolldownOptions: { input: { app: 'index.html', presentacion: 'presentacion/index.html' } } },
    // En local, la app pide la agenda al servidor de desarrollo (npm run dev:servidor).
    server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
    plugins: [
      react(),
      VitePWA({
        disable: nativa,
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'iconos/apple-touch-icon.png'],
        manifest: {
          name: 'Valverde Cuenta',
          short_name: 'Valverde Cuenta',
          description: 'La agenda cultural de Valverde del Camino y su yincana por el casco urbano.',
          lang: 'es',
          start_url: './',
          scope: './',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#FFFFFF',
          theme_color: '#FFFFFF',
          icons: [
            { src: 'iconos/icono-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'iconos/icono-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'iconos/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          // La agenda nunca se sirve desde la caché del service worker: la app guarda su propia copia.
          navigateFallbackDenylist: [/^\/api\//, /\/gestion\//, /\/presentacion\//],
          // Recibe las notificaciones y abre la pantalla que toca al pulsarlas.
          importScripts: ['sw-avisos.js'],
        },
      }),
    ],
  }
})
