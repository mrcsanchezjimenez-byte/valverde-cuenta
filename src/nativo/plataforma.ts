import { Capacitor } from '@capacitor/core'

/** Dónde se está ejecutando la app: en el navegador (web o PWA) o dentro de la app nativa. */
export const esNativa = Capacitor.isNativePlatform()
export const plataforma = Capacitor.getPlatform() as 'web' | 'android' | 'ios'

/** Dirección pública de la web. En la app nativa location.origin es «https://localhost», que no sirve para compartir. */
export const URL_PUBLICA = import.meta.env.VITE_URL_PUBLICA as string | undefined

/** La app instalada desde el navegador (PWA) se abre sin barra de direcciones. */
export const esInstalada = () =>
  esNativa || window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export const esIphone = () => plataforma === 'ios' || /iPhone|iPad|iPod/.test(navigator.userAgent)
