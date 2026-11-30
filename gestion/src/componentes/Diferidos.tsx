/**
 * El mapa (Leaflet) se baja solo al abrir un formulario que lo usa: el panel arranca antes.
 */
import { lazy, Suspense, type ComponentProps } from 'react'

const SelectorMapaReal = lazy(() => import('./SelectorMapa.tsx').then((m) => ({ default: m.SelectorMapa })))

export function SelectorMapa(p: ComponentProps<typeof SelectorMapaReal>) {
  return (
    <Suspense fallback={<div className="g-mapa g-mapa-cargando" aria-label="Cargando el mapa" />}>
      <SelectorMapaReal {...p} />
    </Suspense>
  )
}
