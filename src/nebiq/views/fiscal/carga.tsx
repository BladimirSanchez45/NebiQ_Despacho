// ============================================================
//  CARGA DE XML — zona de arrastre + resumen de la última importación.
// ============================================================
import * as React from 'react'
import type { Cliente } from '../../core/types'
import type { ResumenCarga } from '../../core/fiscal/types'
import { importarXmls } from '../../core/fiscal/store'
import { useStore } from '../../core/store'
import { Icon } from '../../core/icons'

const esXml = (f: File) => f.name.toLowerCase().endsWith('.xml') || f.type.includes('xml')

export function ZonaCargaXml({ cliente }: { cliente: Cliente }) {
  const { registrar } = useStore()
  const entrada = React.useRef<HTMLInputElement>(null)
  const [sobre, setSobre] = React.useState(false)
  const [trabajando, setTrabajando] = React.useState(false)
  const [resumen, setResumen] = React.useState<ResumenCarga | null>(null)
  const [fallo, setFallo] = React.useState('')
  const [verErrores, setVerErrores] = React.useState(false)

  const recibir = async (lista: FileList | null) => {
    const archivos = [...(lista ?? [])]
    if (!archivos.length || trabajando) return
    const xml = archivos.filter(esXml)
    const otros = archivos.filter(f => !esXml(f))
    setTrabajando(true)
    setFallo('')
    try {
      const r = await importarXmls(cliente, xml)
      r.errores.push(...otros.map(f => ({ archivo: f.name, motivo: 'No es un archivo XML.' })))
      setResumen(r)
      setVerErrores(false)
      if (r.nuevos) registrar(`importó ${r.nuevos} CFDI de ${cliente.nombre}.`, 'cliente')
    } catch {
      setFallo('No se pudo guardar la importación. Es posible que el navegador se haya quedado sin espacio.')
    } finally {
      setTrabajando(false)
      if (entrada.current) entrada.current.value = ''
    }
  }

  return (
    <div className="mb-5">
      <button type="button"
        className={'dropzone' + (sobre ? ' over' : '')}
        disabled={trabajando}
        onClick={() => entrada.current?.click()}
        onDragOver={e => { e.preventDefault(); setSobre(true) }}
        onDragLeave={() => setSobre(false)}
        onDrop={e => { e.preventDefault(); setSobre(false); void recibir(e.dataTransfer.files) }}>
        <span className="dz-icon"><Icon name="subir" size={19} /></span>
        <span className="min-w-0">
          <span className="dz-k">{trabajando ? 'Importando…' : 'Cargar XML de CFDI'}</span>
          <span className="dz-s">
            Arrastra aquí los XML emitidos y recibidos de {cliente.nombre}, o haz clic para elegirlos.
            Se clasifican solos como emitidos o recibidos según el RFC {cliente.rfc}.
          </span>
        </span>
        <input ref={entrada} type="file" className="hidden" multiple accept=".xml,text/xml,application/xml"
          onChange={e => void recibir(e.target.files)} />
      </button>

      {fallo && <div className="aviso aviso-danger mt-3"><Icon name="alerta" size={16} />{fallo}</div>}

      {resumen && (
        <div className="carga-stats">
          <div className="stat"><span className="stat-k">Nuevos</span><span className="stat-v">{resumen.nuevos}</span></div>
          <div className="stat"><span className="stat-k">Duplicados</span><span className="stat-v">{resumen.duplicados}</span><span className="stat-f">mismo UUID, se omitieron</span></div>
          <div className="stat"><span className="stat-k">De otro RFC</span><span className="stat-v">{resumen.ajenos}</span><span className="stat-f">no son de este cliente</span></div>
          <div className="stat">
            <span className="stat-k">Con error</span><span className="stat-v">{resumen.errores.length}</span>
            {resumen.errores.length > 0 && (
              <span className="stat-f detalle-toggle" role="button" tabIndex={0}
                onClick={() => setVerErrores(v => !v)}
                onKeyDown={e => { if (e.key === 'Enter') setVerErrores(v => !v) }}>
                {verErrores ? 'Ocultar detalle' : 'Ver detalle'}
              </span>
            )}
          </div>
        </div>
      )}
      {resumen && verErrores && (
        <div className="mini mt-3">
          <table className="tbl">
            <thead><tr><th>Archivo</th><th>Motivo</th></tr></thead>
            <tbody>
              {resumen.errores.map((e, i) => (
                <tr key={i}><td className="k">{e.archivo}</td><td>{e.motivo}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
