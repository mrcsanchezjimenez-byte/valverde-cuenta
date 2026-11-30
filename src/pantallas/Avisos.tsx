import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icono } from '../componentes/Iconos'
import { MODO_DEMO, URL_GESTION } from '../datos/repositorio'
import { useSeguidos } from '../estado/almacen'
import {
  activarAvisos, cambiarAvisos, desactivarAvisos, disponibilidad, probarAvisos, useAvisos, type EstadoAvisos,
} from '../nativo/avisos'
import { esNativa } from '../nativo/plataforma'

type Opcion = keyof Pick<EstadoAvisos, 'finde' | 'seguidos' | 'guardados' | 'importantes' | 'recordatorios'>

function Interruptor({ opcion, titulo, children, icono }: { opcion: Opcion; titulo: string; children: ReactNode; icono: ReactNode }) {
  const avisos = useAvisos()
  return (
    <label className="opcion-aviso">
      <span className="opcion-aviso-icono" aria-hidden="true">{icono}</span>
      <span className="opcion-aviso-texto"><b>{titulo}</b><small>{children}</small></span>
      <input type="checkbox" role="switch" className="interruptor" checked={avisos[opcion]} onChange={(e) => cambiarAvisos({ [opcion]: e.target.checked })} />
    </label>
  )
}

/** Tarjeta para Inicio: invita a activar los avisos, sin insistir. */
export function TarjetaAvisos() {
  const avisos = useAvisos()
  const [cerrada, setCerrada] = useState(() => localStorage.getItem('vc.avisos-tarjeta') === 'no')
  if (avisos.activo || cerrada || !disponibilidad().ok) return null
  return (
    <div className="tarjeta-avisos">
      <span className="circulo-icono solido"><Icono n="timbre" tam={22} /></span>
      <Link to="/avisos">
        <b>¿Te avisamos?</b>
        <small>Planes del finde, cambios en lo que guardas… Tú eliges. Nunca publicidad.</small>
      </Link>
      <button className="tarjeta-avisos-cerrar" aria-label="No, gracias" onClick={() => {
        try {
          localStorage.setItem('vc.avisos-tarjeta', 'no')
        } catch {
          // Sin almacenamiento, se cierra solo esta vez.
        }
        setCerrada(true)
      }}><Icono n="cerrar" tam={18} /></button>
    </div>
  )
}

export function Avisos() {
  const navegar = useNavigate()
  const avisos = useAvisos()
  const seguidos = useSeguidos()
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'bien' | 'mal'; texto: string } | null>(null)
  const puede = disponibilidad()

  const hacer = async (fn: () => Promise<string | void>, bien: string) => {
    setOcupado(true)
    setMensaje(null)
    try {
      const r = await fn()
      setMensaje(r && r !== 'enviado' ? { tipo: 'mal', texto: 'No ha llegado. Comprueba la conexión y vuelve a probar.' } : { tipo: 'bien', texto: bien })
    } catch (e) {
      setMensaje({ tipo: 'mal', texto: (e as Error).message })
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="pantalla">
      <div className="cabecera">
        <button type="button" className="boton-redondo" onClick={() => navegar(-1)} aria-label="Volver"><Icono n="atras" tam={20} /></button>
      </div>
      <div>
        <p className="antetitulo">Tú eliges</p>
        <h1>Avisos</h1>
      </div>

      {!avisos.activo && (
        <section className="avisos-portada">
          <span className="avisos-timbre" aria-hidden="true"><Icono n="timbre" tam={30} /></span>
          <h2>Que no se te pase nada</h2>
          <ul>
            <li><Icono n="check" tam={18} /> Solo de lo que tú elijas</li>
            <li><Icono n="check" tam={18} /> Nunca publicidad</li>
            <li><Icono n="check" tam={18} /> Nada de 10 de la noche a 9 de la mañana</li>
            <li><Icono n="check" tam={18} /> Sin nombre ni correo</li>
          </ul>
          {puede.ok ? (
            <button className="boton boton-primario boton-ancho boton-grande" disabled={ocupado}
              onClick={() => void hacer(activarAvisos, '¡Listo! Ya te avisaremos.')}>
              <Icono n="timbre" tam={20} /> {ocupado ? 'Activando…' : 'Activar avisos'}
            </button>
          ) : <p className="aviso-espera">{puede.motivo}</p>}
        </section>
      )}

      {avisos.activo && !mensaje && (
        <p className="estado-avisos"><Icono n="check" tam={18} /> Avisos activados en este {esNativa ? 'móvil' : 'navegador'}</p>
      )}

      {mensaje && <p className={mensaje.tipo === 'bien' ? 'aviso-bien' : 'error-formulario'} role="status">{mensaje.texto}</p>}

      <section className="opciones-avisos" aria-label="Qué quieres recibir">
        <h2>Qué quieres recibir</h2>
        <Interruptor opcion="finde" titulo="Este finde en Valverde" icono={<Icono n="agenda" tam={20} />}>
          Los viernes por la mañana, los planes del fin de semana.
        </Interruptor>
        <Interruptor opcion="seguidos" titulo="Planes nuevos de quien sigues" icono={<Icono n="personas" tam={20} />}>
          {seguidos.length
            ? `${seguidos.length === 1 ? 'Sigues a 1 asociación' : `Sigues a ${seguidos.length} asociaciones`}.`
            : 'Aún no sigues a nadie: pulsa «Seguir» en la ficha de un evento.'}
        </Interruptor>
        <Interruptor opcion="guardados" titulo="Cambios en tus planes" icono={<Icono n="corazon" tam={20} />}>
          Si cambia el día, la hora o el sitio, o se cancela algo que has guardado o donde te has apuntado.
        </Interruptor>
        <Interruptor opcion="importantes" titulo="Avisos importantes" icono={<Icono n="mensaje" tam={20} />}>
          Muy pocos: un evento suspendido por la lluvia, un cambio de recorrido…
        </Interruptor>
        {esNativa && (
          <Interruptor opcion="recordatorios" titulo="Recordatorios" icono={<Icono n="reloj" tam={20} />}>
            2 horas antes de tus planes. Se quedan en tu móvil.
          </Interruptor>
        )}
      </section>

      {avisos.activo && (
        <div className="fila-botones">
          <button className="boton boton-suave" disabled={ocupado} onClick={() => void hacer(probarAvisos, 'Aviso de prueba enviado: te tiene que haber llegado.')}>
            Probar
          </button>
          <button className="boton boton-suave" disabled={ocupado} onClick={() => void hacer(desactivarAvisos, 'Avisos desactivados. Puedes volver a activarlos cuando quieras.')}>
            Desactivar
          </button>
        </div>
      )}

      {MODO_DEMO && (
        <p className="aviso-ejemplo">
          <strong>Versión de prueba.</strong> Los avisos se quedan en este dispositivo. Actívalos y manda un «aviso importante» desde
          el <a href={URL_GESTION}>panel de gestión</a> (Dirección → Avisos): te llegará aquí.
        </p>
      )}

      <p className="nota-legal">
        No guardamos tu nombre, ni tu correo, ni dónde estás: solo la dirección de avisos de este dispositivo y lo que has elegido.
        Si no abres la app en 13 meses, la borramos. <Link to="/legal">Privacidad</Link>
      </p>
    </div>
  )
}
