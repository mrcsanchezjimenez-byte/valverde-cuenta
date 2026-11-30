import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export const RAIZ = resolve(import.meta.dirname, '..')
const ARCHIVO_ENV = resolve(RAIZ, '.env')

const produccion = process.env.NODE_ENV === 'production'

/**
 * En local, la primera vez se crea un .env con una clave aleatoria para cifrar los secretos
 * de doble factor. En producción la clave la pone quien despliega y nunca se genera sola.
 */
if (!produccion && !process.env.VC_CLAVE && !process.env.VC_PRUEBAS) {
  const actual = existsSync(ARCHIVO_ENV) ? readFileSync(ARCHIVO_ENV, 'utf8') : ''
  if (!/^VC_CLAVE=/m.test(actual)) {
    appendFileSync(ARCHIVO_ENV, `${actual && !actual.endsWith('\n') ? '\n' : ''}VC_CLAVE=${randomBytes(32).toString('base64')}\n`)
    console.log('[config] Creado .env con una clave nueva. No la subas nunca al repositorio.')
  }
  // Clave de las copias de seguridad: distinta de la del servidor (hay que guardarla también fuera).
  const conCopias = existsSync(ARCHIVO_ENV) ? readFileSync(ARCHIVO_ENV, 'utf8') : ''
  if (!/^VC_CLAVE_COPIAS=/m.test(conCopias)) {
    const salto = conCopias && !conCopias.endsWith('\n') ? '\n' : ''
    appendFileSync(ARCHIVO_ENV, `${salto}VC_CLAVE_COPIAS=${randomBytes(32).toString('base64')}\n`)
  }
  // Claves VAPID para los avisos en el navegador (Web Push): también se crean solas en local.
  const conClave = existsSync(ARCHIVO_ENV) ? readFileSync(ARCHIVO_ENV, 'utf8') : ''
  if (!/^VC_VAPID_PRIVADA=/m.test(conClave)) {
    const v = nuevasClavesVapid()
    const salto = conClave && !conClave.endsWith('\n') ? '\n' : ''
    appendFileSync(ARCHIVO_ENV, `${salto}VC_VAPID_PUBLICA=${v.publica}\nVC_VAPID_PRIVADA=${v.privada}\n`)
  }
}
if (existsSync(ARCHIVO_ENV) && !process.env.VC_PRUEBAS) process.loadEnvFile(ARCHIVO_ENV)

/** Par de claves P-256 para firmar los avisos web: la pública en bruto (65 bytes) y la privada (d), en base64url. */
export function nuevasClavesVapid() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const pub = publicKey.export({ format: 'jwk' })
  const publica = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x!, 'base64url'), Buffer.from(pub.y!, 'base64url')])
  return { publica: publica.toString('base64url'), privada: privateKey.export({ format: 'jwk' }).d! }
}

function obligatoria(nombre: string) {
  const v = process.env[nombre]
  if (!v) throw new Error(`Falta la variable ${nombre}. Mira docs/seguridad.md.`)
  return v
}

const urlGestion = process.env.VC_URL_GESTION ?? 'http://localhost:5274/gestion/'

export const config = {
  produccion,
  puerto: Number(process.env.VC_PUERTO ?? 8787),
  /** Carpeta con la base de datos, las copias y (en local) los correos. Fuera del repositorio en producción. */
  datos: resolve(RAIZ, process.env.VC_DATOS ?? 'servidor/datos'),
  /** Clave de 32 bytes en base64 para cifrar secretos guardados. */
  clave: () => Buffer.from(obligatoria('VC_CLAVE'), 'base64'),
  /** Dirección pública del panel de gestión; se usa en los enlaces de los correos. */
  urlGestion,
  origenGestion: new URL(urlGestion).origin,
  /** Dirección pública de la app (web). Va dentro de los QR de las placas: cambiarla obliga a reimprimirlas. */
  urlApp: process.env.VC_URL_APP ?? 'http://localhost:5273/valverde-cuenta/',
  /** Solo si el servidor está detrás de un proxy de confianza se lee la IP de X-Forwarded-For. */
  detrasDeProxy: process.env.VC_PROXY === '1',
  /** Carpeta de las copias de seguridad. Mejor en otro disco; además, se suben fuera (docs/despliegue.md). */
  copias: resolve(RAIZ, process.env.VC_COPIAS ?? 'servidor/copias'),
  /** Clave de las copias. Sin ella no se hacen (y sin ella no se pueden abrir). */
  claveCopias: () => (process.env.VC_CLAVE_COPIAS ? Buffer.from(process.env.VC_CLAVE_COPIAS, 'base64') : null),
  /** Avisos en el navegador (Web Push). Sin claves, no se ofrecen. */
  vapid: () => {
    const publica = process.env.VC_VAPID_PUBLICA
    const privada = process.env.VC_VAPID_PRIVADA
    // El contacto va dentro de cada aviso, para que el servicio de avisos sepa a quién escribir si hay un problema.
    return publica && privada ? { publica, privada, contacto: process.env.VC_VAPID_CONTACTO ?? 'mailto:avisos@valverdecuenta.invalid' } : null
  },
  /** Avisos en Android (Firebase Cloud Messaging): ruta del JSON de la cuenta de servicio, fuera del repositorio. */
  fcm: () => process.env.VC_FCM_CUENTA || null,
  /** Avisos en iPhone (APNs): clave .p8 de Apple y sus datos. */
  apns: () => {
    const clave = process.env.VC_APNS_CLAVE
    if (!clave || !process.env.VC_APNS_ID_CLAVE || !process.env.VC_APNS_EQUIPO) return null
    return {
      clave, idClave: process.env.VC_APNS_ID_CLAVE, equipo: process.env.VC_APNS_EQUIPO,
      tema: process.env.VC_APNS_TEMA ?? 'es.valverdecuenta.app', pruebas: process.env.VC_APNS_PRUEBAS === '1',
    }
  },
}

if (config.produccion && config.clave().length !== 32) throw new Error('VC_CLAVE debe tener 32 bytes en base64')
