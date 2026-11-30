import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { serve } from '@hono/node-server'
import { crearApp } from './app.ts'
import { iniciarBd, uno } from './bd.ts'
import { config } from './config.ts'
import { alHaberAvisos, limpiarAvisos, procesarCola, programarFinde } from './avisos/avisos.ts'
import { borrarInscripcionesAntiguas } from './inscripciones.ts'
import { limpiarCaducados } from './seguridad/sesiones.ts'

mkdirSync(config.datos, { recursive: true })
iniciarBd(join(config.datos, 'valverde.db'))
const limpiar = () => {
  limpiarCaducados()
  borrarInscripcionesAntiguas()
  limpiarAvisos()
}
limpiar()
setInterval(limpiar, 3600_000).unref()

// Avisos al móvil: cada minuto se mira la cola y si toca el de «este finde»; al crear uno, sale al momento.
const avisos = () => {
  programarFinde()
  procesarCola().catch((e) => console.error('[avisos]', e))
}
alHaberAvisos(() => setTimeout(avisos, 0))
setInterval(avisos, 60_000).unref()

const app = crearApp()
serve({ fetch: app.fetch, port: config.puerto, hostname: config.produccion ? '0.0.0.0' : '127.0.0.1' }, (info) => {
  console.log(`Servidor de Valverde Cuenta en http://localhost:${info.port}`)
  const equipo = uno<{ n: number }>("SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'direccion'")?.n ?? 0
  if (!equipo) console.log('Aún no hay cuentas de dirección. Crea la primera con: npm run admin -- crear-direccion correo@ejemplo.es "Nombre"')
})
