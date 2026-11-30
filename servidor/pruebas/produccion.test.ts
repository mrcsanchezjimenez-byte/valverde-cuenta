import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Cliente, nuevoEntorno } from './ayudas.ts'

const { origenTeselas } = await import('../../compartido/teselas.ts')
const { comprobarProduccion } = await import('../comprobar.ts')

test('salud: responde con la base de datos viva', async () => {
  const app = nuevoEntorno()
  const r = await new Cliente(app).pedir('GET', '/api/salud')
  assert.equal(r.estado, 200)
  assert.deepEqual(r.datos, { ok: true })
})

test('enlaces universales: solo se publican con los datos de las tiendas', async () => {
  const app = nuevoEntorno()
  const cli = new Cliente(app)
  assert.equal((await cli.pedir('GET', '/.well-known/assetlinks.json')).estado, 404)
  assert.equal((await cli.pedir('GET', '/.well-known/apple-app-site-association')).estado, 404)
  process.env.VC_ANDROID_HUELLAS = 'AA:BB, CC:DD'
  process.env.VC_APPLE_EQUIPO = 'ABCDE12345'
  try {
    const a = await cli.pedir('GET', '/.well-known/assetlinks.json')
    assert.deepEqual(a.datos[0].target.sha256_cert_fingerprints, ['AA:BB', 'CC:DD'])
    assert.equal(a.datos[0].target.package_name, 'es.valverdecuenta.app')
    const i = await cli.pedir('GET', '/.well-known/apple-app-site-association')
    assert.deepEqual(i.datos.applinks.details[0].appIDs, ['ABCDE12345.es.valverdecuenta.app'])
  } finally {
    delete process.env.VC_ANDROID_HUELLAS
    delete process.env.VC_APPLE_EQUIPO
  }
})

test('el proveedor de mapas se puede cambiar y entra en la política de seguridad', () => {
  assert.equal(origenTeselas('https://tiles.ejemplo.eu/estilo/{z}/{x}/{y}.png?clave=1'), 'https://tiles.ejemplo.eu')
  assert.equal(origenTeselas('esto no es una dirección'), 'https://tile.openstreetmap.org')
})

test('la comprobación de producción avisa de lo que falta', () => {
  nuevoEntorno()
  const r = comprobarProduccion()
  const textos = r.map((x) => x.texto).join('\n')
  assert.match(textos, /NODE_ENV=production/)
  assert.match(textos, /proveedor de correo/)
  assert.ok(r.some((x) => !x.ok && x.grave))
})
