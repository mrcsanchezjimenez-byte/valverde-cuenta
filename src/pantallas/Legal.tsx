import { Link, useNavigate } from 'react-router-dom'
import { AVISO_AGENDA } from '../../compartido/tipos.ts'
import { Icono } from '../componentes/Iconos'

/** Datos del titular: se ponen al compilar cuando estén decididos (docs/legal/README.md). */
const TITULAR = import.meta.env.VITE_TITULAR as string | undefined
const CONTACTO = import.meta.env.VITE_CONTACTO as string | undefined

function Bloque({ icono, titulo, children }: { icono: Parameters<typeof Icono>[0]['n']; titulo: string; children: React.ReactNode }) {
  return (
    <section className="bloque-legal">
      <h2><span className="opcion-aviso-icono" aria-hidden="true"><Icono n={icono} tam={20} /></span>{titulo}</h2>
      {children}
    </section>
  )
}

/** Privacidad y aviso legal en lenguaje claro. Los textos completos están en docs/legal. */
export function Legal() {
  const navegar = useNavigate()
  return (
    <div className="pantalla">
      <div className="cabecera">
        <button type="button" className="boton-redondo" onClick={() => navegar(-1)} aria-label="Volver"><Icono n="atras" tam={20} /></button>
      </div>
      <div>
        <p className="antetitulo">Claro y sin letra pequeña</p>
        <h1>Privacidad y aviso legal</h1>
      </div>

      <Bloque icono="check" titulo="Lo más importante">
        <ul className="lista-legal">
          <li><b>No necesitas cuenta.</b> Lo que guardas, a quién sigues y tu yincana se quedan en tu móvil.</li>
          <li><b>No vendemos datos</b> ni hacemos publicidad personalizada. No hay cookies de seguimiento.</li>
          <li><b>Lo patrocinado siempre va marcado</b>, y nunca te mandamos avisos de publicidad.</li>
        </ul>
      </Bloque>

      <Bloque icono="personas" titulo="Cuándo te pedimos datos">
        <ul className="lista-legal">
          <li><b>Al inscribirte</b> en una actividad: nombre y un teléfono o correo. Los ve la entidad que la organiza y <b>se borran solos un mes después</b>.</li>
          <li><b>Al contar una historia</b>: tus datos de contacto <b>nunca se publican</b>. Puedes pedir que la retiremos cuando quieras.</li>
          <li><b>Si activas los avisos</b>: solo la dirección de avisos de tu dispositivo y lo que has elegido. Ni nombre, ni correo, ni ubicación.</li>
          <li><b>Tu ubicación</b> (yincana, «cerca de mí») se usa solo en tu móvil. Nunca nos llega.</li>
        </ul>
      </Bloque>

      <Bloque icono="agenda" titulo="Sobre la agenda">
        <p>{AVISO_AGENDA.general}</p>
      </Bloque>

      <Bloque icono="mensaje" titulo="Tus derechos">
        <p>
          Puedes ver, corregir o borrar tus datos, u oponerte a su uso, escribiéndonos{CONTACTO ? <> a <a href={`mailto:${CONTACTO}`}>{CONTACTO}</a></> : ''}.
          Y si crees que no los hemos tratado bien, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).
        </p>
      </Bloque>

      <Bloque icono="inicio" titulo="Quién está detrás">
        <p>
          {TITULAR ?? 'Valverde Cuenta es un proyecto independiente de Valverde del Camino.'} No depende de ningún partido ni sindicato,
          y no publica propaganda política ni sindical.
        </p>
      </Bloque>

      <p className="nota-legal">
        Mapas: © colaboradores de OpenStreetMap. Las fotos, carteles e historias son de quienes los envían.{' '}
        <Link to="/avisos">Cambiar mis avisos</Link>
      </p>
    </div>
  )
}
