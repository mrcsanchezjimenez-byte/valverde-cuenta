import type { Context } from 'hono'
import { ejecutar } from './bd.ts'
import { ipDe } from './contexto.ts'

/**
 * Deja constancia de cada acción importante: entradas, aprobaciones, rechazos, cambios.
 * Dirección lo consulta en el panel («Actividad»).
 */
export function anotar(c: Context | null, usuarioId: number | null, accion: string, objeto = '', detalle = '') {
  ejecutar(
    'INSERT INTO registro (usuario_id, accion, objeto, detalle, ip) VALUES (?, ?, ?, ?, ?)',
    usuarioId, accion, objeto, detalle.slice(0, 500), c ? ipDe(c) : 'consola',
  )
}

/**
 * El registro guarda IP: se borra lo que tiene más de un año (docs/legal/registro-actividades.md).
 * Basta para revisar cualquier incidente y no se guarda más de lo necesario.
 */
export function limpiarRegistro(ahora = new Date()) {
  ejecutar('DELETE FROM registro WHERE fecha < ?', new Date(ahora.getTime() - 365 * 86400_000).toISOString().replace(/\.\d+Z$/, 'Z'))
}
