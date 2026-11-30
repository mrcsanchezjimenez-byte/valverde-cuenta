import { useState } from 'react'
import type { EventoGestion } from '../../../compartido/tipos.ts'
import { api } from '../api.ts'
import { avisar } from '../componentes/Avisos.tsx'
import { Icono } from '../componentes/Iconos.tsx'
import { Fallo, fechaCorta, fechaIso, useAccion, useCarga } from '../componentes/piezas.tsx'

type TipoEnvio = 'finde' | 'nuevo' | 'cambio' | 'importante'

interface Envio {
  id: number
  tipo: TipoEnvio
  titulo: string
  cuerpo: string
  ruta: string
  creado: string
  usuario: string | null
  destinatarios: number
  enviados: number
  pendientes: number
  fallidos: number
  descartados: number
}

export interface ResumenAvisos {
  suscritos: { total: number; web: number; android: number; ios: number }
  temas: { finde: number; importantes: number; seguidos: number; eventos: number }
  envios: Envio[]
  canales: { web: boolean; android: boolean; ios: boolean }
}

const TIPOS: Record<TipoEnvio, { texto: string; clase: string }> = {
  finde: { texto: 'Este finde', clase: 'g-estado-publicado' },
  nuevo: { texto: 'Plan nuevo', clase: 'g-estado-verificada' },
  cambio: { texto: 'Cambio', clase: 'g-estado-pendiente' },
  importante: { texto: 'Importante', clase: 'g-estado-cancelado' },
}

const CANALES = [
  ['web', 'Navegador', 'Funciona ya en la web y en la app instalada desde el navegador.'],
  ['android', 'Android', 'Falta crear el proyecto de Firebase y poner su clave en el servidor.'],
  ['ios', 'iPhone', 'Falta la cuenta de Apple Developer y su clave .p8 en el servidor.'],
] as const

function Vista({ titulo, cuerpo }: { titulo: string; cuerpo: string }) {
  return (
    <div className="g-aviso-movil" aria-label="Así se verá en el móvil">
      <span className="g-aviso-movil-icono" aria-hidden="true"><Icono n="campana" tam={16} /></span>
      <span>
        <small>Valverde Cuenta · ahora</small>
        <b>{titulo || 'Título del aviso'}</b>
        <span>{cuerpo || 'El texto que verá la gente en el móvil.'}</span>
      </span>
    </div>
  )
}

function MandarAviso({ destinatarios, alTerminar, alCancelar }: { destinatarios: number; alTerminar: () => void; alCancelar: () => void }) {
  const [f, setF] = useState({ titulo: '', cuerpo: '', evento: '' })
  const accion = useAccion()
  const eventos = useCarga<EventoGestion[]>('/direccion/eventos')
  const ahora = new Date().toISOString().slice(0, 16)
  const proximos = (eventos.datos ?? []).filter((e) => e.estado === 'publicado' || e.estado === 'cancelado').filter((e) => e.fin >= ahora)
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
  return (
    <form className="g-caja g-form" onSubmit={(e) => {
      e.preventDefault()
      if (!confirm(`¿Mandar este aviso a ${destinatarios} ${destinatarios === 1 ? 'dispositivo' : 'dispositivos'}? No se puede deshacer.`)) return
      void accion.hacer(async () => {
        const r = await api<{ destinatarios: number; programado: string | null }>('POST', '/direccion/avisos', { titulo: f.titulo, cuerpo: f.cuerpo, evento: f.evento || null })
        const espera = r.programado && new Date(r.programado).getTime() > Date.now() + 60_000
        avisar(espera ? `Aviso preparado: sale a las 9:00 (de noche no se manda).` : `Aviso enviado a ${r.destinatarios} ${r.destinatarios === 1 ? 'dispositivo' : 'dispositivos'}.`)
        setF({ titulo: '', cuerpo: '', evento: '' })
        alTerminar()
      })
    }}>
      <h2>Mandar un aviso importante</h2>
      <p className="g-suave">
        Solo para lo que de verdad importa: un evento suspendido por la lluvia, un cambio de recorrido, una alerta del Ayuntamiento.
        Llega a {destinatarios} {destinatarios === 1 ? 'dispositivo' : 'dispositivos'}. Nunca para anunciar nada.
      </p>
      <div className="g-dos-columnas g-aviso-rejilla">
        <div className="g-rejilla">
          <label className="g-campo g-campo-ancho">
            <span className="g-etiqueta">Título <small className="g-contador">{f.titulo.length}/60</small></span>
            <input value={f.titulo} required minLength={3} maxLength={60} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Cabalgata aplazada" />
          </label>
          <label className="g-campo g-campo-ancho">
            <span className="g-etiqueta">Texto <small className="g-contador">{f.cuerpo.length}/160</small></span>
            <textarea value={f.cuerpo} required minLength={3} maxLength={160} rows={3} onChange={(e) => setF({ ...f, cuerpo: e.target.value })}
              placeholder="Por la lluvia, la cabalgata sale mañana a la misma hora." />
          </label>
          <label className="g-campo g-campo-ancho">
            <span className="g-etiqueta">Al pulsarlo se abre</span>
            <select value={f.evento} onChange={(e) => setF({ ...f, evento: e.target.value })}>
              <option value="">La portada de la app</option>
              {proximos.map((e) => <option key={e.id} value={e.slug}>{e.titulo} · {fechaCorta(e.inicio)}</option>)}
            </select>
          </label>
        </div>
        <Vista titulo={f.titulo} cuerpo={f.cuerpo} />
      </div>
      <Fallo>{accion.error}</Fallo>
      <div className="g-fila-botones">
        <button type="button" className="g-boton g-boton-suave" onClick={alCancelar}>Cancelar</button>
        <button className="g-boton g-boton-primario" disabled={accion.ocupado || !destinatarios}><Icono n="campana" /> Mandar aviso</button>
      </div>
    </form>
  )
}

export function AvisosDireccion() {
  const { datos, error, recargar } = useCarga<ResumenAvisos>('/direccion/avisos')
  const [mandando, setMandando] = useState(false)
  return (
    <section className="g-pagina">
      <header className="g-cabecera">
        <div><p className="g-antetitulo">Dirección</p><h1>Avisos al móvil</h1></div>
        {!mandando && (
          <div className="g-cabecera-acciones">
            <button className="g-boton g-boton-primario" onClick={() => setMandando(true)}><Icono n="campana" /> Aviso importante</button>
          </div>
        )}
      </header>
      <Fallo>{error}</Fallo>

      {datos && (
        <>
          <div className="g-resumen-inscritos g-resumen-cuatro">
            <div><b>{datos.suscritos.total}</b><span>dispositivos apuntados</span></div>
            <div><b>{datos.temas.finde}</b><span>quieren «este finde»</span></div>
            <div><b>{datos.temas.seguidos}</b><span>siguen a alguna asociación</span></div>
            <div><b>{datos.temas.importantes}</b><span>quieren avisos importantes</span></div>
          </div>
          <p className="g-suave">
            {datos.suscritos.web} en navegador · {datos.suscritos.android} en Android · {datos.suscritos.ios} en iPhone.
            No sabemos quién es nadie: solo la dirección de avisos de cada dispositivo y lo que ha elegido.
          </p>
        </>
      )}

      {mandando && datos && (
        <MandarAviso destinatarios={datos.temas.importantes} alCancelar={() => setMandando(false)} alTerminar={() => {
          setMandando(false)
          void recargar()
        }} />
      )}

      <section className="g-bloque">
        <h2 className="g-bloque-titulo"><Icono n="bandeja" /> Últimos avisos</h2>
        {datos && !datos.envios.length && <p className="g-suave">Aún no se ha mandado ningún aviso.</p>}
        <div className="g-lista">
          {datos?.envios.map((e) => (
            <div key={e.id} className="g-fila g-fila-quieta">
              <span className="g-avatar"><Icono n={e.tipo === 'importante' ? 'campana' : e.tipo === 'cambio' ? 'aviso' : 'calendario'} tam={18} /></span>
              <span className="g-fila-cuerpo">
                <b>{e.titulo}</b>
                <small>{e.cuerpo}</small>
                <small>
                  {fechaIso(e.creado)}{e.usuario ? ` · ${e.usuario}` : ''} · {e.pendientes
                    ? `${e.pendientes} por salir`
                    : `llegó a ${e.enviados} de ${e.destinatarios}`}{e.descartados ? ` · ${e.descartados} sin mandar (ya tenían 3 hoy)` : ''}
                </small>
              </span>
              <span className="g-fila-final"><span className={`g-estado ${TIPOS[e.tipo].clase}`}>{TIPOS[e.tipo].texto}</span></span>
            </div>
          ))}
        </div>
      </section>

      <section className="g-caja g-normas-avisos">
        <h2>Cómo funcionan</h2>
        <ul>
          <li><b>Solo lo que cada persona elige</b> en la app: «este finde» (viernes a las 10:00), planes nuevos de quien sigue, cambios en sus planes guardados y avisos importantes.</li>
          <li><b>Salen solos</b> al publicar un evento, aprobar un cambio de día, hora o sitio, o cuando una asociación cancela.</li>
          <li><b>Nunca publicidad</b>: los comercios no pueden mandar avisos.</li>
          <li><b>De 22:00 a 9:00 no sale nada</b>; espera a la mañana. Solo se salta si algo cambia y empieza en pocas horas.</li>
          <li>Como mucho <b>3 avisos normales al día</b> por dispositivo, y <b>3 importantes al día</b> en total.</li>
        </ul>
        {datos && (
          <div className="g-canales">
            {CANALES.map(([id, nombre, falta]) => (
              <span key={id} className={datos.canales[id] ? 'g-canal g-canal-si' : 'g-canal'} title={datos.canales[id] ? 'Funcionando' : falta}>
                <Icono n={datos.canales[id] ? 'check' : 'reloj'} tam={16} /> {nombre}{datos.canales[id] ? '' : ': pendiente'}
              </span>
            ))}
          </div>
        )}
      </section>
    </section>
  )
}
