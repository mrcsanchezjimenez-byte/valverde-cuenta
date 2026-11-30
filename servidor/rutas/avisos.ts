import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod'
import {
  avisoDePrueba, avisoImportante, cambiarPreferencias, darDeBaja, resumenAvisos, suscribir,
} from '../avisos/avisos.ts'
import { canalesActivos } from '../avisos/canales.ts'
import { uno } from '../bd.ts'
import { config } from '../config.ts'
import { fallo, ipDe, type Entorno } from '../contexto.ts'
import { anotar } from '../registro.ts'
import { permitir } from '../seguridad/limites.ts'
import { exigir } from '../seguridad/sesiones.ts'
import { leer } from '../validacion.ts'

/**
 * Solo se admiten los servicios de avisos de los navegadores. Así nadie puede usar el servidor
 * para hacer peticiones a otras direcciones (por ejemplo, a la red interna).
 */
const SERVICIOS_WEB = [/(^|\.)fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/]

export const servicioWebAdmitido = (u: string) => {
  try {
    const x = new URL(u)
    return x.protocol === 'https:' && !x.port && !x.username && !x.password && SERVICIOS_WEB.some((r) => r.test(x.hostname))
  } catch {
    return false
  }
}

const base64url = (bytes: number) => z.string().regex(/^[A-Za-z0-9_-]+$/).refine((s) => Buffer.from(s, 'base64url').length === bytes, 'Clave no válida.')

const dispositivo = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('web'),
    destino: z.string().max(1000).refine(servicioWebAdmitido, 'Servicio de avisos no admitido.'),
    p256dh: base64url(65),
    auth: base64url(16),
  }),
  z.object({ tipo: z.literal('android'), destino: z.string().regex(/^[A-Za-z0-9_:-]{20,4096}$/, 'Identificador no válido.') }),
  z.object({ tipo: z.literal('ios'), destino: z.string().regex(/^[0-9a-fA-F]{64,200}$/, 'Identificador no válido.') }),
])

const preferencias = z.object({
  finde: z.boolean(),
  importantes: z.boolean(),
  seguidos: z.array(z.string().trim().min(1).max(150)).max(100),
  eventos: z.array(z.string().regex(/^[a-z0-9-]{1,80}$/)).max(200),
}).strict()

const credencial = { id: z.number().int().positive(), secreto: z.string().min(20).max(100) }

// ——— Público (la app, sin cuenta) ———

export const avisosPublico = new Hono<Entorno>()
avisosPublico.use('/avisos/*', cors({ origin: '*', allowMethods: ['GET', 'POST'], allowHeaders: ['Content-Type'], credentials: false }))
avisosPublico.use('/avisos', cors({ origin: '*', allowMethods: ['GET', 'POST'], allowHeaders: ['Content-Type'], credentials: false }))

/** Qué canales funcionan en este servidor y la clave pública para los avisos web. */
avisosPublico.get('/avisos/claves', (c) => c.json({ clave: config.vapid()?.publica ?? null, canales: canalesActivos() }))

avisosPublico.post('/avisos', async (c) => {
  if (!permitir(`avisos-alta:${ipDe(c)}`, 20, 3600_000)) throw fallo(429, 'Demasiados intentos. Prueba más tarde.')
  const d = await leer(c, z.object({ dispositivo, preferencias }).strict())
  if (!canalesActivos()[d.dispositivo.tipo]) throw fallo(409, 'Los avisos aún no están disponibles en este dispositivo.')
  const r = suscribir({ ...d.dispositivo, preferencias: d.preferencias })
  return c.json(r, 201)
})

avisosPublico.post('/avisos/preferencias', async (c) => {
  if (!permitir(`avisos-cambio:${ipDe(c)}`, 120, 3600_000)) throw fallo(429, 'Demasiados cambios seguidos. Prueba más tarde.')
  const d = await leer(c, z.object({ ...credencial, preferencias, dispositivo: dispositivo.optional() }).strict())
  cambiarPreferencias(d.id, d.secreto, d.preferencias, d.dispositivo)
  return c.json({ ok: true })
})

avisosPublico.post('/avisos/baja', async (c) => {
  if (!permitir(`avisos-cambio:${ipDe(c)}`, 120, 3600_000)) throw fallo(429, 'Demasiados cambios seguidos. Prueba más tarde.')
  const d = await leer(c, z.object(credencial).strict())
  darDeBaja(d.id, d.secreto)
  return c.json({ ok: true })
})

avisosPublico.post('/avisos/prueba', async (c) => {
  const d = await leer(c, z.object(credencial).strict())
  if (!permitir(`avisos-prueba:${d.id}`, 3, 10 * 60_000) || !permitir(`avisos-prueba:${ipDe(c)}`, 10, 3600_000)) {
    throw fallo(429, 'Ya has probado varias veces. Espera unos minutos.')
  }
  return c.json({ resultado: await avisoDePrueba(d.id, d.secreto) })
})

// ——— Dirección ———

export const avisosDireccion = new Hono<Entorno>()
avisosDireccion.use('/avisos', exigir({ rol: 'direccion' }))
avisosDireccion.use('/avisos/*', exigir({ rol: 'direccion' }))

avisosDireccion.get('/avisos', (c) => c.json({ ...resumenAvisos(), canales: canalesActivos() }))

avisosDireccion.post('/avisos', async (c) => {
  const d = await leer(c, z.object({
    titulo: z.string().trim().min(3, 'Escribe un título.').max(60, 'El título, como mucho 60 letras.'),
    cuerpo: z.string().trim().min(3, 'Escribe el texto.').max(160, 'El texto, como mucho 160 letras.'),
    evento: z.string().regex(/^[a-z0-9-]{1,80}$/).nullable(),
  }).strict())
  // Los avisos importantes son eso: pocos. Si se abusa, la gente los quita.
  if (!permitir('avisos-importantes', 3, 86400_000)) throw fallo(429, 'Ya se han mandado 3 avisos importantes hoy.')
  if (d.evento && !uno("SELECT 1 FROM eventos WHERE slug = ? AND estado IN ('publicado','cancelado')", d.evento)) {
    throw fallo(400, 'Ese evento no está en la agenda.')
  }
  const u = c.get('usuario')
  const r = avisoImportante({ titulo: d.titulo, cuerpo: d.cuerpo, ruta: d.evento ? `/evento/${d.evento}` : '/' }, u.id)
  anotar(c, u.id, 'aviso_importante', `envio:${r?.id ?? ''}`, `${d.titulo} · ${r?.destinatarios ?? 0} dispositivos`)
  return c.json({ destinatarios: r?.destinatarios ?? 0, programado: r?.programado ?? null }, 201)
})
