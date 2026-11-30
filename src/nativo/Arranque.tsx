/**
 * Lo que la app hace por debajo, sin pantalla:
 * - Tiene al día lo que el servidor necesita para avisarte (a quién sigues, qué tienes guardado).
 * - En la app nativa: abre los enlaces valverdecuenta://, el botón «atrás» de Android, los avisos
 *   pulsados y los recordatorios de tus planes.
 */
import { App as AppNativa } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAgenda } from '../datos/repositorio'
import { useGuardados, useMisInscripciones, useSeguidos } from '../estado/almacen'
import { escucharAvisosNativos, ponerIntereses, sincronizar, useAvisos } from './avisos'
import { avisar } from './index'
import { esNativa, plataforma } from './plataforma'
import { programarRecordatorios } from './recordatorios'

/** Convierte un enlace externo en una ruta de la app: valverdecuenta://evento/abc o https://…/#/evento/abc. */
export function rutaDeEnlace(url: string) {
  try {
    const u = new URL(url)
    if (u.hash.startsWith('#/')) return u.hash.slice(1)
    if (u.protocol === 'valverdecuenta:') return `/${u.host}${u.pathname}`.replace(/\/+$/, '') || '/'
  } catch {
    // Enlace raro: se ignora.
  }
  return null
}

export function Arranque() {
  const navegar = useNavigate()
  const { pathname } = useLocation()
  const seguidos = useSeguidos()
  const guardados = useGuardados()
  const inscritos = useMisInscripciones()
  const avisos = useAvisos()
  const { todos } = useAgenda()

  // Intereses para los avisos: lo guardado y donde estás apuntado cuentan igual.
  const misEventos = [...new Set([...guardados, ...inscritos.filter((i) => i.estado !== 'cancelada').map((i) => i.evento)])]
  const clave = JSON.stringify([seguidos, misEventos])
  useEffect(() => {
    ponerIntereses({ seguidos, eventos: misEventos })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])

  // Al abrir la app, por si el móvil ha cambiado su dirección de avisos.
  useEffect(() => {
    void sincronizar()
  }, [])

  // Recordatorios 2 horas antes (solo app nativa).
  const huellaPlanes = JSON.stringify(todos.filter((e) => misEventos.includes(e.id)).map((e) => [e.id, e.inicio]))
  useEffect(() => {
    void programarRecordatorios(todos.filter((e) => misEventos.includes(e.id)), avisos.recordatorios)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [huellaPlanes, avisos.recordatorios])

  // Avisos web pulsados con la app ya abierta (el service worker pide cambiar de pantalla).
  useEffect(() => {
    if (esNativa || !('serviceWorker' in navigator)) return
    const oir = (e: MessageEvent) => {
      const d = e.data as { tipo?: string; ruta?: string }
      if (d?.tipo === 'abrir' && d.ruta?.startsWith('/')) navegar(d.ruta)
    }
    navigator.serviceWorker.addEventListener('message', oir)
    return () => navigator.serviceWorker.removeEventListener('message', oir)
  }, [navegar])

  // Solo app nativa: enlaces, avisos pulsados, barra de estado.
  useEffect(() => {
    if (!esNativa) return
    escucharAvisosNativos((ruta) => navegar(ruta), (titulo) => avisar(titulo))
    const enlace = AppNativa.addListener('appUrlOpen', ({ url }) => {
      const ruta = rutaDeEnlace(url)
      if (ruta) navegar(ruta)
    })
    const volver = AppNativa.addListener('resume', () => void sincronizar())
    void StatusBar.setStyle({ style: Style.Light }).catch(() => undefined)
    if (plataforma === 'android') void StatusBar.setBackgroundColor({ color: '#FAF8F3' }).catch(() => undefined)
    return () => {
      void enlace.then((o) => o.remove())
      void volver.then((o) => o.remove())
    }
  }, [navegar])

  // Botón «atrás» de Android: vuelve atrás y, en Inicio, sale de la app.
  useEffect(() => {
    if (plataforma !== 'android') return
    const atras = AppNativa.addListener('backButton', () => {
      if (pathname === '/') void AppNativa.exitApp()
      else history.back()
    })
    return () => {
      void atras.then((o) => o.remove())
    }
  }, [pathname])

  return null
}
