import assert from 'node:assert/strict'
import { createDecipheriv, createECDH, createHmac, createPublicKey, generateKeyPairSync, randomBytes, verify } from 'node:crypto'
import { beforeEach, test } from 'node:test'
import { Cliente, crearDireccion, crearEntidad, ejecutar, entrarDireccion, eventoValido, nuevoEntorno, uno, type App } from './ayudas.ts'

const { cifrarWeb, cabeceraVapid, ponerCables } = await import('../avisos/canales.ts')
const { crearEnvio, horaDeEnvio, procesarCola, programarFinde, sumarDias } = await import('../avisos/avisos.ts')
const { ahoraLocal } = await import('../bd.ts')

let app: App
let llamadas: { url: string; init: RequestInit }[]
let respuesta = 201
beforeEach(() => {
  app = nuevoEntorno()
  llamadas = []
  respuesta = 201
  ponerCables({
    http: async (url, init) => {
      llamadas.push({ url, init })
      return new Response(null, { status: respuesta })
    },
  })
})

/** Un navegador de mentira con sus claves de avisos, como las que da PushManager. */
function navegador(n = 1) {
  const ecdh = createECDH('prime256v1')
  const p256dh = ecdh.generateKeys().toString('base64url')
  const auth = randomBytes(16)
  return { ecdh, auth, dispositivo: { tipo: 'web', destino: `https://fcm.googleapis.com/fcm/send/prueba-${n}`, p256dh, auth: auth.toString('base64url') } }
}

const prefs = (cambios: Record<string, unknown> = {}) => ({ finde: true, importantes: true, seguidos: [], eventos: [], ...cambios })

async function apuntar(n: number, preferencias = prefs()) {
  const nav = navegador(n)
  const r = await new Cliente(app).pedir('POST', '/api/publico/avisos', { dispositivo: nav.dispositivo, preferencias })
  assert.equal(r.estado, 201, JSON.stringify(r.datos))
  return { ...nav, id: r.datos.id as number, secreto: r.datos.secreto as string }
}

/** Lo que haría el navegador al recibirlo: descifrar con su clave privada (RFC 8291). */
function descifrar(cuerpo: Buffer, ecdh: ReturnType<typeof createECDH>, auth: Buffer) {
  const hmac = (k: Buffer, ...d: Buffer[]) => d.reduce((h, x) => h.update(x), createHmac('sha256', k)).digest()
  const sal = cuerpo.subarray(0, 16)
  const largo = cuerpo[20]
  const emisor = cuerpo.subarray(21, 21 + largo)
  const receptor = ecdh.getPublicKey()
  const ikm = hmac(hmac(auth, ecdh.computeSecret(emisor)), Buffer.from('WebPush: info\0'), receptor, emisor, Buffer.from([1]))
  const prk = hmac(sal, ikm)
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])).subarray(0, 16)
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])).subarray(0, 12)
  const datos = cuerpo.subarray(21 + largo)
  const d = createDecipheriv('aes-128-gcm', cek, nonce)
  d.setAuthTag(datos.subarray(datos.length - 16))
  const claro = Buffer.concat([d.update(datos.subarray(0, datos.length - 16)), d.final()])
  assert.equal(claro[claro.length - 1], 2, 'delimitador de último bloque')
  return JSON.parse(claro.subarray(0, -1).toString())
}

/** Mañana a las 12:00: así lo que espera a las 9:00 ya ha salido. */
const masTarde = () => new Date(Date.now() + 26 * 3600_000)

async function eventoPublicado(cambios: Record<string, unknown> = {}) {
  const dir = await entrarDireccion(app, await crearDireccion())
  const ent = await crearEntidad(app, { verificar: dir })
  const { datos } = await ent.cli.pedir('POST', '/api/entidad/eventos', { evento: eventoValido(cambios), enviar: true, declaracion: true })
  return { dir, ent, id: datos.id as number }
}

test('el aviso web va cifrado para ese navegador y firmado con VAPID', () => {
  const nav = navegador()
  const cuerpo = cifrarWeb(Buffer.from(JSON.stringify({ titulo: 'Hola' })), nav.dispositivo.p256dh, nav.dispositivo.auth)
  assert.deepEqual(descifrar(cuerpo, nav.ecdh, nav.auth), { titulo: 'Hola' })

  const par = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const pub = par.publicKey.export({ format: 'jwk' })
  const publica = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x!, 'base64url'), Buffer.from(pub.y!, 'base64url')]).toString('base64url')
  const cab = cabeceraVapid('https://fcm.googleapis.com/fcm/send/x', { publica, privada: par.privateKey.export({ format: 'jwk' }).d!, contacto: 'mailto:a@b.es' })
  const [, jwt, k] = cab.match(/^vapid t=([^,]+), k=(.+)$/)!
  assert.equal(k, publica)
  const [h, c, f] = jwt.split('.')
  const claims = JSON.parse(Buffer.from(c, 'base64url').toString())
  assert.equal(claims.aud, 'https://fcm.googleapis.com')
  assert.ok(claims.exp > Date.now() / 1000)
  assert.ok(verify('sha256', Buffer.from(`${h}.${c}`), { key: createPublicKey({ key: pub, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(f, 'base64url')))
})

test('solo se admiten los servicios de avisos de los navegadores', async () => {
  const cli = new Cliente(app)
  const nav = navegador()
  for (const destino of ['https://127.0.0.1/x', 'http://fcm.googleapis.com/fcm/send/x', 'https://fcm.googleapis.com.malo.es/x', 'https://fcm.googleapis.com:8443/x', 'https://ejemplo.es/push']) {
    const r = await cli.pedir('POST', '/api/publico/avisos', { dispositivo: { ...nav.dispositivo, destino }, preferencias: prefs() })
    assert.equal(r.estado, 400, destino)
  }
  // Sin claves de Firebase en este servidor, Android aún no se admite.
  const android = await cli.pedir('POST', '/api/publico/avisos', { dispositivo: { tipo: 'android', destino: 'a'.repeat(150) }, preferencias: prefs() })
  assert.equal(android.estado, 409)
})

test('cambiar preferencias o darse de baja exige el secreto del dispositivo', async () => {
  const yo = await apuntar(1)
  const cli = new Cliente(app)
  const malo = await cli.pedir('POST', '/api/publico/avisos/preferencias', { id: yo.id, secreto: 'x'.repeat(32), preferencias: prefs({ finde: false }) })
  assert.equal(malo.estado, 404)
  const bien = await cli.pedir('POST', '/api/publico/avisos/preferencias', { id: yo.id, secreto: yo.secreto, preferencias: prefs({ finde: false }) })
  assert.equal(bien.estado, 200)
  assert.equal(uno<{ finde: number }>('SELECT finde FROM suscripciones WHERE id = ?', yo.id)!.finde, 0)
  assert.equal((await cli.pedir('POST', '/api/publico/avisos/baja', { id: yo.id, secreto: yo.secreto })).estado, 200)
  assert.equal(uno('SELECT 1 AS x FROM suscripciones WHERE id = ?', yo.id), undefined)
})

test('un evento nuevo avisa solo a quien sigue a su organizador', async () => {
  const sigue = await apuntar(1, prefs({ seguidos: ['Peña Cultural El Boto'] }))
  await apuntar(2, prefs({ seguidos: ['Otra asociación'] }))
  const { dir, id } = await eventoPublicado()
  await dir.pedir('POST', `/api/direccion/eventos/${id}/aprobar`, {})
  await procesarCola(masTarde())
  assert.equal(llamadas.length, 1)
  assert.equal(llamadas[0].url, sigue.dispositivo.destino)
  const cab = llamadas[0].init.headers as Record<string, string>
  assert.equal(cab['Content-Encoding'], 'aes128gcm')
  assert.match(cab.Authorization, /^vapid t=/)
  const m = descifrar(Buffer.from(llamadas[0].init.body as Uint8Array), sigue.ecdh, sigue.auth)
  assert.equal(m.titulo, 'Nuevo plan de Peña Cultural El Boto')
  assert.match(m.ruta, /^\/evento\//)
  // Volver a procesar no repite.
  await procesarCola(masTarde())
  assert.equal(llamadas.length, 1)
})

test('si el navegador ya no existe, se borra su suscripción', async () => {
  const yo = await apuntar(1)
  respuesta = 410
  crearEnvio({ tipo: 'importante', clave: 'x', titulo: 'Aviso', cuerpo: 'Texto', ruta: '/' }, [yo.id], { urgente: true })
  await procesarCola()
  assert.equal(uno('SELECT 1 AS x FROM suscripciones WHERE id = ?', yo.id), undefined)
})

test('cancelaciones y cambios de día o sitio avisan a quien guardó el evento; una errata, no', async () => {
  const { dir, ent, id } = await eventoPublicado()
  await dir.pedir('POST', `/api/direccion/eventos/${id}/aprobar`, {})
  const slug = uno<{ slug: string }>('SELECT slug FROM eventos WHERE id = ?', id)!.slug
  const guardo = await apuntar(1, prefs({ eventos: [slug] }))
  await apuntar(2)
  const envios = () => uno<{ n: number }>("SELECT COUNT(*) AS n FROM envios WHERE tipo = 'cambio'")!.n

  // Solo cambia la descripción: nadie se entera.
  await ent.cli.pedir('PUT', `/api/entidad/eventos/${id}`, { evento: eventoValido({ descripcion: 'Otra descripción del concierto, con más detalle.' }), enviar: true, declaracion: true })
  await dir.pedir('POST', `/api/direccion/eventos/${id}/aprobar-cambios`, {})
  assert.equal(envios(), 0)

  // Cambia la hora: aviso.
  const v = eventoValido()
  await ent.cli.pedir('PUT', `/api/entidad/eventos/${id}`, { evento: { ...v, inicio: v.inicio.replace('19:00', '20:00'), fin: v.fin.replace('21:00', '22:00') }, enviar: true, declaracion: true })
  await dir.pedir('POST', `/api/direccion/eventos/${id}/aprobar-cambios`, {})
  assert.equal(envios(), 1)

  await ent.cli.pedir('POST', `/api/entidad/eventos/${id}/cancelar`, {})
  assert.equal(envios(), 2)
  await procesarCola(masTarde())
  const titulos = llamadas.map((l) => descifrar(Buffer.from(l.init.body as Uint8Array), guardo.ecdh, guardo.auth).titulo)
  assert.equal(llamadas.length, 2)
  assert.ok(llamadas.every((l) => l.url === guardo.dispositivo.destino))
  assert.match(titulos[0], /^Cambia la hora: /)
  assert.match(titulos[1], /^Cancelado: /)
})

test('de noche no se avisa: espera a las 9:00 de Valverde', () => {
  assert.equal(horaDeEnvio(new Date('2026-12-04T22:30:00Z'), false), '2026-12-05T08:00:00Z') // 23:30 en invierno
  assert.equal(horaDeEnvio(new Date('2026-07-01T05:00:00Z'), false), '2026-07-01T07:00:00Z') // 7:00 en verano
  assert.equal(horaDeEnvio(new Date('2026-12-04T10:00:00Z'), false), '2026-12-04T10:00:00Z')
  assert.equal(horaDeEnvio(new Date('2026-12-04T22:30:00Z'), true), '2026-12-04T22:30:00Z')
})

test('como mucho 3 avisos normales al día por dispositivo', async () => {
  const yo = await apuntar(1)
  for (let i = 0; i < 5; i++) crearEnvio({ tipo: 'nuevo', clave: `n${i}`, titulo: `Plan ${i}`, cuerpo: 'x', ruta: '/' }, [yo.id])
  crearEnvio({ tipo: 'cambio', clave: 'c', titulo: 'Cambio', cuerpo: 'x', ruta: '/' }, [yo.id])
  await procesarCola(masTarde())
  assert.equal(llamadas.length, 4, '3 normales y el cambio, que siempre llega')
  assert.equal(uno<{ n: number }>("SELECT COUNT(*) AS n FROM cola_avisos WHERE estado = 'descartado'")!.n, 2)
})

test('«este finde» sale el viernes a partir de las 10:00 y una sola vez', async () => {
  // El próximo viernes (al menos mañana) y su sábado.
  let viernes = sumarDias(ahoraLocal().slice(0, 10), 1)
  while (new Date(`${viernes}T12:00:00Z`).getUTCDay() !== 5) viernes = sumarDias(viernes, 1)
  const sabado = sumarDias(viernes, 1)
  const { dir, id } = await eventoPublicado({ inicio: `${sabado}T19:00`, fin: `${sabado}T21:00` })
  await dir.pedir('POST', `/api/direccion/eventos/${id}/aprobar`, {})
  await apuntar(1)
  await apuntar(2, prefs({ finde: false }))
  const { localAUtc } = await import('../avisos/avisos.ts')
  assert.equal(programarFinde(localAUtc(`${viernes}T09:30`)), null, 'antes de las 10, todavía no')
  const r = programarFinde(localAUtc(`${viernes}T10:05`))
  assert.equal(r?.destinatarios, 1)
  assert.equal(programarFinde(localAUtc(`${viernes}T11:00`)), null, 'ya salió')
  assert.match(uno<{ cuerpo: string }>("SELECT cuerpo FROM envios WHERE tipo = 'finde'")!.cuerpo, /^1 plan: Concierto de la banda/)
})

test('avisos importantes: solo dirección, a quien los quiere y con límite diario', async () => {
  await apuntar(1)
  await apuntar(2, prefs({ importantes: false }))
  const dir = await entrarDireccion(app, await crearDireccion())
  const ent = await crearEntidad(app, { verificar: dir })
  const aviso = { titulo: 'Cabalgata aplazada', cuerpo: 'Por la lluvia, la cabalgata sale mañana a la misma hora.', evento: null }
  assert.equal((await ent.cli.pedir('POST', '/api/direccion/avisos', aviso)).estado, 403)
  const r = await dir.pedir('POST', '/api/direccion/avisos', aviso)
  assert.equal(r.estado, 201)
  assert.equal(r.datos.destinatarios, 1)
  await dir.pedir('POST', '/api/direccion/avisos', aviso)
  await dir.pedir('POST', '/api/direccion/avisos', aviso)
  assert.equal((await dir.pedir('POST', '/api/direccion/avisos', aviso)).estado, 429)
  const resumen = (await dir.pedir('GET', '/api/direccion/avisos')).datos
  assert.equal(resumen.suscritos.total, 2)
  assert.equal(resumen.temas.importantes, 1)
  assert.equal(resumen.envios.length, 3)
  assert.equal(resumen.envios[0].destinatarios, 1)
  assert.ok(uno("SELECT 1 AS x FROM registro WHERE accion = 'aviso_importante'"))
})

test('el aviso de prueba llega al momento', async () => {
  const yo = await apuntar(1)
  const r = await new Cliente(app).pedir('POST', '/api/publico/avisos/prueba', { id: yo.id, secreto: yo.secreto })
  assert.equal(r.datos.resultado, 'enviado')
  assert.equal(llamadas.length, 1)
  // Las pruebas no salen en el panel.
  ejecutar('DELETE FROM cola_avisos')
  const dir = await entrarDireccion(app, await crearDireccion())
  assert.equal((await dir.pedir('GET', '/api/direccion/avisos')).datos.envios.length, 0)
})
