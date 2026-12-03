import { useState, type CSSProperties } from 'react'
import type { TipoEscena } from '../datos/tipos'
import { Escena } from './Escena'

/**
 * La foto antigua y la de hoy del mismo sitio, una encima de otra: se desliza para comparar.
 * Sin fotos, usa la ilustración del lugar (en blanco y negro la de antes).
 */
export function AntesAhora({ escena, antes, hoy, cuando, pie }: { escena: TipoEscena; antes?: string; hoy?: string; cuando: string; pie: string }) {
  const [corte, setCorte] = useState(52)
  const capa = (url: string | undefined) => (url ? <img src={url} alt="" /> : <Escena tipo={escena} />)
  return (
    <figure className="antes-ahora">
      <div className="aa-marco" style={{ '--corte': `${corte}%` } as CSSProperties}>
        <div className="aa-capa">{capa(hoy)}</div>
        <div className="aa-capa aa-antes">{capa(antes)}</div>
        <span className="aa-linea" aria-hidden="true"><span /></span>
        <span className="aa-etiqueta aa-etiqueta-antes">{cuando}</span>
        <span className="aa-etiqueta aa-etiqueta-hoy">Hoy</span>
        <input type="range" min={0} max={100} value={corte} onChange={(e) => setCorte(Number(e.target.value))} aria-label="Desliza para comparar cómo era y cómo es hoy" />
      </div>
      <figcaption>{pie}</figcaption>
    </figure>
  )
}
