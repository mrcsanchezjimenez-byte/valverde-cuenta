import { useSyncExternalStore } from 'react'
import { escribir, leer } from '../nativo'

/** Estado guardado solo en este dispositivo: no hay cuentas ni servidor. */
function crearAlmacen<T>(clave: string, inicial: T) {
  let valor = leer(clave, inicial)
  const oyentes = new Set<() => void>()
  const suscribir = (o: () => void) => {
    oyentes.add(o)
    return () => {
      oyentes.delete(o)
    }
  }
  return {
    useValor: () => useSyncExternalStore(suscribir, () => valor),
    obtener: () => valor,
    poner(nuevo: T) {
      valor = nuevo
      escribir(clave, nuevo)
      oyentes.forEach((o) => o())
    },
  }
}

const guardados = crearAlmacen<string[]>('vc.guardados', [])
export const useGuardados = guardados.useValor
export function alternarGuardado(id: string) {
  const actual = guardados.obtener()
  guardados.poner(actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id])
}

const completadas = crearAlmacen<number[]>('vc.yincana', [])
export const useCompletadas = completadas.useValor
export function completarParada(numero: number) {
  const actual = completadas.obtener()
  if (!actual.includes(numero)) completadas.poner([...actual, numero])
}
/** Fallos por parada: cada acierto a la primera vale más puntos. */
const fallos = crearAlmacen<Record<number, number>>('vc.yincana.fallos', {})
export const useFallos = fallos.useValor
export function fallarParada(numero: number) {
  if (completadas.obtener().includes(numero)) return
  const actual = fallos.obtener()
  fallos.poner({ ...actual, [numero]: (actual[numero] ?? 0) + 1 })
}
/** Puntos de una parada: 10 a la primera, 6 a la segunda y 2 después. */
export const puntosParada = (numFallos = 0) => Math.max(2, 10 - numFallos * 4)
export const PUNTOS_MAXIMOS_PARADA = 10

const equipo = crearAlmacen<string>('vc.yincana.equipo', '')
export const useEquipo = equipo.useValor
export const ponerEquipo = (nombre: string) => equipo.poner(nombre.trim().slice(0, 40))

export function reiniciarYincana() {
  completadas.poner([])
  fallos.poner({})
}

/** Inscripciones hechas desde este móvil (con su código secreto para consultarlas o cancelarlas). */
export interface InscripcionGuardada {
  codigo: string
  evento: string
  personas: number
  estado: 'confirmada' | 'espera' | 'cancelada'
}
const inscripciones = crearAlmacen<InscripcionGuardada[]>('vc.inscripciones', [])
export const useMisInscripciones = inscripciones.useValor
export function guardarInscripcion(i: InscripcionGuardada) {
  inscripciones.poner([...inscripciones.obtener().filter((x) => x.evento !== i.evento), i])
}
export function olvidarInscripcion(codigo: string) {
  inscripciones.poner(inscripciones.obtener().filter((x) => x.codigo !== codigo))
}

/** Asociaciones que sigue esta persona (por su nombre, tal y como sale en la agenda). */
const seguidos = crearAlmacen<string[]>('vc.seguidos', [])
export const useSeguidos = seguidos.useValor
export function alternarSeguido(organizador: string) {
  const actual = seguidos.obtener()
  seguidos.poner(actual.includes(organizador) ? actual.filter((x) => x !== organizador) : [...actual, organizador])
}

/** Placas QR que ha escaneado en el pueblo: el primer paso del «pasaporte». */
const descubiertos = crearAlmacen<string[]>('vc.lugares', [])
export const useLugaresDescubiertos = descubiertos.useValor
export function descubrirLugar(slug: string) {
  if (!descubiertos.obtener().includes(slug)) descubiertos.poner([...descubiertos.obtener(), slug])
}
