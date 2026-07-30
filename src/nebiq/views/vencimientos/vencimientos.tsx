// ============================================================
//  VENCIMIENTOS Y DECLARACIONES — IVA, ISR, DIOT y anuales.
//
//  Acciones por fila (el diseño solo mostraba los iconos, así que estas son
//  las que se les asignó):
//    ✓ Presentada  → marca la declaración como presentada (solo pendientes)
//    archivo       → captura o consulta el folio del acuse
//    refrescar     → genera la declaración del siguiente periodo
// ============================================================
import * as React from 'react'
import type { Declaracion, EstatusDeclaracion, TipoDeclaracion } from '../../core/types'
import {
  ESTATUS_DECLARACION_LABELS, TIPO_DECLARACION_LABELS,
  fmtFecha, sel, textoVence, uid, useStore, type Tono,
} from '../../core/store'
import { Badge, Btn, Card, Empty, Field, IconBtn, Input, Modal, PageHead, Seg, Select } from '../../core/ui'

const TONO_ESTATUS: Record<EstatusDeclaracion, Tono> = { pendiente: 'warn', presentada: 'ok', pagada: 'ok' }

/** Mismo día del mes siguiente; las anuales saltan un año. */
function siguientePeriodo(d: Declaracion): string {
  const x = new Date(d.vence + 'T00:00:00')
  if (d.tipo === 'anual') x.setFullYear(x.getFullYear() + 1)
  else x.setMonth(x.getMonth() + 1)
  return x.toISOString().slice(0, 10)
}

/* ---------- Acuse ---------- */
function AcuseModal({ declaracion, onClose }: { declaracion: Declaracion; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const [acuse, setAcuse] = React.useState(declaracion.acuse ?? '')
  return (
    <Modal title="Acuse de la declaración" width={460}
      sub={`${sel.clienteNombre(state, declaracion.clienteId)} · ${TIPO_DECLARACION_LABELS[declaracion.tipo]}`}
      onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" onClick={() => {
          dispatch({ type: 'GUARDAR_DECLARACION', declaracion: { ...declaracion, acuse: acuse.trim() || undefined } })
          onClose()
        }}>Guardar</Btn>
      </>}>
      <Field label="Folio o nombre del acuse">
        <Input value={acuse} onChange={e => setAcuse(e.target.value)} placeholder="ACUSE-ISR-2026-07-0148" autoFocus />
      </Field>
      <p className="text-[12.5px] text-tx-3 mt-3">
        Por ahora se guarda la referencia, no el archivo: el almacenamiento de documentos
        llega cuando se conecte el backend.
      </p>
    </Modal>
  )
}

/* ---------- Alta ---------- */
function DeclaracionForm({ onClose }: { onClose: () => void }) {
  const { state, dispatch, registrar } = useStore()
  const activos = state.clientes.filter(c => c.estatus !== 'prospecto')
  const [d, setD] = React.useState<Omit<Declaracion, 'id'>>({
    clienteId: activos[0]?.id ?? '',
    tipo: 'iva_mensual',
    vence: new Date().toISOString().slice(0, 10),
    estatus: 'pendiente',
    responsableId: sel.equipo(state)[0]?.id ?? '',
  })
  const set = (k: keyof typeof d, v: unknown) => setD(s => ({ ...s, [k]: v }))
  const valido = !!d.clienteId && !!d.responsableId && !!d.vence

  return (
    <Modal title="Nueva declaración" sub="Se agrega al control de vencimientos" onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" disabled={!valido} onClick={() => {
          const nueva: Declaracion = { ...d, id: uid('d') }
          dispatch({ type: 'GUARDAR_DECLARACION', declaracion: nueva })
          registrar(`programó la ${TIPO_DECLARACION_LABELS[nueva.tipo]} de ${sel.clienteNombre(state, nueva.clienteId)}.`, 'declaracion')
          onClose()
        }}>Guardar</Btn>
      </>}>
      <div className="form-grid">
        <Field label="Cliente" span={2}>
          <Select value={d.clienteId} onChange={e => set('clienteId', e.target.value)}>
            {activos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Select>
        </Field>
        <Field label="Tipo">
          <Select value={d.tipo} onChange={e => set('tipo', e.target.value as TipoDeclaracion)}>
            {Object.entries(TIPO_DECLARACION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Vence">
          <Input type="date" value={d.vence} onChange={e => set('vence', e.target.value)} />
        </Field>
        <Field label="Responsable">
          <Select value={d.responsableId} onChange={e => set('responsableId', e.target.value)}>
            {sel.equipo(state).map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </Select>
        </Field>
        <Field label="Estatus">
          <Select value={d.estatus} onChange={e => set('estatus', e.target.value as EstatusDeclaracion)}>
            {Object.entries(ESTATUS_DECLARACION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
      </div>
    </Modal>
  )
}

/* ---------- Calendario ---------- */
function Calendario({ declaraciones }: { declaraciones: Declaracion[] }) {
  const { state } = useStore()
  const [mes, setMes] = React.useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })

  const primero = new Date(mes.getFullYear(), mes.getMonth(), 1)
  const inicio = new Date(primero)
  inicio.setDate(1 - primero.getDay())              // arranca en domingo
  const hoyISO = new Date().toISOString().slice(0, 10)

  const celdas = Array.from({ length: 42 }, (_, i) => {
    const f = new Date(inicio)
    f.setDate(inicio.getDate() + i)
    const iso = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
    return { f, iso, fuera: f.getMonth() !== mes.getMonth(), items: declaraciones.filter(d => d.vence === iso) }
  })
  // Recorta la última semana si quedó completamente fuera del mes.
  const usadas = celdas.slice(0, celdas.slice(35).every(c => c.fuera) ? 35 : 42)

  const nombreMes = mes.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })
  const mover = (n: number) => setMes(m => new Date(m.getFullYear(), m.getMonth() + n, 1))

  return (
    <Card
      title={<span className="capitalize">{nombreMes}</span>}
      right={<div className="flex gap-1.5">
        <IconBtn icon="chevron" className="rotate-90" title="Mes anterior" onClick={() => mover(-1)} />
        <IconBtn icon="chevron" className="-rotate-90" title="Mes siguiente" onClick={() => mover(1)} />
      </div>}>
      <div className="cal-head">
        {['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'].map(d => <div key={d} className="cal-dow">{d}</div>)}
      </div>
      <div className="cal-grid">
        {usadas.map(c => (
          <div key={c.iso} className={'cal-cell' + (c.fuera ? ' out' : '') + (c.iso === hoyISO ? ' today' : '')}>
            <span className="cal-n">{c.f.getDate()}</span>
            {c.items.map(d => {
              const tono = d.estatus === 'pendiente' ? textoVence(d.vence).tono : 'ok'
              return (
                <span key={d.id} className={'cal-tag badge-' + tono}
                  title={`${sel.clienteNombre(state, d.clienteId)} · ${TIPO_DECLARACION_LABELS[d.tipo]}`}>
                  {TIPO_DECLARACION_LABELS[d.tipo]}
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ---------- Vista ---------- */
export function VencimientosPage() {
  const { state, dispatch, registrar } = useStore()
  const [vista, setVista] = React.useState<'lista' | 'calendario'>('lista')
  const [estatus, setEstatus] = React.useState('')
  const [tipo, setTipo] = React.useState('')
  const [acuse, setAcuse] = React.useState<Declaracion | null>(null)
  const [alta, setAlta] = React.useState(false)

  const filtradas = state.declaraciones
    .filter(d => (!estatus || d.estatus === estatus) && (!tipo || d.tipo === tipo))
    .sort((a, b) => a.vence.localeCompare(b.vence))

  const marcarPresentada = (d: Declaracion) => {
    dispatch({ type: 'GUARDAR_DECLARACION', declaracion: { ...d, estatus: 'presentada', presentadaEl: new Date().toISOString() } })
    registrar(`presentó la ${TIPO_DECLARACION_LABELS[d.tipo]} de ${sel.clienteNombre(state, d.clienteId)}.`, 'declaracion')
  }

  const generarSiguiente = (d: Declaracion) => {
    const vence = siguientePeriodo(d)
    // No duplica si ya existe la del siguiente periodo para ese cliente y tipo.
    if (state.declaraciones.some(x => x.clienteId === d.clienteId && x.tipo === d.tipo && x.vence === vence)) return
    dispatch({
      type: 'GUARDAR_DECLARACION',
      declaracion: { id: uid('d'), clienteId: d.clienteId, tipo: d.tipo, vence, estatus: 'pendiente', responsableId: d.responsableId },
    })
    registrar(`programó la ${TIPO_DECLARACION_LABELS[d.tipo]} del siguiente periodo de ${sel.clienteNombre(state, d.clienteId)}.`, 'declaracion')
  }

  return (
    <div>
      <PageHead title="Control de Vencimientos y Declaraciones"
        sub="IVA · ISR · DIOT · Declaraciones anuales"
        right={<>
          <Btn variant="primary" icon="mas" onClick={() => setAlta(true)}>Nueva declaración</Btn>
          <Seg value={vista} onChange={setVista}
            options={[{ value: 'lista', label: 'Lista' }, { value: 'calendario', label: 'Calendario' }]} />
        </>} />

      <div className="filters">
        <Select value={estatus} onChange={e => setEstatus(e.target.value)}>
          <option value="">Todos los estatus</option>
          {Object.entries(ESTATUS_DECLARACION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select value={tipo} onChange={e => setTipo(e.target.value)}>
          <option value="">Todos los tipos</option>
          {Object.entries(TIPO_DECLARACION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>

      {vista === 'calendario' ? <Calendario declaraciones={filtradas} /> : (
        <Card pad={false}>
          <table className="tbl">
            <thead>
              <tr>
                <th>Cliente</th><th>Tipo</th><th>Vencimiento</th>
                <th>Estatus</th><th>Responsable</th><th className="right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map(d => (
                <tr key={d.id}>
                  <td className="k">{sel.clienteNombre(state, d.clienteId)}</td>
                  <td>{TIPO_DECLARACION_LABELS[d.tipo]}</td>
                  <td className="text-tx-2">{fmtFecha(d.vence)}</td>
                  <td><Badge tono={TONO_ESTATUS[d.estatus]}>{ESTATUS_DECLARACION_LABELS[d.estatus]}</Badge></td>
                  <td>{sel.miembroNombre(state, d.responsableId)}</td>
                  <td className="right">
                    <div className="row-actions">
                      {d.estatus === 'pendiente' && (
                        <Btn variant="soft" icon="check" className="!h-9 !px-3" onClick={() => marcarPresentada(d)}>Presentada</Btn>
                      )}
                      <IconBtn icon="archivo" title={d.acuse ? `Acuse: ${d.acuse}` : 'Capturar acuse'} onClick={() => setAcuse(d)} />
                      <IconBtn icon="refrescar" variant="primary" title="Generar la del siguiente periodo"
                        onClick={() => generarSiguiente(d)} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtradas.length === 0 && <Empty icon="calendario">Ninguna declaración coincide con los filtros</Empty>}
        </Card>
      )}

      {acuse && <AcuseModal declaracion={acuse} onClose={() => setAcuse(null)} />}
      {alta && <DeclaracionForm onClose={() => setAlta(false)} />}
    </div>
  )
}
