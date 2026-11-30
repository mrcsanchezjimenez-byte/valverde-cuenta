import { existsSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import { origenTeselas, TESELAS_OSM } from '../compartido/teselas.ts'
import { CENTRO_VALVERDE, distanciaKm, type Municipio } from '../compartido/tipos.ts'
import { uno, varios } from './bd.ts'
import { listarCopias } from './copias.ts'
import { config, RAIZ } from './config.ts'
import type { Entorno } from './contexto.ts'
import { cuenta } from './rutas/cuenta.ts'
import { direccion } from './rutas/direccion.ts'
import { entidad } from './rutas/entidad.ts'
import { altaComercio, comercio, comerciosDireccion, comerciosPublico } from './rutas/comercios.ts'
import { avisosDireccion, avisosPublico } from './rutas/avisos.ts'
import { historiasDireccion, historiasPublico } from './rutas/historias.ts'
import { imagenes } from './rutas/imagenes.ts'
import { publico } from './rutas/publico.ts'
import { exigir } from './seguridad/sesiones.ts'

const SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS'])

export function crearApp() {
  const app = new Hono<Entorno>()

  app.onError((e, c) => {
    if (e instanceof HTTPException) return c.json({ error: e.message || 'Error' }, e.status)
    console.error('[error]', c.req.method, c.req.path, e)
    return c.json({ error: 'Algo ha fallado en el servidor. Inténtalo otra vez.' }, 500)
  })
  app.notFound((c) => c.json({ error: 'No existe.' }, 404))

  app.use(secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      // Leaflet pone estilos en línea en el mapa.
      styleSrc: ["'self'", "'unsafe-inline'"],
      // blob: para ver la imagen elegida antes de subirla.
      imgSrc: ["'self'", 'data:', 'blob:', origenTeselas(process.env.VC_TESELAS ?? TESELAS_OSM)],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
    strictTransportSecurity: config.produccion ? 'max-age=63072000; includeSubDomains' : false,
    referrerPolicy: 'same-origin',
    crossOriginResourcePolicy: false,
    // El micrófono solo lo usa el propio panel, para grabar entrevistas.
    permissionsPolicy: { camera: [], microphone: ['self'], geolocation: [], payment: [] },
  }))

  // ——— API ———
  // Las peticiones normales son pequeñas; solo la subida de imágenes admite más (una foto ya reducida).
  const limiteNormal = bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: 'Demasiados datos.' }, 413) })
  const limiteImagen = bodyLimit({ maxSize: 7 * 1024 * 1024, onError: (c) => c.json({ error: 'La imagen pesa demasiado (máximo 6 MB).' }, 413) })
  // Una historia puede traer hasta 4 fotos y un audio largo.
  const limiteHistoria = bodyLimit({ maxSize: 46 * 1024 * 1024, onError: (c) => c.json({ error: 'Los archivos pesan demasiado en total.' }, 413) })
  const SUBIDAS_HISTORIA = new Set(['/api/publico/historias', '/api/direccion/historias'])
  app.use('/api/*', (c, next) => {
    if (c.req.method !== 'POST') return limiteNormal(c, next)
    if (c.req.path === '/api/imagenes') return limiteImagen(c, next)
    if (SUBIDAS_HISTORIA.has(c.req.path)) return limiteHistoria(c, next)
    return limiteNormal(c, next)
  })

  /**
   * Contra peticiones falsificadas desde otras webs: toda escritura debe venir en JSON, con una
   * cabecera propia (que un formulario ajeno no puede poner) y, si el navegador dice su origen, desde el panel.
   */
  app.use('/api/*', async (c, next) => {
    const multipart = (c.req.header('content-type') ?? '').startsWith('multipart/form-data')
    if (!SEGUROS.has(c.req.method) && c.req.path.startsWith('/api/publico/')) {
      const json = (c.req.header('content-type') ?? '').startsWith('application/json')
      if (!json && !(multipart && c.req.path === '/api/publico/historias')) return c.json({ error: 'Petición no permitida.' }, 403)
    } else if (!SEGUROS.has(c.req.method)) {
      const origen = c.req.header('origin')
      // El panel siempre manda JSON (aunque sea {}) o, para subir imágenes, un formulario multipart; DELETE va sin cuerpo.
      const tipo = c.req.header('content-type') ?? ''
      const valido = tipo.startsWith('application/json') || (multipart && (c.req.path === '/api/imagenes' || c.req.path === '/api/direccion/historias'))
      if (c.req.header('x-vc') !== '1' || (origen && origen !== config.origenGestion) || (!valido && c.req.method !== 'DELETE')) {
        return c.json({ error: 'Petición no permitida.' }, 403)
      }
    }
    await next()
    if (!c.req.path.startsWith('/api/publico/')) c.header('Cache-Control', 'no-store')
  })

  app.route('/api/publico', publico)
  app.route('/api/publico', historiasPublico)
  app.route('/api/publico', comerciosPublico)
  app.route('/api/publico', avisosPublico)
  app.route('/api/cuenta', altaComercio)
  app.route('/api/comercio', comercio)
  app.route('/api/cuenta', cuenta)
  app.route('/api/entidad', entidad)
  app.route('/api/direccion', direccion)
  app.route('/api/direccion', historiasDireccion)
  app.route('/api/direccion', comerciosDireccion)
  app.route('/api/direccion', avisosDireccion)
  app.route('/api/imagenes', imagenes)

  /** Municipios con los inactivos incluidos: para dirección. Los demás usan /api/publico/municipios. */
  app.get('/api/municipios/todos', exigir({ rol: 'direccion' }), (c) => {
    const filas = varios<{ id: number; nombre: string; lat: number; lng: number; activo: number; es_valverde: number }>(
      'SELECT * FROM municipios ORDER BY es_valverde DESC, activo DESC, nombre')
    return c.json(filas.map((m): Municipio => ({
      id: m.id, nombre: m.nombre, lat: m.lat, lng: m.lng, activo: Boolean(m.activo), esValverde: Boolean(m.es_valverde),
      distanciaKm: Math.round(distanciaKm(CENTRO_VALVERDE, m)),
    })))
  })

  // Para un vigilante externo (avisa si el servidor se cae): comprueba también la base de datos.
  app.get('/api/salud', (c) => {
    try {
      uno('SELECT 1 AS x')
      return c.json({ ok: true })
    } catch {
      return c.json({ ok: false }, 503)
    }
  })
  // Y otro para las copias: falla si la última tiene más de 36 horas.
  app.get('/api/salud/copias', (c) => {
    const ultima = listarCopias(config.copias).at(-1)
    const m = ultima?.match(/^valverde-(\d{4}-\d{2}-\d{2})-(\d{2})-(\d{2})/)
    const edad = m ? Date.now() - new Date(`${m[1]}T${m[2]}:${m[3]}:00`).getTime() : Infinity
    return c.json({ ok: edad < 36 * 3600_000 }, edad < 36 * 3600_000 ? 200 : 503)
  })

  // ——— Enlaces universales: que un enlace https del dominio abra la app instalada ———
  app.get('/.well-known/assetlinks.json', (c) => {
    const huellas = (process.env.VC_ANDROID_HUELLAS ?? '').split(',').map((h) => h.trim()).filter(Boolean)
    if (!huellas.length) return c.json([], 404)
    return c.json([{
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: process.env.VC_APP_ID ?? 'es.valverdecuenta.app', sha256_cert_fingerprints: huellas },
    }])
  })
  app.get('/.well-known/apple-app-site-association', (c) => {
    const equipo = process.env.VC_APPLE_EQUIPO
    if (!equipo) return c.json({}, 404)
    return c.json({ applinks: { details: [{ appIDs: [`${equipo}.${process.env.VC_APP_ID ?? 'es.valverdecuenta.app'}`], components: [{ '/': '/*' }] }] } })
  })

  // ——— Panel de gestión ya compilado (en local se usa el de Vite, en el puerto 5274) ———
  const carpeta = resolve(RAIZ, 'dist-gestion')
  if (existsSync(carpeta)) {
    const raiz = relative(process.cwd(), carpeta) || '.'
    app.use('/gestion/*', serveStatic({ root: raiz, rewriteRequestPath: (p) => p.replace(/^\/gestion/, '') }))
    app.get('/gestion/*', serveStatic({ root: raiz, path: 'index.html' }))
    app.get('/', (c) => c.redirect('/gestion/'))
  }

  return app
}
