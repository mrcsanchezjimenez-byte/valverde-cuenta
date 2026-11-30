import type { CapacitorConfig } from '@capacitor/cli'

/**
 * App nativa (Android e iOS) con Capacitor. Es la misma app web, compilada en la raíz y sin
 * service worker («npm run nativa» o «npm run nativa:demo»).
 *
 * OJO: el identificador (appId) no se puede cambiar una vez publicada en las tiendas.
 * Es provisional hasta tener nombre y dominio (fase 5): ver docs/app-nativa.md.
 */
const config: CapacitorConfig = {
  appId: 'es.valverdecuenta.app',
  appName: 'Valverde Cuenta',
  webDir: 'dist-nativa',
  // Colores de fondo mientras carga, iguales que la app.
  backgroundColor: '#FAF8F3',
  android: { allowMixedContent: false },
  ios: { contentInset: 'never' },
  plugins: {
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
    LocalNotifications: { smallIcon: 'ic_stat_aviso', iconColor: '#1E5B43' },
  },
}

export default config
