import { Link, useNavigate } from 'react-router-dom'
import { Icono } from '../componentes/Iconos'
import { PARADAS } from '../datos/yincana'
import { puntosParada, PUNTOS_MAXIMOS_PARADA, reiniciarYincana, useCompletadas, useEquipo, useFallos } from '../estado/almacen'
import { compartir } from '../nativo'

export function FinYincana() {
  const completadas = useCompletadas()
  const fallos = useFallos()
  const equipo = useEquipo()
  const puntos = completadas.reduce((s, n) => s + puntosParada(fallos[n]), 0)
  const maximo = PARADAS.length * PUNTOS_MAXIMOS_PARADA
  const aLaPrimera = completadas.filter((n) => !fallos[n]).length
  const navegar = useNavigate()
  const pendientes = PARADAS.filter((p) => !completadas.includes(p.numero))

  if (pendientes.length) {
    return (
      <div className="pantalla fin">
        <h1>Aún te {pendientes.length === 1 ? 'falta 1 parada' : `faltan ${pendientes.length} paradas`}</h1>
        <p className="entradilla">Responde las preguntas que quedan para completar el recorrido.</p>
        {pendientes.map((p) => (
          <Link key={p.numero} to={`/yincana/${p.numero}`} className="boton boton-suave boton-ancho">Parada {p.numero}: {p.nombre}</Link>
        ))}
      </div>
    )
  }

  return (
    <div className="pantalla fin">
      <span className="fin-medalla"><Icono n="yincana" tam={44} /></span>
      <p className="antetitulo">Yincana cultural</p>
      <h1>¡Recorrido completado!</h1>
      <div className="marcador-final">
        <small>{equipo || 'Tu equipo'}</small>
        <b>{puntos}<span> / {maximo}</span></b>
        <small>{aLaPrimera} de {PARADAS.length} respuestas a la primera</small>
      </div>
      <p className="entradilla">Habéis recorrido las {PARADAS.length} paradas del casco urbano de Valverde. Gracias por escuchar al pueblo.</p>
      <button className="boton boton-primario boton-ancho boton-grande" onClick={() => compartir('Yincana de Valverde', `${equipo || 'Nuestro equipo'} ha hecho ${puntos} de ${maximo} puntos en la yincana de Valverde. ¿Nos superáis?`, '/yincana')}>
        <Icono n="compartir" tam={18} /> Retar a otro grupo
      </button>
      <Link className="boton boton-suave boton-ancho" to="/agenda">Ver qué más hay en la agenda</Link>
      <button className="enlace-accion" onClick={() => { reiniciarYincana(); navegar('/yincana') }}>Volver a empezar</button>
    </div>
  )
}
