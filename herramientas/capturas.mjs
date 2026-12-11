// Uso: con los servidores «app-demo» (5277) y «gestion-demo» (5276) en marcha,
//   npm i --no-save playwright-core && node herramientas/capturas.mjs presentacion/capturas
// Necesita Microsoft Edge instalado (Windows).
// Saca los pantallazos de la app y del panel (demo local) para la presentación.
import { chromium } from 'playwright-core'

const SALIDA = process.argv[2]
const APP = 'http://localhost:5277/valverde-cuenta/?captura'
const PANEL = 'http://localhost:5276/gestion/'
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const navegador = await chromium.launch({ executablePath: EDGE, headless: true })
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

// Si paga el Ayuntamiento no hay publicidad de pago: en los pantallazos no sale nada de pago
// (ni «Patrocinado», ni «Destacado», ni los planes de los comercios en su panel)
async function sinPublicidad(p) {
  await p.addStyleTag({ content: '.patrocinado, .sello-destacado { display: none !important; } .fila-comercio.destacado { border-color: var(--borde) !important; background: var(--tarjeta) !important; }' })
  await p.evaluate(() => {
    for (const el of document.querySelectorAll('.antetitulo')) el.textContent = el.textContent.replace(' · Destacado', '')
  })
}

async function movil(nombre, ruta, { estado = {}, antes } = {}) {
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-ES', timezoneId: 'Europe/Madrid' })
  await ctx.addInitScript((e) => {
    if (sessionStorage.getItem('sembrado')) return
    sessionStorage.setItem('sembrado', '1')
    for (const [k, v] of Object.entries(e)) localStorage.setItem(k, JSON.stringify(v))
  }, estado)
  const p = await ctx.newPage()
  await p.goto(`${APP}#${ruta}`, { waitUntil: 'networkidle' })
  await espera(1200)
  if (antes) await antes(p)
  await sinPublicidad(p)
  await espera(700)
  await p.screenshot({ path: `${SALIDA}/${nombre}.jpg`, type: 'jpeg', quality: 86 })
  await ctx.close()
  console.log('ok', nombre)
}

const bajarA = (sel, margen = 90) => async (p) => {
  await p.evaluate(([s, m]) => {
    const el = document.querySelector(s)
    const caja = el.closest('.pantalla') ?? document.scrollingElement
    const contenedor = [...document.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 20 && getComputedStyle(x).overflowY !== 'visible' && x.contains(el)) ?? document.scrollingElement
    contenedor.scrollTop += el.getBoundingClientRect().top - m
  }, [sel, margen])
}

// SOLO=panel saca solo las del panel
const SOLO_PANEL = process.env.SOLO === 'panel'
if (!SOLO_PANEL) {
await movil('inicio', '/', { antes: async (p) => { await p.click('.tarjeta-avisos-cerrar').catch(() => {}); await p.evaluate(() => document.querySelectorAll('.carrusel').forEach((c) => { c.scrollLeft = 0 })) } })
await movil('agenda', '/agenda')
await movil('evento', '/evento/cabalgata-de-reyes')
await movil('memoria', '/historias')
await movil('lugar', '/lugar/parroquia-del-reposo?qr=1')
await movil('testimonio', '/historia/historia-1')
await movil('yincana', '/yincana', { antes: async (p) => { await p.fill('.reto-campo input', 'Los del Boto') } })
await movil('parada', '/yincana/3', {
  estado: { 'vc.yincana': [1, 2], 'vc.yincana.equipo': 'Los del Boto' },
  antes: async (p) => { await p.click('.opcion >> nth=2'); await espera(300); await bajarA('.parada h1', 24)(p) },
})
await movil('fin', '/yincana/fin', { estado: { 'vc.yincana': [1, 2, 3, 4, 5], 'vc.yincana.fallos': { 4: 1 }, 'vc.yincana.equipo': 'Los del Boto' } })
await movil('comercios', '/comercios')
await movil('comercio', '/comercio/botos-la-horma-ejemplo')
await movil('campana', '/campana')
}

async function panel(nombre, boton, despues) {
  const ctx = await navegador.newContext({ viewport: { width: 1100, height: 688 }, deviceScaleFactor: 2, locale: 'es-ES', timezoneId: 'Europe/Madrid' })
  const p = await ctx.newPage()
  await p.goto(PANEL, { waitUntil: 'networkidle' })
  await p.click(`text=${boton}`)
  await espera(1200)
  if (despues) await despues(p)
  await p.addStyleTag({ content: '.g-franja-demo { display: none !important; }' })
  await espera(500)
  await p.screenshot({ path: `${SALIDA}/${nombre}.jpg`, type: 'jpeg', quality: 86 })
  await ctx.close()
  console.log('ok', nombre)
}
// Más estrecho que un portátil de verdad para que en la presentación se lea bien
const direccion = (ruta) => async (p) => {
  await p.fill('input', '123456'); await p.click('text=Comprobar'); await espera(1500)
  if (ruta) { await p.evaluate((r) => { location.hash = r }, ruta); await espera(1500) }
}
await panel('panel', 'Entrar como dirección', direccion())
await panel('panel-historias', 'Entrar como dirección', direccion('#/historias'))
await panel('panel-comercio', 'Entrar como comercio', async (p) => {
  await p.evaluate(() => {
    for (const h of document.querySelectorAll('h2')) if (/Tu plan|visibilidad/.test(h.textContent)) h.closest('section, .g-caja, .g-bloque')?.remove()
    document.querySelector('.g-resumen-inscritos > div:nth-child(2)')?.remove()
  })
})
await panel('panel-asociacion', 'Entrar como asociación')

await navegador.close()
