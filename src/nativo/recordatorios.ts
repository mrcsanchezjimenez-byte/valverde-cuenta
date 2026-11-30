/**
 * Recordatorios de tus planes en la app nativa: 2 horas antes de lo que tienes guardado o donde
 * estás apuntado. Se programan en el propio móvil, así que no necesitan servidor ni conexión.
 */
import { LocalNotifications } from '@capacitor/local-notifications'
import type { Evento } from '../datos/tipos'
import { esNativa, plataforma } from './plataforma'

const ANTES_MS = 2 * 3600_000
const MAXIMO = 40

/** Un número estable para cada evento (las notificaciones locales necesitan un id numérico). */
export function idRecordatorio(eventoId: string) {
  let h = 7
  for (const c of eventoId) h = (h * 31 + c.charCodeAt(0)) | 0
  // Por encima de 1e9 para no chocar con las notificaciones de prueba.
  return 1_000_000_000 + (Math.abs(h) % 1_000_000_000)
}

const hora = (d: Date) => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })

let ultimo = ''

export async function programarRecordatorios(eventos: Evento[], activos: boolean, ahora = new Date()) {
  if (!esNativa) return
  const futuros = activos
    ? eventos.filter((e) => !e.cancelado && new Date(e.inicio).getTime() - ANTES_MS > ahora.getTime() + 60_000)
      .sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, MAXIMO)
    : []
  const huella = JSON.stringify(futuros.map((e) => [e.id, e.inicio, e.titulo, e.lugar]))
  if (huella === ultimo) return
  ultimo = huella
  try {
    if (futuros.length && (await LocalNotifications.checkPermissions()).display !== 'granted') return
    const pendientes = await LocalNotifications.getPending()
    const nuestros = pendientes.notifications.filter((n) => n.id >= 1_000_000_000 && (n.extra as { tipo?: string } | undefined)?.tipo === 'recordatorio')
    if (nuestros.length) await LocalNotifications.cancel({ notifications: nuestros.map((n) => ({ id: n.id })) })
    if (!futuros.length) return
    if (plataforma === 'android') {
      await LocalNotifications.createChannel({ id: 'recordatorios', name: 'Recordatorios de tus planes', description: '2 horas antes de lo que tienes guardado', importance: 4 })
    }
    await LocalNotifications.schedule({
      notifications: futuros.map((e) => {
        const inicio = new Date(e.inicio)
        return {
          id: idRecordatorio(e.id),
          title: `A las ${hora(inicio)}: ${e.titulo}`,
          body: `${e.lugar}, ${e.municipio}`,
          channelId: 'recordatorios',
          schedule: { at: new Date(inicio.getTime() - ANTES_MS), allowWhileIdle: true },
          extra: { ruta: `/evento/${e.id}`, tipo: 'recordatorio' },
        }
      }),
    })
  } catch {
    ultimo = ''
  }
}
