/**
 * Cómo llega un aviso a cada tipo de dispositivo, sin librerías de terceros:
 *
 * - Navegador (Web Push): cifrado RFC 8291 y firma VAPID RFC 8292.
 * - Android: Firebase Cloud Messaging (API HTTP v1) con la cuenta de servicio.
 * - iPhone: APNs de Apple por HTTP/2 con la clave .p8.
 *
 * El contenido es siempre corto (título, texto y la pantalla que abre) y nunca lleva datos de nadie.
 */
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { connect, type ClientHttp2Session } from 'node:http2'
import { config } from '../config.ts'

export type Resultado = 'ok' | 'baja' | 'error' | 'sin-configurar'
export type TipoDispositivo = 'web' | 'android' | 'ios'

export interface Destino {
  tipo: TipoDispositivo
  destino: string
  p256dh: string | null
  auth: string | null
}

export interface Mensaje {
  titulo: string
  cuerpo: string
  /** Pantalla de la app que se abre al pulsar el aviso, p. ej. «/evento/abc». */
  ruta: string
}

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')

// ——— Para las pruebas: se puede cambiar el «cable» por uno de mentira ———

type Http = (url: string, init: RequestInit) => Promise<Response>
export type PedirHttp2 = (origen: string, ruta: string, cabeceras: Record<string, string>, cuerpo: string) => Promise<{ estado: number; cuerpo: string }>

let http: Http = (url, init) => fetch(url, init)
let http2: PedirHttp2 = pedirHttp2
export function ponerCables(c: { http?: Http; http2?: PedirHttp2 }) {
  if (c.http) http = c.http
  if (c.http2) http2 = c.http2
  tokenGoogle = null
  tokenApple = null
}

export async function enviar(d: Destino, m: Mensaje): Promise<Resultado> {
  if (d.tipo === 'web') return enviarWeb(d, m)
  if (d.tipo === 'android') return enviarAndroid(d.destino, m)
  return enviarIphone(d.destino, m)
}

export const canalesActivos = () => ({ web: Boolean(config.vapid()), android: Boolean(config.fcm()), ios: Boolean(config.apns()) })

// ——— Navegador: Web Push ———

const hmac = (clave: Buffer, ...datos: Buffer[]) => {
  const h = createHmac('sha256', clave)
  for (const d of datos) h.update(d)
  return h.digest()
}

/**
 * Cifra el contenido para un navegador concreto (RFC 8291, «aes128gcm»). Solo ese navegador,
 * con su clave privada, puede leerlo: el servicio de avisos de Google, Mozilla o Apple no.
 */
export function cifrarWeb(contenido: Buffer, p256dh: string, auth: string, sal = randomBytes(16)) {
  const receptor = Buffer.from(p256dh, 'base64url')
  const secretoAuth = Buffer.from(auth, 'base64url')
  if (receptor.length !== 65 || receptor[0] !== 4 || secretoAuth.length !== 16) throw new Error('Claves de suscripción no válidas')
  const ecdh = createECDH('prime256v1')
  const emisor = ecdh.generateKeys()
  const compartido = ecdh.computeSecret(receptor)
  const prkClave = hmac(secretoAuth, compartido)
  const ikm = hmac(prkClave, Buffer.from('WebPush: info\0'), receptor, emisor, Buffer.from([1]))
  const prk = hmac(sal, ikm)
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])).subarray(0, 16)
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])).subarray(0, 12)
  const cifrador = createCipheriv('aes-128-gcm', cek, nonce)
  // Un solo bloque: el contenido y el delimitador 0x02 de «último bloque».
  const cifrado = Buffer.concat([cifrador.update(Buffer.concat([contenido, Buffer.from([2])])), cifrador.final(), cifrador.getAuthTag()])
  const cabecera = Buffer.alloc(21)
  sal.copy(cabecera, 0)
  cabecera.writeUInt32BE(4096, 16)
  cabecera[20] = emisor.length
  return Buffer.concat([cabecera, emisor, cifrado])
}

/** Firma VAPID: demuestra al servicio de avisos que el aviso lo manda este servidor. */
export function cabeceraVapid(endpoint: string, claves: { publica: string; privada: string; contacto: string }, ahora = Date.now()) {
  const datos = `${b64({ typ: 'JWT', alg: 'ES256' })}.${b64({ aud: new URL(endpoint).origin, exp: Math.floor(ahora / 1000) + 12 * 3600, sub: claves.contacto })}`
  const pub = Buffer.from(claves.publica, 'base64url')
  const clave = createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', d: claves.privada, x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') },
    format: 'jwk',
  })
  const firma = sign('sha256', Buffer.from(datos), { key: clave, dsaEncoding: 'ieee-p1363' }).toString('base64url')
  return `vapid t=${datos}.${firma}, k=${claves.publica}`
}

async function enviarWeb(d: Destino, m: Mensaje): Promise<Resultado> {
  const claves = config.vapid()
  if (!claves) return 'sin-configurar'
  if (!d.p256dh || !d.auth) return 'baja'
  const cuerpo = cifrarWeb(Buffer.from(JSON.stringify(m)), d.p256dh, d.auth)
  const r = await http(d.destino, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: {
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      // Si el móvil está apagado, el aviso espera como mucho un día: después ya no tiene sentido.
      TTL: '86400',
      Urgency: 'normal',
      Authorization: cabeceraVapid(d.destino, claves),
    },
    body: cuerpo,
  })
  if (r.status === 404 || r.status === 410) return 'baja'
  return r.ok ? 'ok' : 'error'
}

// ——— Android: Firebase Cloud Messaging ———

interface CuentaServicio {
  project_id: string
  client_email: string
  private_key: string
}

let cuentaGoogle: { ruta: string; datos: CuentaServicio } | null = null
let tokenGoogle: { valor: string; hasta: number } | null = null

function leerCuentaGoogle(ruta: string) {
  if (cuentaGoogle?.ruta !== ruta) cuentaGoogle = { ruta, datos: JSON.parse(readFileSync(ruta, 'utf8')) as CuentaServicio }
  return cuentaGoogle.datos
}

async function permisoGoogle(cuenta: CuentaServicio) {
  if (tokenGoogle && tokenGoogle.hasta > Date.now() + 60_000) return tokenGoogle.valor
  const ahora = Math.floor(Date.now() / 1000)
  const datos = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: cuenta.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600,
  })}`
  const firma = sign('sha256', Buffer.from(datos), cuenta.private_key).toString('base64url')
  const r = await http('https://oauth2.googleapis.com/token', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${datos}.${firma}` }).toString(),
  })
  if (!r.ok) throw new Error(`Google no da permiso para avisar: ${r.status}`)
  const j = (await r.json()) as { access_token: string; expires_in: number }
  tokenGoogle = { valor: j.access_token, hasta: Date.now() + j.expires_in * 1000 }
  return tokenGoogle.valor
}

async function enviarAndroid(token: string, m: Mensaje): Promise<Resultado> {
  const ruta = config.fcm()
  if (!ruta) return 'sin-configurar'
  const cuenta = leerCuentaGoogle(ruta)
  const r = await http(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(cuenta.project_id)}/messages:send`, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${await permisoGoogle(cuenta)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: m.titulo, body: m.cuerpo },
        data: { ruta: m.ruta },
        android: { priority: 'normal', ttl: '86400s', notification: { channel_id: 'avisos' } },
      },
    }),
  })
  if (r.ok) return 'ok'
  const texto = await r.text().catch(() => '')
  if (r.status === 404 || /UNREGISTERED/.test(texto)) return 'baja'
  return 'error'
}

// ——— iPhone: APNs ———

let tokenApple: { valor: string; desde: number } | null = null

function permisoApple(cfg: NonNullable<ReturnType<typeof config.apns>>) {
  // Apple pide renovarlo entre cada 20 y 60 minutos.
  if (tokenApple && Date.now() - tokenApple.desde < 40 * 60_000) return tokenApple.valor
  const datos = `${b64({ alg: 'ES256', kid: cfg.idClave })}.${b64({ iss: cfg.equipo, iat: Math.floor(Date.now() / 1000) })}`
  const firma = sign('sha256', Buffer.from(datos), { key: readFileSync(cfg.clave, 'utf8'), dsaEncoding: 'ieee-p1363' }).toString('base64url')
  tokenApple = { valor: `${datos}.${firma}`, desde: Date.now() }
  return tokenApple.valor
}

async function enviarIphone(token: string, m: Mensaje): Promise<Resultado> {
  const cfg = config.apns()
  if (!cfg) return 'sin-configurar'
  const origen = cfg.pruebas ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com'
  const r = await http2(origen, `/3/device/${token}`, {
    authorization: `bearer ${permisoApple(cfg)}`,
    'apns-topic': cfg.tema,
    'apns-push-type': 'alert',
    'apns-priority': '5',
    'apns-expiration': String(Math.floor(Date.now() / 1000) + 86400),
  }, JSON.stringify({ aps: { alert: { title: m.titulo, body: m.cuerpo }, sound: 'default' }, ruta: m.ruta }))
  if (r.estado === 200) return 'ok'
  if (r.estado === 410 || /BadDeviceToken|Unregistered/.test(r.cuerpo)) return 'baja'
  return 'error'
}

/** Una conexión HTTP/2 por servidor de Apple, que se reutiliza mientras siga abierta. */
const sesiones = new Map<string, ClientHttp2Session>()

function pedirHttp2(origen: string, ruta: string, cabeceras: Record<string, string>, cuerpo: string) {
  return new Promise<{ estado: number; cuerpo: string }>((resolver, rechazar) => {
    let sesion = sesiones.get(origen)
    if (!sesion || sesion.closed || sesion.destroyed) {
      sesion = connect(origen)
      sesion.on('error', () => sesiones.delete(origen))
      sesion.on('close', () => sesiones.delete(origen))
      sesion.setTimeout(5 * 60_000, () => sesion!.close())
      sesion.unref()
      sesiones.set(origen, sesion)
    }
    const pet = sesion.request({ ':method': 'POST', ':path': ruta, 'content-type': 'application/json', ...cabeceras })
    let estado = 0
    let datos = ''
    pet.setEncoding('utf8')
    pet.on('response', (h) => {
      estado = Number(h[':status'])
    })
    pet.on('data', (t: string) => {
      datos += t
    })
    pet.on('end', () => resolver({ estado, cuerpo: datos }))
    pet.on('error', rechazar)
    pet.setTimeout(10_000, () => {
      pet.close()
      rechazar(new Error('Apple no responde'))
    })
    pet.end(cuerpo)
  })
}
