/**
 * Avisos al móvil: quién quiere recibir qué, cuándo se manda y la cola de envíos.
 *
 * Normas (docs/avisos.md):
 * - Solo lo que cada persona ha elegido: «este finde», novedades de quien sigue, cambios en sus
 *   planes guardados y avisos importantes de dirección. Nunca publicidad: no existe ese tipo.
 * - Nada de 22:00 a 9:00 (salvo un cambio en algo que empieza en pocas horas).
 * - Como mucho 3 avisos normales al día por dispositivo.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { ahoraIso, ahoraLocal, ejecutar, transaccion, uno, varios } from '../bd.ts'
import { fallo } from '../contexto.ts'
import { leerEvento } from '../eventos.ts'
import { enviar, type Resultado, type TipoDispositivo } from './canales.ts'

export const MAXIMO_DIARIO = 3
/** Horas de silencio, en hora de Valverde. */
export const SILENCIO = { desde: 22, hasta: 9 }

export type TipoEnvio = 'finde' | 'nuevo' | 'cambio' | 'importante' | 'prueba'
/** Estos no cuentan para el máximo diario: los ha pedido la persona o son de verdad importantes. */
const SIN_MAXIMO: TipoEnvio[] = ['cambio', 'importante', 'prueba']

export interface Preferencias {
  finde: boolean
  importantes: boolean
  seguidos: string[]
  eventos: string[]
}

export interface DatosSuscripcion {
  tipo: TipoDispositivo
  destino: string
  p256dh?: string | null
  auth?: string | null
  preferencias: Preferencias
}

interface FilaSuscripcion {
  id: number
  tipo: TipoDispositivo
  destino: string
  secreto: string
}

const huella = (s: string) => createHash('sha256').update(s).digest()
const isoDe = (d: Date) => d.toISOString().replace(/\.\d+Z$/, 'Z')

// ——— Fechas en hora de Valverde ———

const partes = (local: string) => {
  const [a, m, d] = local.slice(0, 10).split('-').map(Number)
  return { a, m, d, h: Number(local.slice(11, 13)), min: Number(local.slice(14, 16)) }
}

/** Convierte una hora de Valverde («2026-12-04T09:00») en un instante UTC, con horario de verano. */
export function localAUtc(local: string) {
  const p = partes(local)
  const deseado = Date.UTC(p.a, p.m - 1, p.d, p.h, p.min)
  let t = deseado
  for (let i = 0; i < 3; i++) {
    const v = partes(ahoraLocal(new Date(t)))
    t -= Date.UTC(v.a, v.m - 1, v.d, v.h, v.min) - deseado
  }
  return new Date(t)
}

export function sumarDias(dia: string, n: number) {
  const p = partes(`${dia}T00:00`)
  return new Date(Date.UTC(p.a, p.m - 1, p.d + n)).toISOString().slice(0, 10)
}

const diaSemana = (dia: string) => new Date(`${dia}T12:00:00Z`).getUTCDay()

/** Cuándo sale un aviso: ya, o a las 9:00 si ahora es de noche en Valverde. */
export function horaDeEnvio(ahora: Date, urgente: boolean) {
  if (urgente) return isoDe(ahora)
  const local = ahoraLocal(ahora)
  const h = partes(local).h
  if (h >= SILENCIO.hasta && h < SILENCIO.desde) return isoDe(ahora)
  const dia = h >= SILENCIO.desde ? sumarDias(local.slice(0, 10), 1) : local.slice(0, 10)
  return isoDe(localAUtc(`${dia}T${String(SILENCIO.hasta).padStart(2, '0')}:00`))
}

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** «sáb 14 dic, 20:00» */
export const cuandoCorto = (inicio: string) => {
  const p = partes(inicio)
  return `${DIAS[diaSemana(inicio.slice(0, 10))]} ${p.d} ${MESES[p.m - 1]}, ${inicio.slice(11, 16)}`
}

const recortar = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`)

// ——— Suscripciones ———

export function suscribir(d: DatosSuscripcion) {
  const secreto = randomBytes(24).toString('base64url')
  const p = d.preferencias
  // Si el mismo navegador o móvil ya estaba apuntado, se renueva: su dirección de avisos ya es secreta.
  ejecutar(
    `INSERT INTO suscripciones (tipo, destino, p256dh, auth, secreto, finde, importantes, seguidos, eventos)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (destino) DO UPDATE SET tipo = excluded.tipo, p256dh = excluded.p256dh, auth = excluded.auth,
       secreto = excluded.secreto, finde = excluded.finde, importantes = excluded.importantes,
       seguidos = excluded.seguidos, eventos = excluded.eventos, actualizada = ?`,
    d.tipo, d.destino, d.p256dh ?? null, d.auth ?? null, huella(secreto).toString('base64url'),
    p.finde, p.importantes, JSON.stringify(p.seguidos), JSON.stringify(p.eventos), ahoraIso(),
  )
  const id = uno<{ id: number }>('SELECT id FROM suscripciones WHERE destino = ?', d.destino)!.id
  return { id, secreto }
}

/** El dispositivo demuestra que es suyo con el secreto que recibió al apuntarse. */
export function comprobarSuscripcion(id: number, secreto: string) {
  const f = uno<FilaSuscripcion>('SELECT id, tipo, destino, secreto FROM suscripciones WHERE id = ?', id)
  const esperado = Buffer.from(f?.secreto ?? 'x'.repeat(43), 'base64url')
  const dado = huella(secreto)
  if (!f || esperado.length !== dado.length || !timingSafeEqual(esperado, dado)) throw fallo(404, 'Este dispositivo no está apuntado a los avisos.')
  return f
}

export function cambiarPreferencias(id: number, secreto: string, p: Preferencias, nuevo?: { destino: string; p256dh?: string | null; auth?: string | null }) {
  const f = comprobarSuscripcion(id, secreto)
  transaccion(() => {
    if (nuevo && nuevo.destino !== f.destino) {
      // El móvil ha renovado su dirección de avisos (pasa a veces): se cambia, y si ya existía otra igual, sobra.
      ejecutar('DELETE FROM suscripciones WHERE destino = ? AND id <> ?', nuevo.destino, id)
      ejecutar('UPDATE suscripciones SET destino = ?, p256dh = ?, auth = ? WHERE id = ?', nuevo.destino, nuevo.p256dh ?? null, nuevo.auth ?? null, id)
    }
    ejecutar('UPDATE suscripciones SET finde = ?, importantes = ?, seguidos = ?, eventos = ?, actualizada = ? WHERE id = ?',
      p.finde, p.importantes, JSON.stringify(p.seguidos), JSON.stringify(p.eventos), ahoraIso(), id)
  })
}

export function darDeBaja(id: number, secreto: string) {
  comprobarSuscripcion(id, secreto)
  ejecutar('DELETE FROM suscripciones WHERE id = ?', id)
}

// ——— Envíos ———

interface NuevoEnvio {
  tipo: TipoEnvio
  clave: string
  titulo: string
  cuerpo: string
  ruta: string
  usuarioId?: number | null
}

let alEncolar: (() => void) | null = null
/** El arranque del servidor engancha aquí el envío inmediato de la cola. */
export const alHaberAvisos = (fn: () => void) => {
  alEncolar = fn
}

/** Crea un envío y lo pone en la cola de cada destinatario. Si ya se hizo (misma clave), no repite. */
export function crearEnvio(e: NuevoEnvio, destinatarios: number[], opciones: { urgente?: boolean; ahora?: Date } = {}) {
  const ahora = opciones.ahora ?? new Date()
  const programado = horaDeEnvio(ahora, Boolean(opciones.urgente))
  const id = transaccion(() => {
    const r = ejecutar('INSERT OR IGNORE INTO envios (tipo, clave, titulo, cuerpo, ruta, usuario_id) VALUES (?, ?, ?, ?, ?, ?)',
      e.tipo, e.clave, recortar(e.titulo, 80), recortar(e.cuerpo, 180), e.ruta, e.usuarioId ?? null)
    if (!r.changes) return null
    const envio = Number(r.lastInsertRowid)
    for (const s of destinatarios) {
      ejecutar('INSERT OR IGNORE INTO cola_avisos (envio_id, suscripcion_id, programado, urgente) VALUES (?, ?, ?, ?)',
        envio, s, programado, opciones.urgente ? 1 : 0)
    }
    return envio
  })
  if (id && destinatarios.length) alEncolar?.()
  return id === null ? null : { id, destinatarios: destinatarios.length, programado }
}

interface FilaCola {
  id: number
  urgente: number
  intentos: number
  envio_tipo: TipoEnvio
  titulo: string
  cuerpo: string
  ruta: string
  sid: number | null
  tipo: TipoDispositivo
  destino: string
  p256dh: string | null
  auth: string | null
}

let ocupado = false

/** Manda lo que toca. Se llama cada minuto y justo después de crear un envío. */
export async function procesarCola(ahora = new Date()) {
  if (ocupado) return 0
  ocupado = true
  try {
    const filas = varios<FilaCola>(
      `SELECT q.id, q.urgente, q.intentos, e.tipo AS envio_tipo, e.titulo, e.cuerpo, e.ruta,
              s.id AS sid, s.tipo, s.destino, s.p256dh, s.auth
         FROM cola_avisos q JOIN envios e ON e.id = q.envio_id LEFT JOIN suscripciones s ON s.id = q.suscripcion_id
        WHERE q.estado = 'pendiente' AND q.programado <= ? ORDER BY q.programado, q.id LIMIT 500`, isoDe(ahora))
    const inicioDia = isoDe(localAUtc(`${ahoraLocal(ahora).slice(0, 10)}T00:00`))
    // De 10 en 10, y nunca dos a la vez al mismo dispositivo (así el máximo diario se cuenta bien).
    const porDispositivo = new Map<number | null, FilaCola[]>()
    for (const f of filas) porDispositivo.set(f.sid, [...(porDispositivo.get(f.sid) ?? []), f])
    const grupos = [...porDispositivo.values()]
    for (let i = 0; i < grupos.length; i += 10) {
      await Promise.all(grupos.slice(i, i + 10).map(async (g) => {
        for (const f of g) await enviarUno(f, inicioDia, ahora)
      }))
    }
    return filas.length
  } finally {
    ocupado = false
  }
}

async function enviarUno(f: FilaCola, inicioDia: string, ahora: Date) {
  const marcar = (estado: string) => ejecutar('UPDATE cola_avisos SET estado = ?, enviado = ? WHERE id = ?', estado, estado === 'enviado' ? isoDe(ahora) : null, f.id)
  if (f.sid === null) return marcar('baja')
  if (!f.urgente && !SIN_MAXIMO.includes(f.envio_tipo)) {
    const hoy = uno<{ n: number }>(
      `SELECT COUNT(*) AS n FROM cola_avisos q JOIN envios e ON e.id = q.envio_id
        WHERE q.suscripcion_id = ? AND q.estado = 'enviado' AND q.enviado >= ? AND e.tipo NOT IN ('cambio','importante','prueba')`,
      f.sid, inicioDia)!.n
    if (hoy >= MAXIMO_DIARIO) return marcar('descartado')
  }
  let r: Resultado
  try {
    r = await enviar({ tipo: f.tipo, destino: f.destino, p256dh: f.p256dh, auth: f.auth }, { titulo: f.titulo, cuerpo: f.cuerpo, ruta: f.ruta })
  } catch (e) {
    console.error('[avisos] fallo al enviar:', (e as Error).message)
    r = 'error'
  }
  if (r === 'ok') return marcar('enviado')
  if (r === 'baja') {
    // El navegador o el móvil ya no existe o ha quitado el permiso: se borra.
    marcar('baja')
    ejecutar('DELETE FROM suscripciones WHERE id = ?', f.sid)
    return
  }
  if (r === 'sin-configurar' || f.intentos + 1 >= 3) return marcar('fallido')
  ejecutar('UPDATE cola_avisos SET intentos = intentos + 1, programado = ? WHERE id = ?', isoDe(new Date(ahora.getTime() + 10 * 60_000)), f.id)
}

// ——— Cuándo se avisa ———

/** Para que un fallo en los avisos nunca impida aprobar, cancelar o retirar un evento. */
function seguro<T>(fn: () => T): T | null {
  try {
    return fn()
  } catch (e) {
    console.error('[avisos]', e)
    return null
  }
}

const quienes = (sql: string, ...vs: (string | number)[]) => varios<{ id: number }>(sql, ...vs).map((x) => x.id)

/** Un evento recién publicado: a quien sigue a su organizador. */
export const avisarEventoNuevo = (eventoId: number, ahora = new Date()) => seguro(() => {
  const f = leerEvento(eventoId)
  if (!f || f.estado !== 'publicado' || f.inicio <= ahoraLocal(ahora)) return null
  const quien = f.organizador ?? f.entidad_nombre
  const destinatarios = quienes('SELECT s.id FROM suscripciones s WHERE EXISTS (SELECT 1 FROM json_each(s.seguidos) WHERE value = ?)', quien)
  return crearEnvio({
    tipo: 'nuevo', clave: `nuevo:${eventoId}`,
    titulo: `Nuevo plan de ${quien}`, cuerpo: `${f.titulo} · ${cuandoCorto(f.inicio)}`, ruta: `/evento/${f.slug}`,
  }, destinatarios, { ahora })
})

export type Cambio = 'cancelado' | 'retirado' | 'cambios' | 'vuelve'

/**
 * Algo ha cambiado en un evento: a quien lo tiene guardado. En «cambios» solo se avisa si cambia
 * lo que importa para ir (día, hora o sitio); una errata no molesta a nadie.
 */
export const avisarCambioEvento = (eventoId: number, que: Cambio, antes?: { inicio: string; lugar: string; municipio_id: number }, ahora = new Date()) => seguro(() => {
  const f = leerEvento(eventoId)
  if (!f || f.fin <= ahoraLocal(ahora)) return null
  let titulo: string
  let cuerpo: string
  if (que === 'cancelado') {
    titulo = `Cancelado: ${f.titulo}`
    cuerpo = `${f.organizador ?? f.entidad_nombre} ha cancelado el plan del ${cuandoCorto(f.inicio)}.`
  } else if (que === 'retirado') {
    titulo = `Ya no está en la agenda: ${f.titulo}`
    cuerpo = 'Si pensabas ir, consulta con quien lo organiza.'
  } else if (que === 'vuelve') {
    titulo = `Vuelve a la agenda: ${f.titulo}`
    cuerpo = `${cuandoCorto(f.inicio)} · ${f.lugar}, ${f.municipio}`
  } else {
    if (!antes) return null
    const cambiaCuando = antes.inicio !== f.inicio
    const cambiaDonde = antes.lugar !== f.lugar || antes.municipio_id !== f.municipio_id
    if (!cambiaCuando && !cambiaDonde) return null
    titulo = `${cambiaCuando && cambiaDonde ? 'Cambian el día y el sitio' : cambiaCuando ? 'Cambia la hora' : 'Cambia el sitio'}: ${f.titulo}`
    cuerpo = `Ahora: ${cuandoCorto(f.inicio)} · ${f.lugar}, ${f.municipio}`
  }
  const destinatarios = quienes('SELECT s.id FROM suscripciones s WHERE EXISTS (SELECT 1 FROM json_each(s.eventos) WHERE value = ?)', f.slug)
  // Si empieza en menos de 14 horas, no se espera a la mañana.
  const urgente = localAUtc(f.inicio).getTime() - ahora.getTime() < 14 * 3600_000
  return crearEnvio({ tipo: 'cambio', clave: `cambio:${eventoId}:${que}:${ahora.getTime()}`, titulo, cuerpo, ruta: `/evento/${f.slug}` }, destinatarios, { urgente, ahora })
})

/** «Este finde en Valverde»: los viernes a partir de las 10:00, una sola vez. */
export const programarFinde = (ahora = new Date()) => seguro(() => {
  const local = ahoraLocal(ahora)
  const h = partes(local).h
  const viernes = local.slice(0, 10)
  if (diaSemana(viernes) !== 5 || h < 10 || h >= 20) return null
  const clave = `finde:${viernes}`
  if (uno('SELECT 1 FROM envios WHERE clave = ?', clave)) return null
  const planes = varios<{ titulo: string }>(
    "SELECT titulo FROM eventos WHERE estado = 'publicado' AND fin >= ? AND inicio <= ? ORDER BY inicio, id",
    local, `${sumarDias(viernes, 2)}T23:59`)
  if (!planes.length) return null
  const nombres = planes.slice(0, 3).map((p) => p.titulo).join(', ')
  const cuerpo = planes.length === 1 ? `1 plan: ${nombres}` : `${planes.length} planes: ${nombres}${planes.length > 3 ? '…' : ''}`
  return crearEnvio({ tipo: 'finde', clave, titulo: 'Este finde en Valverde', cuerpo, ruta: '/agenda' },
    quienes('SELECT id FROM suscripciones WHERE finde = 1'), { ahora })
})

/** Un aviso importante de dirección (un evento suspendido por lluvia, un cambio de recorrido…). */
export function avisoImportante(d: { titulo: string; cuerpo: string; ruta: string }, usuarioId: number, ahora = new Date()) {
  return crearEnvio({ tipo: 'importante', clave: `importante:${ahora.getTime()}`, ...d, usuarioId },
    quienes('SELECT id FROM suscripciones WHERE importantes = 1'), { ahora })
}

/** Un aviso de prueba al propio dispositivo, que sale al momento. */
export async function avisoDePrueba(id: number, secreto: string) {
  comprobarSuscripcion(id, secreto)
  const e = crearEnvio({
    tipo: 'prueba', clave: `prueba:${id}:${Date.now()}:${randomBytes(4).toString('hex')}`,
    titulo: 'Así te llegarán los avisos', cuerpo: 'Todo listo. Puedes cambiar qué recibes cuando quieras.', ruta: '/avisos',
  }, [id], { urgente: true })
  await procesarCola()
  const q = uno<{ estado: string }>('SELECT estado FROM cola_avisos WHERE envio_id = ?', e!.id)
  return q?.estado ?? 'baja'
}

// ——— Para el panel y la limpieza ———

export function resumenAvisos() {
  const cuenta = (sql: string) => uno<{ n: number }>(sql)!.n
  const envios = varios<{ id: number; tipo: TipoEnvio; titulo: string; cuerpo: string; ruta: string; creado: string; usuario: string | null }>(
    `SELECT e.id, e.tipo, e.titulo, e.cuerpo, e.ruta, e.creado, u.nombre AS usuario
       FROM envios e LEFT JOIN usuarios u ON u.id = e.usuario_id
      WHERE e.tipo <> 'prueba' ORDER BY e.id DESC LIMIT 40`)
  const estados = new Map<number, Record<string, number>>()
  if (envios.length) {
    for (const f of varios<{ envio_id: number; estado: string; n: number }>(
      `SELECT envio_id, estado, COUNT(*) AS n FROM cola_avisos WHERE envio_id IN (${envios.map(() => '?').join(',')}) GROUP BY envio_id, estado`,
      ...envios.map((e) => e.id))) {
      estados.set(f.envio_id, { ...estados.get(f.envio_id), [f.estado]: f.n })
    }
  }
  return {
    suscritos: {
      total: cuenta('SELECT COUNT(*) AS n FROM suscripciones'),
      web: cuenta("SELECT COUNT(*) AS n FROM suscripciones WHERE tipo = 'web'"),
      android: cuenta("SELECT COUNT(*) AS n FROM suscripciones WHERE tipo = 'android'"),
      ios: cuenta("SELECT COUNT(*) AS n FROM suscripciones WHERE tipo = 'ios'"),
    },
    temas: {
      finde: cuenta('SELECT COUNT(*) AS n FROM suscripciones WHERE finde = 1'),
      importantes: cuenta('SELECT COUNT(*) AS n FROM suscripciones WHERE importantes = 1'),
      seguidos: cuenta('SELECT COUNT(*) AS n FROM suscripciones WHERE json_array_length(seguidos) > 0'),
      eventos: cuenta('SELECT COUNT(*) AS n FROM suscripciones WHERE json_array_length(eventos) > 0'),
    },
    envios: envios.map((e) => {
      const s = estados.get(e.id) ?? {}
      return {
        id: e.id, tipo: e.tipo, titulo: e.titulo, cuerpo: e.cuerpo, ruta: e.ruta, creado: e.creado, usuario: e.usuario,
        destinatarios: Object.values(s).reduce((a, b) => a + b, 0),
        enviados: s.enviado ?? 0, pendientes: s.pendiente ?? 0, fallidos: (s.fallido ?? 0) + (s.baja ?? 0), descartados: s.descartado ?? 0,
      }
    }),
  }
}

/** Limpieza diaria: la cola vieja sobra, y un dispositivo que no abre la app en 13 meses se olvida. */
export function limpiarAvisos(ahora = new Date()) {
  ejecutar("DELETE FROM cola_avisos WHERE estado <> 'pendiente' AND programado < ?", isoDe(new Date(ahora.getTime() - 60 * 86400_000)))
  ejecutar('DELETE FROM suscripciones WHERE actualizada < ?', isoDe(new Date(ahora.getTime() - 395 * 86400_000)))
}
