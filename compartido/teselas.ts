/**
 * Proveedor de los mapas. El de OpenStreetMap vale para probar, pero no admite mucho tráfico:
 * en producción se pone otro (por ejemplo uno europeo de pago por uso) sin tocar código.
 *
 * - App y panel: VITE_TESELAS y VITE_TESELAS_ATRIBUCION al compilar.
 * - Servidor: VC_TESELAS, para permitir esas imágenes en la política de seguridad (CSP).
 */
export const TESELAS_OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
export const ATRIBUCION_OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

/** El origen (https://servidor) de una plantilla de teselas, para la CSP. */
export function origenTeselas(plantilla: string) {
  try {
    return new URL(plantilla.replace(/\{[a-z]+\}/gi, '0')).origin
  } catch {
    return new URL(TESELAS_OSM.replace(/\{[a-z]+\}/gi, '0')).origin
  }
}
