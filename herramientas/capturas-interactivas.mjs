// Uso: con el servidor «app-demo» (5277) en marcha,
//   npm i --no-save playwright-core && node herramientas/capturas-interactivas.mjs presentacion/capturas
// Saca los estados de las pantallas que se pueden tocar en la presentación (antes y hoy, y una parada de la
// yincana) y escribe en capturas/zonas.json dónde cae cada cosa, en % de la pantalla.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const SALIDA = process.argv[2]
const APP = 'http://localhost:5277/valverde-cuenta/?captura'
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const ANCHO = 390
const ALTO = 844

const navegador = await chromium.launch({ executablePath: EDGE, headless: true })
const espera = (ms) => new Promise((r) => setTimeout(r, ms))
const pct = (c) => ({ x: +(c.x / ANCHO * 100).toFixed(2), y: +(c.y / ALTO * 100).toFixed(2), an: +(c.width / ANCHO * 100).toFixed(2), al: +(c.height / ALTO * 100).toFixed(2) })

async function pagina(ruta, estado = {}) {
  const ctx = await navegador.newContext({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 2, locale: 'es-ES', timezoneId: 'Europe/Madrid' })
  await ctx.addInitScript((e) => {
    if (sessionStorage.getItem('sembrado')) return
    sessionStorage.setItem('sembrado', '1')
    for (const [k, v] of Object.entries(e)) localStorage.setItem(k, JSON.stringify(v))
  }, estado)
  const p = await ctx.newPage()
  await p.goto(`${APP}#${ruta}`, { waitUntil: 'networkidle' })
  await espera(1200)
  return { p, cerrar: () => ctx.close() }
}
const foto = async (p, nombre) => {
  await espera(500)
  await p.screenshot({ path: `${SALIDA}/${nombre}.jpg`, type: 'jpeg', quality: 86 })
  console.log('ok', nombre)
}

const zonas = {}

// ——— Antes y hoy: la misma pantalla con la foto de antes entera y con la de hoy entera ———
for (const [nombre, corte] of [['lugar-antes', '100'], ['lugar-hoy', '0']]) {
  const { p, cerrar } = await pagina('/lugar/parroquia-del-reposo?qr=1')
  await p.addStyleTag({ content: '.aa-linea { opacity: 0 !important; }' })
  await p.locator('.aa-marco input').fill(corte)
  zonas.antesAhora = pct(await p.locator('.aa-marco').boundingBox())
  await foto(p, nombre)
  await cerrar()
}

// ——— Una parada de la yincana: la pregunta sin responder y lo que pasa con cada respuesta ———
const PARADA = { 'vc.yincana': [1, 2], 'vc.yincana.equipo': 'Los del Boto' }
const bajar = (p) => p.evaluate(() => {
  const el = document.querySelector('.parada h1')
  const caja = [...document.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 20 && getComputedStyle(x).overflowY !== 'visible' && x.contains(el)) ?? document.scrollingElement
  caja.scrollTop += el.getBoundingClientRect().top - 62 // el título, por debajo de la cámara del móvil
})
const SECUENCIAS = [['parada-pregunta', []], ['parada-mal-0', [0]], ['parada-mal-1', [1]], ['parada-bien-0', [2]], ['parada-bien-1', [0, 2]], ['parada-bien-2', [0, 1, 2]]]
for (const [nombre, toques] of SECUENCIAS) {
  const { p, cerrar } = await pagina('/yincana/3', PARADA)
  // Hueco debajo para que todas las pantallas queden con la pregunta a la misma altura
  await p.addStyleTag({ content: '.parada { padding-bottom: 480px !important; }' })
  await bajar(p)
  await espera(300)
  if (!zonas.opciones) zonas.opciones = await Promise.all((await p.locator('.opcion').all()).map(async (o) => pct(await o.boundingBox())))
  for (const i of toques) {
    await p.locator('.opcion').nth(i).click()
    await espera(250)
  }
  await bajar(p)
  await foto(p, nombre)
  await cerrar()
}

writeFileSync(`${SALIDA}/zonas.json`, JSON.stringify(zonas, null, 2) + '\n')
console.log(zonas)
await navegador.close()
