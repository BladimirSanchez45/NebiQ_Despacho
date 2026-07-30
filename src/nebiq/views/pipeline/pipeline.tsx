// ============================================================
//  PIPELINE — tablero de prospectos. Se arrastran las tarjetas entre
//  columnas; al soltar en "Convertido" el prospecto pasa a cliente activo.
// ============================================================
import * as React from 'react'
import type { Cliente, EtapaPipeline } from '../../core/types'
import { ETAPAS, REGIMEN_LABELS, hace, iniciales, sel, useStore } from '../../core/store'
import { Avatar, Card, Empty, PageHead } from '../../core/ui'

function Tarjeta({ cliente, onDragStart, arrastrando }: {
  cliente: Cliente
  onDragStart: (e: React.DragEvent) => void
  arrastrando: boolean
}) {
  return (
    <article className={'pcard' + (arrastrando ? ' drag' : '')} draggable onDragStart={onDragStart}>
      <h3 className="pcard-k">{cliente.nombre}</h3>
      <p className="pcard-sub">{REGIMEN_LABELS[cliente.regimen]}</p>
      <div className="pcard-f">
        <Avatar iniciales={iniciales(cliente.nombre)} size={26} />
        <span className="pcard-t">{cliente.etapaDesde ? hace(cliente.etapaDesde) : '—'}</span>
      </div>
    </article>
  )
}

export function PipelinePage() {
  const { state, dispatch, registrar } = useStore()
  const [arrastrando, setArrastrando] = React.useState<string | null>(null)
  const [sobre, setSobre] = React.useState<EtapaPipeline | null>(null)

  const soltar = (etapa: EtapaPipeline) => {
    setSobre(null)
    const id = arrastrando
    setArrastrando(null)
    if (!id) return
    const c = sel.cliente(state, id)
    if (!c || (c.etapa ?? 'contactado') === etapa) return
    dispatch({ type: 'MOVER_ETAPA', id, etapa })
    registrar(
      etapa === 'convertido'
        ? `convirtió a ${c.nombre} en cliente.`
        : `movió a ${c.nombre} a ${ETAPAS.find(e => e.id === etapa)?.label.toLowerCase()}.`,
      'prospecto',
    )
  }

  // Reparto exhaustivo: quien tenga etapa vive en su columna —sin mirar el
  // estatus, para que "Convertido" no quede vacía tras cerrar—, y un prospecto
  // sin etapa cae en la primera. Así ninguna tarjeta puede quedar fuera del
  // tablero, pase lo que pase con sus datos.
  const deEtapa = (etapa: EtapaPipeline) => state.clientes.filter(c =>
    c.etapa ? c.etapa === etapa : c.estatus === 'prospecto' && etapa === 'contactado')

  const enTablero = state.clientes.filter(c => c.etapa || c.estatus === 'prospecto').length

  return (
    <div>
      <PageHead title="Pipeline de prospectos" sub="Seguimiento visual de oportunidades comerciales" />

      {enTablero === 0 ? (
        <Card><Empty icon="pipeline">Sin prospectos en el pipeline. Da de alta un cliente con estatus «Prospecto».</Empty></Card>
      ) : (
        <div className="kanban">
          {ETAPAS.map(etapa => {
            const items = deEtapa(etapa.id)
            return (
              <div key={etapa.id}
                className={'col' + (sobre === etapa.id ? ' over' : '')}
                onDragOver={e => { e.preventDefault(); setSobre(etapa.id) }}
                onDragLeave={() => setSobre(s => (s === etapa.id ? null : s))}
                onDrop={e => { e.preventDefault(); soltar(etapa.id) }}>
                <div className="col-h">
                  <span className="col-k">{etapa.label}</span>
                  <span className="col-n">{items.length}</span>
                </div>
                <div className="col-body">
                  {items.map(c => (
                    <Tarjeta key={c.id} cliente={c} arrastrando={arrastrando === c.id}
                      onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; setArrastrando(c.id) }} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
