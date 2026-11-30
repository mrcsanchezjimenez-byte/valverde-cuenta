/**
 * Avisos al móvil desde la app. Cada persona elige qué quiere recibir; no hace falta cuenta.
 *
 * - En el navegador (y la app instalada desde él): Web Push con el service worker.
 * - En la app nativa: notificaciones de Apple o Google con Capacitor.
 * - En la demostración: todo se queda en este dispositivo y la prueba es una notificación local.
 *
 * El servidor solo guarda la dirección de avisos de este dispositivo y lo elegido, con un secreto
 * que se queda aquí para poder cambiarlo o darse de baja.
 */
import { LocalNotifications } from '@capacitor/local-notifications'
import { PushNotifications } from '@capacitor/push-notifications'
import { useSyncExternalStore } from 'react'
import { escribir, leer } from './index'
import { esInstalada, esIphone, esNativa, plataforma } from './plataforma'

const API = import.meta.env.VITE_API ?? ''
const DEMO = import.meta.env.VITE_DEMO === '1'
/** En Android hacen falta las claves de Firebase en el proyecto: hasta tenerlas, no se ofrecen. */
const ANDROID_LISTO = import.meta.env.VITE_AVISOS_ANDROID === '1'

export interface EstadoAvisos {
  activo: boolean
  /** Planes nuevos de las asociaciones que sigues. */
  seguidos: boolean
  /** Cambios y cancelaciones de lo que tienes guardado o donde estás apuntado. */
  guardados: boolean
  /** «Este finde en Valverde», los viernes por la mañana. */
  finde: boolean
  /** Avisos importantes de Valverde Cuenta (pocos: un evento suspendido, un cambio de recorrido…). */
  importantes: boolean
  /** Recordatorio 2 horas antes de tus planes (solo en la app nativa: no necesita servidor). */
  recordatorios: boolean
  id?: number
  secreto?: string
  destino?: string
  sincronizado?: number
}

const CLAVE = 'vc.avisos'
const INICIAL: EstadoAvisos = { activo: false, seguidos: true, guardados: true, finde: true, importantes: true, recordatorios: true }

let estado: EstadoAvisos = { ...INICIAL, ...leer<Partial<EstadoAvisos>>(CLAVE, {}) }
const oyentes = new Set<() => void>()
function poner(nuevo: EstadoAvisos) {
  estado = nuevo
  escribir(CLAVE, nuevo)
  oyentes.forEach((o) => o())
}
export const useAvisos = () => useSyncExternalStore((o) => {
  oyentes.add(o)
  return () => {
    oyentes.delete(o)
  }
}, () => estado)
export const estadoAvisos = () => estado

/** Lo que el servidor necesita saber para decidir a quién avisar. */
export interface Intereses {
  seguidos: string[]
  eventos: string[]
}
let intereses: Intereses = { seguidos: [], eventos: [] }

const preferencias = () => ({
  finde: estado.finde,
  importantes: estado.importantes,
  seguidos: estado.seguidos ? intereses.seguidos.slice(0, 100) : [],
  eventos: estado.guardados ? intereses.eventos.slice(0, 200) : [],
})

// ——— ¿Se puede en este dispositivo? ———

export type Disponibilidad = { ok: true } | { ok: false; motivo: string }

export function disponibilidad(): Disponibilidad {
  if (DEMO) return { ok: true }
  if (esNativa) {
    if (plataforma === 'android' && !ANDROID_LISTO) return { ok: false, motivo: 'Los avisos en Android llegarán con la versión de la tienda.' }
    return { ok: true }
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    if (esIphone() && !esInstalada()) {
      return { ok: false, motivo: 'En iPhone, primero añade Valverde Cuenta a la pantalla de inicio (Compartir → «Añadir a pantalla de inicio») y ábrela desde ahí.' }
    }
    return { ok: false, motivo: 'Este navegador no admite avisos. Prueba con Chrome, Firefox, Edge o Safari al día.' }
  }
  return { ok: true }
}

// ——— Hablar con el servidor ———

async function pedir<T>(ruta: string, cuerpo: unknown): Promise<T> {
  const r = await fetch(`${API}/api/publico/avisos${ruta}`, {
    method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
  })
  const datos = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw Object.assign(new Error(datos.error ?? 'No se ha podido conectar.'), { estado: r.status })
  return datos
}

type Dispositivo = { tipo: 'web'; destino: string; p256dh: string; auth: string } | { tipo: 'android' | 'ios'; destino: string }

const aBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

async function registroSw() {
  // En desarrollo (npm run dev) no hay service worker: no se espera para siempre.
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, no) => setTimeout(() => no(new Error('Los avisos funcionan en la web publicada o en la app instalada.')), 6000)),
  ])
}

async function dispositivoWeb(pedirPermiso: boolean): Promise<Dispositivo | null> {
  if (pedirPermiso) {
    const permiso = await Notification.requestPermission()
    if (permiso !== 'granted') throw new Error('Sin permiso no podemos avisarte. Puedes darlo en los ajustes del navegador.')
  } else if (Notification.permission !== 'granted') return null
  const reg = await registroSw()
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    const { clave } = await (await fetch(`${API}/api/publico/avisos/claves`, { credentials: 'omit' })).json() as { clave: string | null }
    if (!clave) throw new Error('Los avisos aún no están disponibles.')
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(clave) })
  }
  const j = sub.toJSON()
  return { tipo: 'web', destino: j.endpoint!, p256dh: j.keys!.p256dh, auth: j.keys!.auth }
}

async function dispositivoNativo(pedirPermiso: boolean): Promise<Dispositivo | null> {
  let permiso = await PushNotifications.checkPermissions()
  if (permiso.receive !== 'granted' && pedirPermiso) permiso = await PushNotifications.requestPermissions()
  if (permiso.receive !== 'granted') {
    if (pedirPermiso) throw new Error('Sin permiso no podemos avisarte. Puedes darlo en los ajustes del móvil.')
    return null
  }
  if (plataforma === 'android') {
    await PushNotifications.createChannel({ id: 'avisos', name: 'Avisos de Valverde Cuenta', description: 'Planes nuevos, cambios y lo importante', importance: 3 })
  }
  const oyentes: { remove: () => Promise<void> }[] = []
  const token = await new Promise<string>((resolver, rechazar) => {
    const t = setTimeout(() => rechazar(new Error('El móvil no responde. Inténtalo otra vez.')), 15000)
    void PushNotifications.addListener('registration', (r) => {
      clearTimeout(t)
      resolver(r.value)
    }).then((o) => oyentes.push(o))
    void PushNotifications.addListener('registrationError', () => {
      clearTimeout(t)
      rechazar(new Error('El móvil no ha podido apuntarse a los avisos.'))
    }).then((o) => oyentes.push(o))
    void PushNotifications.register()
  }).finally(() => oyentes.forEach((o) => void o.remove()))
  return { tipo: plataforma as 'android' | 'ios', destino: token }
}

const dispositivo = (pedirPermiso: boolean) => (esNativa ? dispositivoNativo(pedirPermiso) : dispositivoWeb(pedirPermiso))

// ——— Lo que usa la pantalla ———

export async function activarAvisos() {
  const d = disponibilidad()
  if (!d.ok) throw new Error(d.motivo)
  if (DEMO) {
    await permisoLocal()
    poner({ ...estado, activo: true })
    return
  }
  const disp = await dispositivo(true)
  if (!disp) throw new Error('Sin permiso no podemos avisarte.')
  const r = await pedir<{ id: number; secreto: string }>('', { dispositivo: disp, preferencias: preferencias() })
  poner({ ...estado, activo: true, id: r.id, secreto: r.secreto, destino: disp.destino, sincronizado: Date.now() })
}

export async function desactivarAvisos() {
  const { id, secreto } = estado
  poner({ ...estado, activo: false, id: undefined, secreto: undefined, destino: undefined })
  if (DEMO || !id || !secreto) return
  try {
    await pedir('/baja', { id, secreto })
    if (!esNativa) await (await registroSw()).pushManager.getSubscription().then((s) => s?.unsubscribe())
    else await PushNotifications.unregister()
  } catch {
    // Si no hay conexión, el servidor lo olvidará solo cuando el aviso no llegue.
  }
}

export function cambiarAvisos(cambios: Partial<Pick<EstadoAvisos, 'seguidos' | 'guardados' | 'finde' | 'importantes' | 'recordatorios'>>) {
  poner({ ...estado, ...cambios })
  programarSincronizacion()
}

/** Manda un aviso de prueba a este dispositivo. */
export async function probarAvisos() {
  if (DEMO || !estado.id || !estado.secreto) {
    await avisoLocal('Así te llegarán los avisos', 'Todo listo. Puedes cambiar qué recibes cuando quieras.', '/avisos')
    return 'enviado'
  }
  const r = await pedir<{ resultado: string }>('/prueba', { id: estado.id, secreto: estado.secreto })
  return r.resultado
}

// ——— Mantenerlo al día ———

let temporizador: ReturnType<typeof setTimeout> | undefined
function programarSincronizacion() {
  clearTimeout(temporizador)
  temporizador = setTimeout(() => void sincronizar(), 1500)
}

/**
 * Lo llama la app al cambiar lo que sigues o guardas, y al abrirse. Si el móvil ha renovado su
 * dirección de avisos, o el navegador ha quitado el permiso, se pone al día aquí.
 */
export async function sincronizar(forzar = false) {
  if (!estado.activo || DEMO || !estado.id || !estado.secreto) return
  try {
    const disp = await dispositivo(false)
    if (!disp) {
      // Han quitado el permiso desde los ajustes: se da de baja.
      await desactivarAvisos()
      return
    }
    const cambiaDestino = disp.destino !== estado.destino
    await pedir('/preferencias', { id: estado.id, secreto: estado.secreto, preferencias: preferencias(), ...(cambiaDestino || forzar ? { dispositivo: disp } : {}) })
    poner({ ...estado, destino: disp.destino, sincronizado: Date.now() })
  } catch (e) {
    // El servidor ya no conoce este dispositivo (p. ej. lo borró tras mucho tiempo): se queda desactivado.
    if ((e as { estado?: number }).estado === 404) poner({ ...estado, activo: false, id: undefined, secreto: undefined })
  }
}

/** La app le pasa aquí lo que sigue y lo que tiene guardado cada vez que cambia. */
export function ponerIntereses(nuevos: Intereses) {
  const igual = JSON.stringify(nuevos) === JSON.stringify(intereses)
  intereses = nuevos
  if (!igual) programarSincronizacion()
  // Una vez al día como poco, para que el servidor sepa que este dispositivo sigue vivo.
  else if (estado.activo && Date.now() - (estado.sincronizado ?? 0) > 86400_000) programarSincronizacion()
}

// ——— Notificaciones locales (demostración y recordatorios) ———

async function permisoLocal() {
  if (esNativa) {
    const p = await LocalNotifications.requestPermissions()
    if (p.display !== 'granted') throw new Error('Sin permiso no podemos avisarte. Puedes darlo en los ajustes del móvil.')
    return
  }
  if (!('Notification' in window)) throw new Error('Este navegador no admite avisos.')
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Sin permiso no podemos avisarte. Puedes darlo en los ajustes del navegador.')
}

/** Enseña una notificación desde el propio dispositivo, sin servidor. */
export async function avisoLocal(titulo: string, cuerpo: string, ruta: string) {
  if (esNativa) {
    await LocalNotifications.schedule({
      notifications: [{ id: Math.floor(Math.random() * 1e9), title: titulo, body: cuerpo, extra: { ruta }, schedule: { at: new Date(Date.now() + 1000) } }],
    })
    return
  }
  if (Notification.permission !== 'granted') await permisoLocal()
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
  const base = import.meta.env.BASE_URL
  if (reg) await reg.showNotification(titulo, { body: cuerpo, icon: `${base}iconos/icono-192.png`, badge: `${base}iconos/insignia-96.png`, tag: ruta, data: { ruta } })
  else new Notification(titulo, { body: cuerpo, icon: `${base}iconos/icono-192.png` })
}

// ——— Al pulsar un aviso en la app nativa ———

let escuchando = false
/** Lo llama el arranque de la app nativa: qué hacer al pulsar un aviso o si llega con la app abierta. */
export function escucharAvisosNativos(abrir: (ruta: string) => void, llegar: (titulo: string) => void) {
  if (!esNativa || escuchando) return
  escuchando = true
  void PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
    const ruta = (a.notification.data as { ruta?: string } | undefined)?.ruta
    if (ruta?.startsWith('/')) abrir(ruta)
  })
  // Con la app abierta, Android no enseña el aviso: se muestra dentro.
  void PushNotifications.addListener('pushNotificationReceived', (n) => llegar(n.title ?? 'Nuevo aviso'))
  void LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    const ruta = (a.notification.extra as { ruta?: string } | undefined)?.ruta
    if (ruta?.startsWith('/')) abrir(ruta)
  })
}
