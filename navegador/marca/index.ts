/**
 * Logo de la institución que acompaña a Valverde Cuenta (el Ayuntamiento, si se suma).
 *
 * Para poner el logo de verdad basta con dejar el archivo en esta carpeta con el nombre
 * `logo-institucion` y su extensión (.svg, .png, .webp o .jpg). No hay que tocar código:
 * la app, el panel y la presentación lo cogen solos. Mientras no esté, sale `ejemplo.svg`,
 * un hueco marcado como «Tu logo aquí».
 *
 * El nombre que acompaña al logo se cambia con VITE_INSTITUCION_NOMBRE, y el logo solo se
 * enseña si VITE_INSTITUCION=1 (así está en la demostración y en la presentación).
 */
const reales = import.meta.glob<string>('./logo-institucion.{svg,png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' })
const ejemplo = import.meta.glob<string>('./ejemplo.svg', { eager: true, query: '?url', import: 'default' })

const real = Object.values(reales)[0]

export const INSTITUCION = {
  /** Se enseña el logo en la app y el panel. */
  visible: import.meta.env.VITE_INSTITUCION === '1',
  nombre: (import.meta.env.VITE_INSTITUCION_NOMBRE as string | undefined) || 'Ayuntamiento de Valverde del Camino',
  logo: real ?? Object.values(ejemplo)[0],
  /** Aún no se ha puesto el logo de verdad: sale el hueco de ejemplo. */
  esEjemplo: !real,
}
