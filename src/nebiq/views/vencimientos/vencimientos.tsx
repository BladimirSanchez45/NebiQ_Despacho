// ============================================================
//  VENCIMIENTOS Y DECLARACIONES — IVA, ISR, DIOT y anuales.
//
//  Acciones por fila:
//    ✓ Presentada  → marca la declaración como presentada (solo pendientes)
//    archivo       → captura o consulta el folio del acuse
//    editar        → corrige cliente, tipo, fecha, responsable o estatus
//    borrar        → elimina la declaración, con confirmación
//
//  Ninguna acción de fila crea registros: dar de alta es siempre explícito,
//  con el botón «Nueva declaración» del encabezado.
// ============================================================
import * as React from 'react'
import type { Declaracion, EstatusDeclaracion, TipoDeclaracion } from '../../core/types'
import {
  ESTATUS_DECLARACION_LABELS, TIPO_DECLARACION_LABELS,
  fmtFecha, sel, textoVence, uid, useStore, type Tono,
} from '../../core/store'
import { Badge, Btn, Card, Confirm, Empty, Field, IconBtn, Input, Modal, PageHead, Seg, Select } from '../../core/ui'

const TONO_ESTATUS: Record<EstatusDeclaracion, Tono> = { pendiente: 'warn', presentada: 'ok', pagada: 'ok' }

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
/** Alta y edición: sin `declaracion` es una nueva, con ella se corrige la existente. */
function DeclaracionForm({ declaracion, onClose }: { declaracion?: Declaracion; onClose: () => void }) {
  const { state, dispatch, registrar } = useStore()
  const nuevo = !declaracion
  const activos = state.clientes.filter(c => c.estatus !== 'prospecto')
  const [d, setD] = React.useState<Omit<Declaracion, 'id'> & { id?: string }>(() => declaracion ?? {
    clienteId: activos[0]?.id ?? '',
    tipo: 'iva_mensual',
    vence: new Date().toISOString().slice(0, 10),
    estatus: 'pendiente',
    responsableId: sel.equipo(state)[0]?.id ?? '',
  })
  const set = (k: keyof typeof d, v: unknown) => setD(s => ({ ...s, [k]: v }))
  const valido = !!d.clienteId && !!d.responsableId && !!d.vence

  return (
    <Modal
      title={nuevo ? 'Nueva declaración' : 'Editar declaración'}
      sub={nuevo ? 'Se agrega al control de vencimientos' : sel.clienteNombre(state, d.clienteId)}
      onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" disabled={!valido} onClick={() => {
          const final: Declaracion = { ...d, id: d.id ?? uid('d') }
          dispatch({ type: 'GUARDAR_DECLARACION', declaracion: final })
          registrar(
            nuevo
              ? `programó la ${TIPO_DECLARACION_LABELS[final.tipo]} de ${sel.clienteNombre(state, final.clienteId)}.`
              : `corrigió la ${TIPO_DECLARACION_LABELS[final.tipo]} de ${sel.clienteNombre(state, final.clienteId)}.`,
            'declaracion',
          )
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
  const [editar, setEditar] = React.useState<Declaracion | null>(null)
  const [borrar, setBorrar] = React.useState<Declaracion | null>(null)

  const filtradas = state.declaraciones
    .filter(d => (!estatus || d.estatus === estatus) && (!tipo || d.tipo === tipo))
    .sort((a, b) => a.vence.localeCompare(b.vence))

  const marcarPresentada = (d: Declaracion) => {
    dispatch({ type: 'GUARDAR_DECLARACION', declaracion: { ...d, estatus: 'presentada', presentadaEl: new Date().toISOString() } })
    registrar(`presentó la ${TIPO_DECLARACION_LABELS[d.tipo]} de ${sel.clienteNombre(state, d.clienteId)}.`, 'declaracion')
  }

  const eliminar = (d: Declaracion) => {
    dispatch({ type: 'ELIMINAR_DECLARACION', id: d.id })
    registrar(`eliminó la ${TIPO_DECLARACION_LABELS[d.tipo]} de ${sel.clienteNombre(state, d.clienteId)}.`, 'declaracion')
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
                      <IconBtn icon="editar" title="Editar declaración" onClick={() => setEditar(d)} />
                      <IconBtn icon="borrar" title="Eliminar declaración" onClick={() => setBorrar(d)} />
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
      {editar && <DeclaracionForm declaracion={editar} onClose={() => setEditar(null)} />}
      {borrar && (
        <Confirm title="Eliminar declaración"
          message={<>Se eliminará la <b>{TIPO_DECLARACION_LABELS[borrar.tipo]}</b> de <b>{sel.clienteNombre(state, borrar.clienteId)}</b> con vencimiento {fmtFecha(borrar.vence)}. Esto no se puede deshacer.</>}
          onConfirm={() => eliminar(borrar)}
          onClose={() => setBorrar(null)} />
      )}
    </div>
  )
}
