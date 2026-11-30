/**
 * Lo pesado se baja solo cuando hace falta: el mapa (Leaflet) no se carga al abrir la app,
 * sino al abrir una pantalla con mapa. Así la app arranca antes en móviles modestos.
 */
import { lazy, Suspense, type ComponentProps } from 'react'

const MapaInteractivoReal = lazy(() => import('./MapaInteractivo').then((m) => ({ default: m.MapaInteractivo })))

export function MapaInteractivo(p: ComponentProps<typeof MapaInteractivoReal>) {
  return (
    <Suspense fallback={<div className="mapa-interactivo mapa-cargando" aria-label="Cargando el mapa" />}>
      <MapaInteractivoReal {...p} />
    </Suspense>
  )
}
