import { lazy, Suspense } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Avisos } from './componentes/Avisos'
import { Icono, type NombreIcono } from './componentes/Iconos'
import { Arranque } from './nativo/Arranque'
import { Agenda } from './pantallas/Agenda'
import { Avisos as PantallaAvisos } from './pantallas/Avisos'
import { FichaEvento } from './pantallas/FichaEvento'
import { FinYincana } from './pantallas/FinYincana'
import { Campana, Comercios, FichaComercio } from './pantallas/Comercios'
import { Contar } from './pantallas/Contar'
import { FichaHistoria, Historias, LugarHistorias } from './pantallas/Historias'
import { Inicio } from './pantallas/Inicio'
import { Legal } from './pantallas/Legal'
import { Mapa } from './pantallas/Mapa'
import { ParadaYincana } from './pantallas/ParadaYincana'

// La yincana lleva mapa: se baja al abrirla, no al arrancar la app.
const Yincana = lazy(() => import('./pantallas/Yincana').then((m) => ({ default: m.Yincana })))

// HashRouter: las rutas funcionan igual en GitHub Pages, desde un QR y dentro de Capacitor.
const PESTANAS: { a: string; texto: string; icono: NombreIcono }[] = [
  { a: '/', texto: 'Inicio', icono: 'inicio' },
  { a: '/agenda', texto: 'Agenda', icono: 'agenda' },
  { a: '/yincana', texto: 'Yincana', icono: 'yincana' },
  { a: '/comercios', texto: 'Comercios', icono: 'tienda' },
  { a: '/historias', texto: 'Historias', icono: 'historias' },
]

function Contenido() {
  const { pathname } = useLocation()
  return (
    <main className="contenido" key={pathname}>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/evento/:id" element={<FichaEvento />} />
        <Route path="/mapa" element={<Mapa />} />
        <Route path="/historias" element={<Historias />} />
        <Route path="/historia/:slug" element={<FichaHistoria />} />
        <Route path="/lugar/:slug" element={<LugarHistorias />} />
        <Route path="/contar" element={<Contar />} />
        <Route path="/avisos" element={<PantallaAvisos />} />
        <Route path="/legal" element={<Legal />} />
        <Route path="/comercios" element={<Comercios />} />
        <Route path="/comercio/:slug" element={<FichaComercio />} />
        <Route path="/campana" element={<Campana />} />
        <Route path="/yincana" element={<Suspense fallback={<p className="suave">Cargando…</p>}><Yincana /></Suspense>} />
        <Route path="/yincana/fin" element={<FinYincana />} />
        <Route path="/yincana/:numero" element={<ParadaYincana />} />
        <Route path="*" element={<Inicio />} />
      </Routes>
    </main>
  )
}

export default function App() {
  return (
    <HashRouter>
      <div className="app">
        <Contenido />
        <Arranque />
        <Avisos />
        <nav className="barra" aria-label="Secciones">
          {PESTANAS.map((p) => (
            <NavLink key={p.a} to={p.a} end={p.a === '/'} className={p.a === '/yincana' ? 'pestana pestana-yincana' : 'pestana'}>
              <span className="pestana-icono"><Icono n={p.icono} /></span>
              {p.texto}
            </NavLink>
          ))}
        </nav>
      </div>
    </HashRouter>
  )
}
