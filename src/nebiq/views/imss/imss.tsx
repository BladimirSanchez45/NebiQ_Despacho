// ============================================================
//  MÓDULO IMSS — altas y bajas de personal por cliente.
//
//  El semáforo de "días sin procesar" solo aplica a las bajas pendientes:
//  una baja capturada tarde ante el IMSS le sigue generando cuotas al cliente.
// ============================================================
import * as React from 'react'
import type { MovimientoImss } from '../../core/types'
import {
  DIAS_IMSS_URGENTE, ESTATUS_IMSS_LABELS,
  fmtFechaCorta, hace, sel, uid, useStore, type Tono,
} from '../../core/store'
import { Badge, Btn, Card, Dot, Empty, Field, IconBtn, Input, Modal, PageHead, Select } from '../../core/ui'

const TONO_ESTATUS: Record<MovimientoImss['estatus'], Tono> = {
  activo: 'ok', baja_pendiente: 'warn', baja_procesada: 'neutral',
}

/* ---------- Alta / baja ---------- */
function MovimientoForm({ modo, onClose }: { modo: 'alta' | 'baja'; onClose: () => void }) {
  const { state, dispatch, registrar } = useStore()
  const clientes = state.clientes.filter(c => c.estatus !== 'prospecto')
  const [m, setM] = React.useState<Omit<MovimientoImss, 'id'>>({
    empleado: '',
    clienteId: clientes[0]?.id ?? '',
    estatus: modo === 'alta' ? 'activo' : 'baja_pendiente',
    fecha: new Date().toISOString().slice(0, 10),
    nss: '',
  })
  const set = (k: keyof typeof m, v: unknown) => setM(s => ({ ...s, [k]: v }))
  const valido = m.empleado.trim().length > 2 && !!m.clienteId && !!m.fecha

  return (
    <Modal title={modo === 'alta' ? 'Registrar alta' : 'Registrar baja'}
      sub={modo === 'alta'
        ? 'El empleado queda activo ante el IMSS.'
        : 'La baja queda pendiente de captura hasta que se procese.'}
      onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" disabled={!valido} onClick={() => {
          const nuevo: MovimientoImss = { ...m, id: uid('i'), empleado: m.empleado.trim() }
          dispatch({ type: 'GUARDAR_IMSS', movimiento: nuevo })
          registrar(
            `registró una ${modo} IMSS de ${nuevo.empleado} para ${sel.clienteNombre(state, nuevo.clienteId)}.`,
            'imss',
          )
          onClose()
        }}>Guardar</Btn>
      </>}>
      <div className="form-grid">
        <Field label="Empleado" span={2}>
          <Input value={m.empleado} onChange={e => set('empleado', e.target.value)} placeholder="Nombre completo" autoFocus />
        </Field>
        <Field label="Cliente">
          <Select value={m.clienteId} onChange={e => set('clienteId', e.target.value)}>
            {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Select>
        </Field>
        <Field label={modo === 'alta' ? 'Fecha de alta' : 'Fecha de baja'}>
          <Input type="date" value={m.fecha} onChange={e => set('fecha', e.target.value)} />
        </Field>
        <Field label="NSS" span={2}>
          <Input value={m.nss ?? ''} onChange={e => set('nss', e.target.value)} placeholder="12-08-95-1234-5" />
        </Field>
      </div>
    </Modal>
  )
}

export function ImssPage() {
  const { state, dispatch, registrar } = useStore()
  const [form, setForm] = React.useState<'alta' | 'baja' | null>(null)

  // Orden de captura, que agrupa por cliente: así el listado se lee como el
  // padrón de personal. La urgencia se ve en la columna "días sin procesar".
  const movimientos = state.imss

  const procesar = (m: MovimientoImss) => {
    dispatch({ type: 'GUARDAR_IMSS', movimiento: { ...m, estatus: 'baja_procesada' } })
    registrar(`procesó la baja IMSS de ${m.empleado} para ${sel.clienteNombre(state, m.clienteId)}.`, 'imss')
  }

  // Historial: los movimientos más recientes, con el tono según su urgencia.
  const historial = [...state.imss]
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .slice(0, 5)
    .map(m => {
      const dias = sel.diasSinProcesar(m)
      const urgente = dias != null && dias >= DIAS_IMSS_URGENTE
      return {
        m,
        tono: (m.estatus === 'baja_pendiente' ? (urgente ? 'danger' : 'warn') : 'ok') as Tono,
        texto: m.estatus === 'activo'
          ? `Alta de ${m.empleado} procesada para ${sel.clienteNombre(state, m.clienteId)}.`
          : m.estatus === 'baja_procesada'
            ? `Baja de ${m.empleado} procesada para ${sel.clienteNombre(state, m.clienteId)}.`
            : urgente
              ? `Baja de ${m.empleado} próxima a exceder el plazo legal.`
              : `Baja de ${m.empleado} pendiente de captura ante IMSS.`,
      }
    })

  return (
    <div>
      <PageHead title="Módulo IMSS — Altas y Bajas" sub="Movimientos de personal por cliente"
        right={<>
          <Btn icon="mas" onClick={() => setForm('alta')}>Registrar alta</Btn>
          <Btn variant="primary" icon="mas" onClick={() => setForm('baja')}>Registrar baja</Btn>
        </>} />

      <Card pad={false}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Empleado</th><th>Cliente</th><th>Estatus</th>
              <th>Fecha relevante</th><th>Días sin procesar</th><th className="right">Acción</th>
            </tr>
          </thead>
          <tbody>
            {movimientos.map(m => {
              const dias = sel.diasSinProcesar(m)
              const urgente = dias != null && dias >= DIAS_IMSS_URGENTE
              return (
                <tr key={m.id}>
                  <td className="k">{m.empleado}</td>
                  <td>{sel.clienteNombre(state, m.clienteId)}</td>
                  <td><Badge tono={TONO_ESTATUS[m.estatus]}>{ESTATUS_IMSS_LABELS[m.estatus]}</Badge></td>
                  <td className="text-tx-2">{fmtFechaCorta(m.fecha)}</td>
                  <td>
                    {dias == null ? <span className="text-tx-3">—</span> : (
                      <Badge tono={urgente ? 'danger' : 'warn'}>
                        {dias} {dias === 1 ? 'día' : 'días'}{urgente ? ' — urgente' : ''}
                      </Badge>
                    )}
                  </td>
                  <td className="right">
                    <div className="row-actions">
                      {m.estatus === 'baja_pendiente' && (
                        <Btn variant="soft" icon="check" className="!h-9 !px-3" onClick={() => procesar(m)}>Procesada</Btn>
                      )}
                      <IconBtn icon="borrar" title="Eliminar movimiento"
                        onClick={() => dispatch({ type: 'ELIMINAR_IMSS', id: m.id })} />
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {movimientos.length === 0 && <Empty icon="imss">Sin movimientos de personal registrados</Empty>}
      </Card>

      <div className="mt-4">
        <Card title="Historial reciente de movimientos">
          {historial.length === 0 ? <Empty>Sin movimientos</Empty> : historial.map(h => (
            <div key={h.m.id} className="list-row">
              <Dot tono={h.tono} />
              <span className="flex-1 min-w-0 text-[13.8px]">{h.texto}</span>
              <span className="text-[12.5px] text-tx-3 shrink-0">{hace(h.m.fecha)}</span>
            </div>
          ))}
        </Card>
      </div>

      {form && <MovimientoForm modo={form} onClose={() => setForm(null)} />}
    </div>
  )
}
