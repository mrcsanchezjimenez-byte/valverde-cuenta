import '@fontsource-variable/inter'
import '@fontsource-variable/lora'
import './estilos.css'

import qrcode from 'qrcode-generator'
import { EVENTOS } from '../compartido/ejemplo.ts'
import { INSTITUCION } from '../navegador/marca/index.ts'
import ZONAS from './capturas/zonas.json'

// Los estados de la parada de la yincana: así Vite los copia a la web aunque solo los pida el código
const FOTOS_PARADA = import.meta.glob<string>('./capturas/parada-*.jpg', { eager: true, query: '?url', import: 'default' })

/**
 * Presentación de Valverde Vivo para enseñarla en una reunión: una página por partes,
 * con pantallazos de la app y del panel. No hace falta pulsar nada: se avanza con las flechas,
 * AvPág/RePág o la barra espaciadora, y tiene pantalla completa.
 */

const todos = <T extends Element>(sel: string, raiz: ParentNode = document) => [...raiz.querySelectorAll<T>(sel)]

// ——— Marca de la institución ———
for (const img of todos<HTMLImageElement>('[data-logo]')) {
  img.src = INSTITUCION.logo
  img.alt = img.alt || INSTITUCION.nombre
  if (INSTITUCION.esEjemplo) img.classList.add('logo-ejemplo')
}
for (const el of todos<HTMLElement>('[data-institucion]')) el.textContent = INSTITUCION.nombre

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
for (const id of SENALADOS) {
  const e = EVENTOS.find((x) => x.id === id)
  if (!e) continue
  const d = fechaDe(e.inicio)
  const li = document.createElement('li')
  li.className = 'destacado'
  li.innerHTML = `<span class="taco"><small></small><b></b><small></small></span><span class="destacado-texto"><b></b><small></small></span>`
  const [dia, num, mes] = todos<HTMLElement>('.taco > *', li)
  dia.textContent = DIAS[d.getDay()]
  num.textContent = String(d.getDate())
  mes.textContent = MESES[d.getMonth()].slice(0, 3)
  li.querySelector('.destacado-texto b')!.textContent = e.titulo
  li.querySelector('.destacado-texto small')!.textContent = `${e.inicio.slice(11, 16)} · ${e.lugar}`
  lista.append(li)
}

// ——— Código QR de la placa de ejemplo ———
function qr(el: HTMLElement, texto: string) {
  const q = qrcode(0, 'M')
  q.addData(texto)
  q.make()
  const n = q.getModuleCount()
  let d = ''
  for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (q.isDark(f, c)) d += `M${c} ${f}h1v1h-1z`
  el.innerHTML = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#123A2B"/></svg>`
}
qr(document.querySelector('#qr-placa')!, 'Valverde Vivo · Parroquia de Nuestra Señora del Reposo')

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
  if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return
  if (e.key === ' ' && e.target instanceof HTMLButtonElement) return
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

// ——— Lo que se puede tocar ———
const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches
const alVerse = (el: Element, hacer: () => void, umbral = 0.5) => {
  const o = new IntersectionObserver((cambios) => {
    if (!cambios.some((c) => c.isIntersecting)) return
    o.disconnect()
    hacer()
  }, { threshold: umbral })
  o.observe(el)
}
const zona = (el: HTMLElement, z: { x: number; y: number; an: number; al: number }) => {
  el.style.left = `${z.x}%`
  el.style.top = `${z.y}%`
  el.style.width = `${z.an}%`
  el.style.height = `${z.al}%`
}
const precargar = (...urls: string[]) => urls.forEach((u) => (new Image().src = u))

// Inclinación suave de los móviles de la portada y de la placa, siguiendo al ratón por su parte
if (!sinMovimiento) {
  for (const el of todos<HTMLElement>('[data-inclinar]')) {
    const parte = el.closest<HTMLElement>('.parte') ?? el
    const max = el.classList.contains('placa') ? 9 : 6
    parte.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return
      const r = parte.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width - 0.5
      const y = (e.clientY - r.top) / r.height - 0.5
      el.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`)
      el.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`)
      el.style.setProperty('--sx', `${(x * 16).toFixed(1)}px`)
      el.style.setProperty('--sy', `${(y * 16).toFixed(1)}px`)
    })
    parte.addEventListener('pointerleave', () => ['--rx', '--ry', '--sx', '--sy'].forEach((v) => el.style.removeProperty(v)))
  }
}

// El número de actos de Navidad cuenta hacia arriba al llegar
for (const el of todos<HTMLElement>('[data-navidad-actos]')) {
  if (sinMovimiento) break
  const fin = EVENTOS.length
  el.textContent = '0'
  alVerse(el, () => {
    const t0 = performance.now()
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / 1100)
      el.textContent = String(Math.round(fin * (1 - (1 - k) ** 3)))
      if (k < 1) requestAnimationFrame(paso)
    }
    requestAnimationFrame(paso)
  })
}

// Memoria viva: la foto de antes y la de hoy, en el móvil, se deslizan para comparar
for (const caja of todos<HTMLElement>('[data-antes-hoy]')) {
  const z = ZONAS.antesAhora
  Object.entries({ '--x': z.x, '--y': z.y, '--an': z.an, '--al': z.al }).forEach(([k, v]) => caja.style.setProperty(k, `${v}%`))
  const control = caja.querySelector<HTMLInputElement>('.antes-hoy-zona')!
  const poner = (v: number) => caja.style.setProperty('--corte', v.toFixed(1))
  let tocado = false
  control.addEventListener('input', () => {
    tocado = true
    poner(Number(control.value))
  })
  // Al llegar, la línea va y vuelve una vez para que se vea que se mueve
  if (!sinMovimiento) {
    alVerse(caja, () => setTimeout(() => {
      const puntos = [52, 12, 88, 52]
      const t0 = performance.now()
      const dura = 2600
      const paso = (t: number) => {
        if (tocado) return
        const k = Math.min(1, (t - t0) / dura) * (puntos.length - 1)
        const i = Math.min(puntos.length - 2, Math.floor(k))
        const f = k - i
        const suave = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2
        const v = puntos[i] + (puntos[i + 1] - puntos[i]) * suave
        poner(v)
        control.value = String(Math.round(v))
        if (k < puntos.length - 1) requestAnimationFrame(paso)
      }
      requestAnimationFrame(paso)
    }, 700), 0.6)
  }
}

// Turismo: una parada de la yincana que se puede jugar, con sus puntos
for (const caja of todos<HTMLElement>('[data-parada]')) {
  const img = caja.querySelector('img')!
  const botones = todos<HTMLButtonElement>('.parada-opcion', caja)
  const movil = caja.parentElement!
  const pista = movil.querySelector<HTMLElement>('.pista-toque')!
  const textoPista = pista.innerHTML
  const CORRECTA = 2
  const ruta = (n: string) => FOTOS_PARADA[`./capturas/parada-${n}.jpg`]
  botones.forEach((b, i) => zona(b, ZONAS.opciones[i]))
  alVerse(caja, () => precargar(...['pregunta', 'mal-0', 'mal-1', 'bien-0', 'bien-1', 'bien-2'].map(ruta)), 0.1)

  let fallos = new Set<number>()
  const empezar = () => {
    fallos = new Set()
    img.src = ruta('pregunta')
    caja.classList.remove('resuelta')
    movil.classList.remove('mal')
    pista.classList.remove('hecho')
    pista.innerHTML = textoPista
  }
  const celebrar = (b: HTMLButtonElement, puntos: number) => {
    const sitio = (el: HTMLElement, x: number, y: number) => {
      el.style.left = `${x}%`
      el.style.top = `${y}%`
      caja.append(el)
      el.addEventListener('animationend', () => el.remove())
    }
    const z = ZONAS.opciones[botones.indexOf(b)]
    const salto = document.createElement('span')
    salto.className = 'salto-puntos'
    salto.textContent = `+${puntos}`
    sitio(salto, z.x + z.an - 12, z.y - 1)
    if (sinMovimiento) return
    const colores = ['#1E5B43', '#D4A23C', '#A8322A', '#D4A23C', '#1E5B43']
    for (let i = 0; i < 14; i++) {
      const c = document.createElement('span')
      c.className = 'chispa'
      const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.4
      const lejos = 30 + Math.random() * 40
      c.style.setProperty('--dx', `${Math.cos(ang) * lejos}px`)
      c.style.setProperty('--dy', `${Math.sin(ang) * lejos * 0.8}px`)
      c.style.background = colores[i % colores.length]
      sitio(c, z.x + z.an - 12, z.y + z.al / 2)
    }
  }
  botones.forEach((b, i) => b.addEventListener('click', () => {
    if (i === CORRECTA) {
      const n = Math.min(2, fallos.size)
      const puntos = Math.max(2, 10 - n * 4)
      img.src = ruta(`bien-${n}`)
      caja.classList.add('resuelta')
      movil.classList.remove('mal')
      celebrar(b, puntos)
      pista.classList.add('hecho')
      pista.innerHTML = `<span aria-hidden="true"></span><b>¡Correcto! +${puntos} puntos para el equipo</b><button type="button">Otra vez</button>`
      pista.querySelector('button')!.addEventListener('click', empezar)
      return
    }
    fallos.add(i)
    img.src = ruta(`mal-${i}`)
    movil.classList.remove('mal')
    void movil.offsetWidth
    movil.classList.add('mal')
    const quedan = Math.max(2, 10 - Math.min(2, fallos.size) * 4)
    pista.innerHTML = `<span aria-hidden="true"></span><b>Casi… ahora valdría ${quedan} puntos</b>`
  }))
}

// El panel: varias pantallas en el portátil y verlas en grande
{
  const pestanas = todos<HTMLButtonElement>('.panel-pestanas [data-pantalla]')
  const fotos = todos<HTMLImageElement>('.portatil-pantalla img')
  const elegir = (n: number) => {
    pestanas.forEach((b, i) => b.setAttribute('aria-selected', String(i === n)))
    fotos.forEach((f, i) => f.classList.toggle('activa', i === n))
  }
  pestanas.forEach((b, i) => b.addEventListener('click', () => elegir(i)))
  const dialogo = document.querySelector<HTMLDialogElement>('.ampliada')!
  document.querySelector('[data-ampliar]')!.addEventListener('click', () => {
    const activa = fotos.find((f) => f.classList.contains('activa')) ?? fotos[0]
    const img = dialogo.querySelector('img')!
    img.src = activa.currentSrc || activa.src
    img.alt = activa.alt
    dialogo.showModal()
  })
  dialogo.addEventListener('click', () => dialogo.close())
}

// La propuesta por bloques: la app y el panel siempre; lo demás se marca o se desmarca y el precio se recalcula.
// Descuento por bloques de Engrana: cuentan todos los marcados y se aplica solo a los pagos únicos (no a la cuota).
{
  const caja = document.querySelector<HTMLElement>('[data-bloques]')
  if (caja) {
    const DESCUENTO: [number, number][] = [[5, 15], [4, 12], [3, 10], [2, 5]]
    const euros = (c: number) => {
      const [e, s] = (Math.round(c) / 100).toFixed(2).split('.')
      return `${e.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${s} €`
    }
    const bloques = todos<HTMLLabelElement>('[data-bloque]', caja)
    const salida = (n: string) => caja.querySelector<HTMLElement>(`[data-${n}]`)!
    const poner = (n: string, texto: string) => {
      const el = salida(n)
      if (el.textContent === texto) return
      el.textContent = texto
      el.classList.remove('cambia')
      void el.offsetWidth
      el.classList.add('cambia')
    }
    const calcular = () => {
      const marcados = bloques.filter((b) => b.querySelector('input')!.checked)
      const unicos = marcados.filter((b) => !('cuota' in b.dataset)).reduce((s, b) => s + Number(b.dataset.precio), 0)
      const cuotas = marcados.filter((b) => 'cuota' in b.dataset).reduce((s, b) => s + Number(b.dataset.precio), 0)
      const pct = DESCUENTO.find(([n]) => marcados.length >= n)?.[1] ?? 0
      const dto = Math.round((unicos * pct) / 100)
      const base = unicos + cuotas - dto
      const iva = Math.round(base * 0.21)
      salida('dto-texto').textContent = `Descuento por ${marcados.length} bloques (${pct} %)`
      poner('dto', `−${euros(dto)}`)
      salida('dto').closest('p')!.classList.toggle('sin-dto', !pct)
      poner('base', euros(base))
      poner('total', euros(base + iva))
    }
    caja.addEventListener('change', calcular)
    calcular()
  }
}
