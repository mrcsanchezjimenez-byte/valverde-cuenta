import { Link } from 'react-router-dom'
import { AvisoEjemplo } from '../componentes/Avisos'
import { Icono } from '../componentes/Iconos'
import { MapaBase, marcaParada, type Marca } from '../componentes/MapaBase'
import { PARADAS, RUTA_METROS, RUTA_MINUTOS } from '../datos/yincana'
import { ponerEquipo, puntosParada, PUNTOS_MAXIMOS_PARADA, useCompletadas, useEquipo, useFallos } from '../estado/almacen'
import { textoDistancia } from '../nativo'

export function Yincana() {
  const completadas = useCompletadas()
  const siguiente = PARADAS.find((p) => !completadas.includes(p.numero))
  const empezada = completadas.length > 0
  const equipo = useEquipo()
  const fallos = useFallos()
  const puntos = completadas.reduce((s, n) => s + puntosParada(fallos[n]), 0)

  const marcas: Marca[] = PARADAS.map((p) => ({
    id: String(p.numero), lat: p.lat, lng: p.lng, ancho: 34, alto: 34,
    etiqueta: `Parada ${p.numero}: ${p.nombre}`,
    html: marcaParada(p.numero, completadas.includes(p.numero) ? 'hecha' : p.numero === siguiente?.numero ? 'siguiente' : 'pendiente'),
  }))

  return (
    <div className="pantalla pantalla-yincana">
      <header>
        <p className="antetitulo">Yincana cultural</p>
        <h1>Recorre el casco urbano</h1>
      </header>

      <div className="reto-equipo">
        <span className="reto-icono"><Icono n="yincana" tam={22} /></span>
        {empezada ? (
          <div><b>{equipo || 'Tu equipo'}: {puntos} puntos</b><small>De {PARADAS.length * PUNTOS_MAXIMOS_PARADA} posibles. Cada acierto a la primera suma {PUNTOS_MAXIMOS_PARADA}.</small></div>
        ) : (
          <label className="reto-campo">
            <b>En familia o con amigos: ¿quién hace más puntos?</b>
            <small>Cada acierto a la primera suma {PUNTOS_MAXIMOS_PARADA}. Al final, retad a otro grupo.</small>
            <input value={equipo} onChange={(e) => ponerEquipo(e.target.value)} placeholder="Nombre del equipo" maxLength={40} />
          </label>
        )}
      </div>

      <div className="mapa-yincana">
        <MapaBase marcas={marcas} conRuta ajustar={PARADAS.map((p) => [p.lat, p.lng])} />
      </div>

      <ul className="datos-ruta">
        <li><b>{PARADAS.length}</b> paradas</li>
        <li><b>{textoDistancia(RUTA_METROS)}</b> a pie</li>
        <li><b>{RUTA_MINUTOS} min</b> aprox.</li>
        <li><b>{PARADAS.length * PUNTOS_MAXIMOS_PARADA}</b> puntos</li>
      </ul>

      <Link className="boton boton-primario boton-ancho boton-grande" to={siguiente ? `/yincana/${siguiente.numero}` : '/yincana/fin'}>
        {!siguiente ? 'Ver recorrido completado' : empezada ? `Continuar por la parada ${siguiente.numero}` : 'Empezar la yincana'}
        <Icono n="adelante" tam={18} />
      </Link>

      <p className="entradilla">En cada parada escuchas el testimonio de un vecino y respondéis una pregunta. Si acertáis, sumáis puntos y os damos la pista para llegar a la siguiente. Gratis y sin registro.</p>

      <AvisoEjemplo>Paradas propuestas, relatos y voces de ejemplo.</AvisoEjemplo>

      <ol className="lista-paradas">
        {PARADAS.map((p) => {
          const hecha = completadas.includes(p.numero)
          return (
            <li key={p.numero}>
              <Link to={`/yincana/${p.numero}`} className="fila-parada">
                <span className={hecha ? 'numero-parada hecha' : p.numero === siguiente?.numero ? 'numero-parada siguiente' : 'numero-parada'}>
                  {hecha ? <Icono n="check" tam={16} /> : p.numero}
                </span>
                <span>
                  <b>{p.nombre}</b>
                  <small>{p.direccion}{p.metrosDesdeAnterior > 0 ? ` · ${textoDistancia(p.metrosDesdeAnterior)} desde la anterior` : ' · Salida'}</small>
                </span>
                <Icono n="adelante" tam={18} />
              </Link>
            </li>
          )
        })}
      </ol>

      <p className="nota-seguridad">El recorrido va por calles abiertas al tráfico: guarda el móvil al cruzar, usa los pasos de peatones y, si vas con peques, llévalos de la mano. Cada cual lo hace a su ritmo y bajo su responsabilidad. Puedes parar y seguir otro día: tu progreso se guarda en este móvil.</p>
    </div>
  )
}
