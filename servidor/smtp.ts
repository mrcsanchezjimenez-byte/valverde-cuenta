/**
 * Envío de correo por SMTP, sin librerías: vale con cualquier proveedor europeo (Brevo, Mailjet,
 * Scaleway, el del hosting…). Siempre cifrado: TLS directo (puerto 465) o STARTTLS (587).
 *
 *   VC_SMTP_HOST, VC_SMTP_PUERTO (465), VC_SMTP_USUARIO, VC_SMTP_CLAVE
 *   VC_CORREO_DE="Valverde Cuenta <avisos@el-dominio.es>"
 */
import { randomBytes } from 'node:crypto'
import { connect as conectarTcp, type Socket } from 'node:net'
import { connect as conectarTls, type TLSSocket } from 'node:tls'

export interface ConfigSmtp {
  host: string
  puerto: number
  usuario: string
  clave: string
  de: string
  /** «ninguna» solo existe para las pruebas con un servidor de mentira. */
  seguridad?: 'tls' | 'starttls' | 'ninguna'
}

export const configSmtp = (): ConfigSmtp | null => {
  const e = process.env
  if (!e.VC_SMTP_HOST || !e.VC_SMTP_USUARIO || !e.VC_SMTP_CLAVE || !e.VC_CORREO_DE) return null
  const puerto = Number(e.VC_SMTP_PUERTO ?? 465)
  return { host: e.VC_SMTP_HOST, puerto, usuario: e.VC_SMTP_USUARIO, clave: e.VC_SMTP_CLAVE, de: e.VC_CORREO_DE, seguridad: puerto === 465 ? 'tls' : 'starttls' }
}

/** Codifica una cabecera con tildes (RFC 2047). */
const cabecera = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`)

/** «Nombre <correo>» → solo el correo. */
const direccion = (s: string) => s.match(/<([^>]+)>/)?.[1] ?? s.trim()

/** El mensaje completo. El texto va en base64: así ninguna línea empieza por «.» ni se rompe una tilde. */
export function componerMensaje(de: string, para: string, asunto: string, texto: string, fecha = new Date()) {
  const nombre = de.match(/^(.*?)\s*</)?.[1]?.replace(/^"|"$/g, '')
  const remitente = nombre ? `${cabecera(nombre)} <${direccion(de)}>` : direccion(de)
  const dominio = direccion(de).split('@')[1] ?? 'localhost'
  const cuerpo = Buffer.from(texto.replace(/\r?\n/g, '\r\n')).toString('base64').match(/.{1,76}/g)?.join('\r\n') ?? ''
  return [
    `From: ${remitente}`,
    `To: ${para}`,
    `Subject: ${cabecera(asunto)}`,
    `Date: ${fecha.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${randomBytes(12).toString('hex')}@${dominio}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    cuerpo,
  ].join('\r\n')
}

/** Conversación SMTP mínima: saludo, cifrado, autenticación y envío. */
export async function enviarSmtp(c: ConfigSmtp, para: string, asunto: string, texto: string) {
  if (/[\r\n]/.test(para + asunto)) throw new Error('Cabecera de correo no válida')
  if (c.seguridad === 'ninguna' && !process.env.VC_PRUEBAS) throw new Error('El correo siempre va cifrado')
  let socket: Socket | TLSSocket = c.seguridad === 'tls'
    ? conectarTls({ host: c.host, port: c.puerto, servername: c.host })
    : conectarTcp({ host: c.host, port: c.puerto })
  socket.setTimeout(20_000)

  let buffer = ''
  let esperando: ((r: { codigo: number; texto: string }) => void) | null = null
  let fallo: ((e: Error) => void) | null = null
  const escuchar = (s: Socket | TLSSocket) => {
    s.setEncoding('utf8')
    s.on('data', (d: string) => {
      buffer += d
      // Una respuesta termina en una línea «250 …» (con espacio, no guion).
      const lineas = buffer.split('\r\n')
      const ultima = lineas.findIndex((l) => /^\d{3} /.test(l))
      if (ultima >= 0 && esperando) {
        const r = { codigo: Number(lineas[ultima].slice(0, 3)), texto: lineas.slice(0, ultima + 1).join('\n') }
        buffer = lineas.slice(ultima + 1).join('\r\n')
        const e = esperando
        esperando = null
        e(r)
      }
    })
    s.on('error', (e) => fallo?.(e))
    s.on('timeout', () => fallo?.(new Error('El servidor de correo no responde')))
  }
  escuchar(socket)

  const respuesta = () => new Promise<{ codigo: number; texto: string }>((resolver, rechazar) => {
    esperando = resolver
    fallo = rechazar
  })
  const orden = async (linea: string | null, espera: number[], oculta = false) => {
    const r = respuesta()
    if (linea !== null) socket.write(`${linea}\r\n`)
    const x = await r
    if (!espera.includes(x.codigo)) throw new Error(`SMTP ${oculta ? '(autenticación)' : linea ?? 'saludo'}: ${x.texto}`)
    return x
  }

  try {
    if (c.seguridad === 'tls') await new Promise<void>((ok, no) => (socket as TLSSocket).once('secureConnect', ok).once('error', no))
    await orden(null, [220])
    const yo = 'valverde-cuenta'
    let ehlo = await orden(`EHLO ${yo}`, [250])
    if (c.seguridad === 'starttls') {
      if (!/STARTTLS/i.test(ehlo.texto)) throw new Error('El servidor de correo no ofrece cifrado (STARTTLS)')
      await orden('STARTTLS', [220])
      const plano = socket
      plano.removeAllListeners('data')
      socket = conectarTls({ socket: plano, servername: c.host })
      await new Promise<void>((ok, no) => (socket as TLSSocket).once('secureConnect', ok).once('error', no))
      escuchar(socket)
      ehlo = await orden(`EHLO ${yo}`, [250])
    }
    const plain = Buffer.from(`\0${c.usuario}\0${c.clave}`).toString('base64')
    await orden(`AUTH PLAIN ${plain}`, [235], true)
    await orden(`MAIL FROM:<${direccion(c.de)}>`, [250])
    await orden(`RCPT TO:<${direccion(para)}>`, [250, 251])
    await orden('DATA', [354])
    await orden(`${componerMensaje(c.de, para, asunto, texto)}\r\n.`, [250])
    await orden('QUIT', [221]).catch(() => undefined)
  } finally {
    socket.end()
  }
}
