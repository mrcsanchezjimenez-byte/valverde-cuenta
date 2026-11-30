/**
 * Lista de comprobación antes de abrir al público: `npm run admin -- comprobar`.
 * Cada punto dice si está bien, si es grave (no se debe arrancar así) o si es solo un aviso.
 */
import { accessSync, constants, existsSync } from 'node:fs'
import { join, relative } from 'node:path'
import { uno } from './bd.ts'
import { config, RAIZ } from './config.ts'
import { listarCopias } from './copias.ts'

export interface Punto {
  ok: boolean
  grave: boolean
  texto: string
}

const https = (u: string) => {
  try {
    const x = new URL(u)
    return x.protocol === 'https:' && !/^(localhost|127\.|\[::1\])/.test(x.hostname) && !x.hostname.endsWith('.github.io')
  } catch {
    return false
  }
}

export function comprobarProduccion(): Punto[] {
  const p: Punto[] = []
  const anotar = (ok: boolean, grave: boolean, bien: string, mal: string) => p.push({ ok, grave, texto: ok ? bien : mal })
  const env = process.env

  anotar(config.produccion, true, 'Modo producción (NODE_ENV=production).', 'Falta NODE_ENV=production: las cookies no serían seguras.')
  let clave: Buffer | null = null
  try {
    clave = config.clave()
  } catch {
    clave = null
  }
  anotar(clave?.length === 32, true, 'Clave del servidor (VC_CLAVE) bien.', 'VC_CLAVE falta o no tiene 32 bytes en base64.')
  const copias = config.claveCopias()
  anotar(copias?.length === 32, true, 'Clave de las copias (VC_CLAVE_COPIAS) bien.', 'VC_CLAVE_COPIAS falta o no tiene 32 bytes en base64.')
  anotar(!copias || !clave || !copias.equals(clave), true, 'La clave de las copias es distinta de la del servidor.', 'VC_CLAVE_COPIAS no puede ser igual que VC_CLAVE.')

  anotar(https(config.urlApp), true, `Dirección de la app: ${config.urlApp}`, `VC_URL_APP debe ser la dirección https definitiva (va en los QR): ${config.urlApp}`)
  anotar(https(config.urlGestion), true, `Dirección del panel: ${config.urlGestion}`, `VC_URL_GESTION debe ser https: ${config.urlGestion}`)
  anotar(config.detrasDeProxy, false, 'Detrás del proxy (VC_PROXY=1): las IP se leen bien.', 'VC_PROXY no está a 1: si hay un proxy delante (Caddy), los límites por IP no funcionarán bien.')

  const datosEnRepo = !relative(RAIZ, config.datos).startsWith('..')
  anotar(!datosEnRepo, false, `Datos fuera del código: ${config.datos}`, `Los datos están dentro de la carpeta del código (${config.datos}). Mejor en /var/lib/valverde-cuenta.`)
  let escribible = true
  try {
    accessSync(config.datos, constants.W_OK)
  } catch {
    escribible = false
  }
  anotar(escribible, true, 'Se puede escribir en la carpeta de datos.', `No se puede escribir en ${config.datos}.`)

  const lista = listarCopias(config.copias)
  const ultima = lista.at(-1)
  anotar(Boolean(ultima), false, `Última copia: ${ultima}`, `Aún no hay copias en ${config.copias}. Haz una con «npm run admin -- copia» y compruébala.`)
  anotar(!config.copias.startsWith(config.datos), false, 'Las copias están fuera de la carpeta de datos.', 'Las copias están dentro de la carpeta de datos: mejor en otra carpeta (o disco).')

  anotar(Boolean(env.VC_SMTP_HOST && env.VC_SMTP_USUARIO && env.VC_SMTP_CLAVE && env.VC_CORREO_DE), true,
    `Correo: ${env.VC_SMTP_HOST} como ${env.VC_CORREO_DE}`, 'Falta el proveedor de correo (VC_SMTP_HOST, VC_SMTP_USUARIO, VC_SMTP_CLAVE, VC_CORREO_DE): no llegarían los enlaces para entrar.')

  const vapid = config.vapid()
  anotar(Boolean(vapid), false, 'Claves de los avisos web (VAPID).', 'Faltan VC_VAPID_PUBLICA y VC_VAPID_PRIVADA: no habrá avisos en el navegador.')
  anotar(!vapid || !vapid.contacto.endsWith('.invalid'), false, `Contacto de los avisos: ${vapid?.contacto}`, 'Pon VC_VAPID_CONTACTO=mailto:… con un correo real.')
  anotar(Boolean(config.fcm()) && existsSync(config.fcm()!), false, 'Avisos en Android (Firebase).', 'Avisos en Android sin configurar (VC_FCM_CUENTA).')
  anotar(Boolean(config.apns()) && existsSync(config.apns()!.clave), false, 'Avisos en iPhone (APNs).', 'Avisos en iPhone sin configurar (VC_APNS_*).')

  const panel = existsSync(join(RAIZ, 'dist-gestion', 'index.html'))
  anotar(panel, true, 'Panel compilado (dist-gestion).', 'Falta compilar el panel: npm run build.')

  const direccion = uno<{ n: number; sin2fa: number }>("SELECT COUNT(*) AS n, SUM(totp_activo = 0) AS sin2fa FROM usuarios WHERE rol = 'direccion' AND activo = 1")
  anotar((direccion?.n ?? 0) > 0, false, `${direccion?.n} cuentas de dirección.`, 'Aún no hay cuentas de dirección: npm run admin -- crear-direccion …')
  anotar(!direccion?.sin2fa, false, 'Todas las cuentas de dirección tienen doble factor.', `${direccion?.sin2fa} cuentas de dirección sin doble factor activado.`)
  return p
}
