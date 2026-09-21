// ============================================================
//  VENCIMIENTOS Y DECLARACIONES — IVA, ISR, DIOT y anuales.
//
//  Acciones por fila:
//    ✓ Presentada  → marca la declaración como presentada (solo pendientes)
//    archivo       → captura el acuse: fecha y número de operación
//    papel         → abre el papel de trabajo (ISR e IVA mensuales)
//    editar        → corrige cliente, tipo, periodo, fecha, responsable o estatus
//    borrar        → elimina la declaración, con confirmación
//
//  El resultado de ISR e IVA mensual lo escribe el papel de trabajo de
//  Análisis fiscal al guardarse (ver `core/fiscal/declaraciones.ts`).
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
import {
  IMPUESTO_DE, bloqueoPorSaldo, compAbierta, periodoCorto, registrarPresentacion, vencimientoMensual, vigente,
} from '../../core/fiscal/declaraciones'
import { pesosMx } from '../../core/fiscal/format'
import { useNav } from '../../core/nav'
import { PresentacionModal } from '../fiscal/presentacion'

const TONO_ESTATUS: Record<EstatusDeclaracion, Tono> = { pendiente: 'warn', presentada: 'ok', pagada: 'ok' }

/** "YYYY-MM" del mes anterior: lo que normalmente se declara este mes. */
const mesAnterior = () => {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/* ---------- Acuse ---------- */
function AcuseModal({ declaracion, onClose }: { declaracion: Declaracion; onClose: () => void }) {
  const { state, dispatch, registrar } = useStore()
  const comp = compAbierta(declaracion)
  return (
    <PresentacionModal
      titulo={comp ? `Acuse de la complementaria ${comp.numero}` : 'Acuse de la declaración'}
      sub={`${sel.clienteNombre(state, declaracion.clienteId)} · ${TIPO_DECLARACION_LABELS[declaracion.tipo]} · ${periodoCorto(declaracion.periodo)}`}
      fecha={comp ? undefined : declaracion.presentadaEl}
      acuse={comp ? undefined : declaracion.acuse}
      onGuardar={(fecha, acuse) => {
        dispatch({ type: 'GUARDAR_DECLARACION', declaracion: registrarPresentacion(declaracion, fecha, acuse) })
        registrar(`registró el acuse de la ${TIPO_DECLARACION_LABELS[declaracion.tipo]} de ${sel.clienteNombre(state, declaracion.clienteId)}.`, 'declaracion')
      }}
      onClose={onClose} />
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
    periodo: mesAnterior(),
    vence: vencimientoMensual(mesAnterior()),
    estatus: 'pendiente',
    responsableId: sel.equipo(state)[0]?.id ?? '',
  })
  const set = (k: keyof typeof d, v: unknown) => setD(s => ({ ...s, [k]: v }))
  const anual = d.tipo === 'anual'
  const MENSUAL = /^\d{4}-\d{2}$/
  // En las mensuales el vencimiento sale del periodo (día 17 del mes siguiente).
  const setPeriodo = (p: string) => setD(s => ({ ...s, periodo: p, ...(!anual && MENSUAL.test(p) ? { vence: vencimientoMensual(p) } : {}) }))
  const periodoValido = anual ? /^\d{4}$/.test(d.periodo ?? '') : MENSUAL.test(d.periodo ?? '')
  // Con resultado, la declaración ya está atada a su cliente, tipo y periodo:
  // cambiarlos la separaría de su papel de trabajo.
  const atada = !!declaracion && !!vigente(declaracion).resultado
  const valido = !!d.clienteId && !!d.responsableId && !!d.vence && periodoValido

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
          <Select value={d.clienteId} disabled={atada} onChange={e => set('clienteId', e.target.value)}>
            {activos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Select>
        </Field>
        <Field label="Tipo">
          <Select value={d.tipo} disabled={atada} onChange={e => {
            const tipo = e.target.value as TipoDeclaracion
            const p = tipo === 'anual' ? String(new Date().getFullYear() - 1) : mesAnterior()
            setD(s => ({ ...s, tipo, periodo: p, ...(tipo === 'anual' ? {} : { vence: vencimientoMensual(p) }) }))
          }}>
            {Object.entries(TIPO_DECLARACION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label={anual ? 'Ejercicio' : 'Periodo'}>
          <Input type={anual ? 'number' : 'month'} value={d.periodo ?? ''} disabled={atada}
            onChange={e => setPeriodo(e.target.value)} />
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
  const nav = useNav()
  const [aviso, setAviso] = React.useState('')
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

  const abrirPapel = (d: Declaracion) => {
    const imp = IMPUESTO_DE[d.tipo]
    if (!imp || !d.periodo) return
    const [anio, mes] = d.periodo.split('-').map(Number)
    nav.ir('fiscal', { clienteId: d.clienteId, anio, mes, pestana: imp })
  }

  const pedirBorrar = (d: Declaracion) => {
    const b = bloqueoPorSaldo(state.declaraciones, d)
    if (b) { setAviso(`No se puede eliminar la ${TIPO_DECLARACION_LABELS[d.tipo]} de ${sel.clienteNombre(state, d.clienteId)}: ${b}`); return }
    setAviso('')
    setBorrar(d)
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

      {aviso && <div className="aviso aviso-danger">{aviso}</div>}

      {vista === 'calendario' ? <Calendario declaraciones={filtradas} /> : (
        <Card pad={false}>
          <table className="tbl">
            <thead>
              <tr>
                <th>Cliente</th><th>Tipo</th><th>Periodo</th><th>Vencimiento</th>
                <th>Estatus</th><th className="num">Resultado</th><th>Responsable</th><th className="right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map(d => {
                const v = vigente(d)
                const comp = compAbierta(d)
                return (
                <tr key={d.id}>
                  <td className="k">{sel.clienteNombre(state, d.clienteId)}</td>
                  <td>{TIPO_DECLARACION_LABELS[d.tipo]}</td>
                  <td className="whitespace-nowrap">{periodoCorto(d.periodo)}</td>
                  <td className="text-tx-2">{fmtFecha(d.vence)}</td>
                  <td>
                    <div className="flex items-center gap-1.5">
                      <Badge tono={TONO_ESTATUS[d.estatus]}>{ESTATUS_DECLARACION_LABELS[d.estatus]}</Badge>
                      {comp && <Badge tono="warn">Complementaria {comp.numero}</Badge>}
                    </div>
                  </td>
                  <td className="num">
                    {v.resultado
                      ? <>{pesosMx(Math.abs(v.resultado.importe))} <span className="text-tx-3 text-[12px]">{v.resultado.importe < 0 ? 'a favor' : 'a cargo'}</span></>
                      : <span className="text-tx-3">—</span>}
                  </td>
                  <td>{sel.miembroNombre(state, d.responsableId)}</td>
                  <td className="right">
                    <div className="row-actions">
                      {d.estatus === 'pendiente' && (
                        <Btn variant="soft" icon="check" className="!h-9 !px-3" onClick={() => marcarPresentada(d)}>Presentada</Btn>
                      )}
                      <IconBtn icon="archivo" title={comp ? `Capturar acuse de la complementaria ${comp.numero}` : d.acuse ? `Acuse: ${d.acuse}` : 'Capturar acuse'} onClick={() => setAcuse(d)} />
                      {IMPUESTO_DE[d.tipo] && d.periodo && <IconBtn icon="factura" title="Abrir papel de trabajo" onClick={() => abrirPapel(d)} />}
                      <IconBtn icon="editar" title="Editar declaración" onClick={() => setEditar(d)} />
                      <IconBtn icon="borrar" title="Eliminar declaración" onClick={() => pedirBorrar(d)} />
                    </div>
                  </td>
                </tr>
                )
              })}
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
          message={<>Se eliminará la <b>{TIPO_DECLARACION_LABELS[borrar.tipo]}</b> de <b>{sel.clienteNombre(state, borrar.clienteId)}</b> ({periodoCorto(borrar.periodo)}) con vencimiento {fmtFecha(borrar.vence)}.
            {vigente(borrar).resultado && <> Su resultado y acuse se pierden; el papel de trabajo guardado se conserva en Análisis fiscal.</>} Esto no se puede deshacer.</>}
          onConfirm={() => eliminar(borrar)}
          onClose={() => setBorrar(null)} />
      )}
    </div>
  )
}
