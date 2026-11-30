import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { varios } from './bd.ts'
import { config } from './config.ts'
import { configSmtp, enviarSmtp } from './smtp.ts'

export interface Correo {
  para: string
  asunto: string
  texto: string
}

/** Últimos correos «enviados»: lo usan las pruebas para leer los enlaces. */
export const bandeja: Correo[] = []

/**
 * Con proveedor de correo (VC_SMTP_*), sale por SMTP cifrado. Sin él, en local los correos no salen:
 * se guardan en servidor/datos/correos y se ven en la consola.
 */
export async function enviarCorreo(correo: Correo) {
  bandeja.push(correo)
  if (bandeja.length > 50) bandeja.shift()
  if (process.env.VC_PRUEBAS) return
  const smtp = configSmtp()
  if (smtp) {
    try {
      await enviarSmtp(smtp, correo.para, correo.asunto, correo.texto)
    } catch (e) {
      console.error('[correo] No se ha podido enviar', correo.asunto, (e as Error).message)
    }
    return
  }
  if (config.produccion) {
    console.error('[correo] No hay proveedor de correo configurado: no se ha enviado', correo.asunto)
    return
  }
  const carpeta = join(config.datos, 'correos')
  mkdirSync(carpeta, { recursive: true })
  const nombre = `${new Date().toISOString().replace(/[:.]/g, '-')}.txt`
  writeFileSync(join(carpeta, nombre), `Para: ${correo.para}\nAsunto: ${correo.asunto}\n\n${correo.texto}\n`)
  console.log(`[correo] Para ${correo.para}: ${correo.asunto}\n${correo.texto}\n`)
}

export const enlaceGestion = (ruta: string) => `${config.urlGestion}#${ruta}`

/** Aviso a todo el equipo de dirección (cosas nuevas que revisar). */
export async function avisarDireccion(asunto: string, texto: string) {
  const equipo = varios<{ email: string }>("SELECT email FROM usuarios WHERE rol = 'direccion' AND activo = 1")
  await Promise.all(equipo.map((u) => enviarCorreo({ para: u.email, asunto, texto: `${texto}\n\nRevísalo en ${enlaceGestion('/pendientes')}` })))
}
