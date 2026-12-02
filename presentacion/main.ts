import '@fontsource-variable/inter'
import '@fontsource-variable/lora'
import './estilos.css'

import qrcode from 'qrcode-generator'
import { EVENTOS } from '../compartido/ejemplo.ts'
import { INSTITUCION } from '../navegador/marca/index.ts'

/**
 * Presentación de Valverde Cuenta para enseñarla en una reunión: una página por partes,
 * con la app y el panel de verdad dentro de un móvil y un portátil (son la demostración,
 * con datos que solo se guardan en este navegador).
 *
 * Se mueve con las flechas, AvPág/RePág o la barra espaciadora, y tiene pantalla completa.
 */

/** La app está una carpeta por encima: /valverde-cuenta/ en GitHub Pages. */
const APP = new URL('../', location.href).href
const GESTION = (import.meta.env.VITE_URL_GESTION as string | undefined) ?? new URL('../gestion/', location.href).href
const enApp = (ruta: string) => `${APP}#${ruta}`

const todos = <T extends Element>(sel: string, raiz: ParentNode = document) => [...raiz.querySelectorAll<T>(sel)]

// ——— Marca de la institución ———
for (const img of todos<HTMLImageElement>('[data-logo]')) {
  img.src = INSTITUCION.logo
  img.alt = img.alt || INSTITUCION.nombre
  if (INSTITUCION.esEjemplo) img.classList.add('logo-ejemplo')
}
for (const el of todos<HTMLElement>('[data-institucion]')) el.textContent = INSTITUCION.nombre
for (const a of todos<HTMLAnchorElement>('[data-enlace-app]')) a.href = APP

// ——— Pantallas vivas: la app y el panel, escalados para que quepan en el marco ———
for (const f of todos<HTMLIFrameElement>('iframe[data-ruta]')) f.src = enApp(f.dataset.ruta!)
for (const f of todos<HTMLIFrameElement>('iframe[data-gestion]')) f.src = GESTION

const escalar = (el: HTMLElement) => el.style.setProperty('--k', String(el.clientWidth / Number(el.dataset.ancho)))
const observador = new ResizeObserver((cambios) => cambios.forEach((c) => escalar(c.target as HTMLElement)))
for (const el of todos<HTMLElement>('.pantalla-viva')) {
  escalar(el)
  observador.observe(el)
}

// ——— Recorrido: cada función lleva el móvil grande a su pantalla ———
const movilRecorrido = document.querySelector<HTMLIFrameElement>('#movil-recorrido')!
for (const b of todos<HTMLButtonElement>('.funcion')) {
  b.addEventListener('click', () => {
    todos('.funcion').forEach((x) => x.classList.toggle('activa', x === b))
    movilRecorrido.src = enApp(b.dataset.ruta!)
  })
}

// ——— La programación de Navidad, con lo más señalado ———
const fechaDe = (s: string) => new Date(`${s}:00`)
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const ordenados = [...EVENTOS].sort((a, b) => a.inicio.localeCompare(b.inicio))
const diaLargo = (d: Date) => `${d.getDate()} de ${MESES[d.getMonth()]}`
const poner = (sel: string, texto: string) => todos<HTMLElement>(sel).forEach((el) => (el.textContent = texto))
poner('[data-navidad-actos]', String(EVENTOS.length))
poner('[data-navidad-desde]', diaLargo(fechaDe(ordenados[0].inicio)))
poner('[data-navidad-hasta]', diaLargo(fechaDe(ordenados.reduce((u, e) => (e.inicio > u ? e.inicio : u), '').slice(0, 16))))

const SENALADOS = ['encendido-alumbrado', 'casa-de-bernarda-alba', 'concierto-banda-municipal', 'zambomba', 'campanadas', 'heraldo-real', 'cabalgata-de-reyes']
const lista = document.querySelector<HTMLOListElement>('[data-navidad-lista]')!
const movilNavidad = document.querySelector<HTMLIFrameElement>('.navidad-movil iframe')!
for (const id of SENALADOS) {
  const e = EVENTOS.find((x) => x.id === id)
  if (!e) continue
  const d = fechaDe(e.inicio)
  const li = document.createElement('li')
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'destacado'
  b.innerHTML = `<span class="taco"><small></small><b></b><small></small></span><span class="destacado-texto"><b></b><small></small></span>`
  const [dia, num, mes] = todos<HTMLElement>('.taco > *', b)
  dia.textContent = DIAS[d.getDay()]
  num.textContent = String(d.getDate())
  mes.textContent = MESES[d.getMonth()].slice(0, 3)
  b.querySelector('.destacado-texto b')!.textContent = e.titulo
  b.querySelector('.destacado-texto small')!.textContent = `${e.inicio.slice(11, 16)} · ${e.lugar}`
  b.addEventListener('click', () => {
    todos('.destacado').forEach((x) => x.classList.toggle('activo', x === b))
    movilNavidad.src = enApp(`/evento/${e.id}`)
  })
  li.append(b)
  lista.append(li)
}

// ——— Códigos QR: la placa de ejemplo y la app ———
function qr(el: HTMLElement, texto: string) {
  const q = qrcode(0, 'M')
  q.addData(texto)
  q.make()
  const n = q.getModuleCount()
  let d = ''
  for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (q.isDark(f, c)) d += `M${c} ${f}h1v1h-1z`
  el.innerHTML = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#123A2B"/></svg>`
}
qr(document.querySelector('#qr-placa')!, enApp('/lugar/mercado-municipal?qr=1'))
qr(document.querySelector('#qr-app')!, APP)

// ——— Partes: puntos de la barra, aparición suave y teclas ———
const partes = todos<HTMLElement>('.parte')
const puntos = document.querySelector('.puntos')!
for (const p of partes) {
  const a = document.createElement('a')
  a.href = `#${p.id}`
  a.title = p.dataset.titulo ?? ''
  a.setAttribute('aria-label', p.dataset.titulo ?? '')
  puntos.append(a)
}
let actual = 0
const enPantalla = new IntersectionObserver((cambios) => {
  for (const c of cambios) {
    if (!c.isIntersecting) continue
    actual = partes.indexOf(c.target as HTMLElement)
    todos('.puntos a').forEach((a, i) => a.classList.toggle('activo', i === actual))
  }
}, { threshold: 0.55 })
partes.forEach((p) => enPantalla.observe(p))

const aparicion = new IntersectionObserver((cambios) => {
  for (const c of cambios) {
    if (c.isIntersecting) {
      c.target.classList.add('visible')
      aparicion.unobserve(c.target)
    }
  }
}, { threshold: 0.15 })
todos('.aparece').forEach((el) => aparicion.observe(el))

const ir = (i: number) => partes[Math.max(0, Math.min(partes.length - 1, i))].scrollIntoView({ behavior: 'smooth' })
document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return
  if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) {
    e.preventDefault()
    ir(actual + 1)
  } else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) {
    e.preventDefault()
    ir(actual - 1)
  } else if (e.key === 'Home') ir(0)
  else if (e.key === 'End') ir(partes.length - 1)
})

const boton = document.querySelector<HTMLButtonElement>('#pantalla-completa')!
boton.addEventListener('click', () => {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen().catch(() => undefined)
})
document.addEventListener('fullscreenchange', () => {
  boton.textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'
})
