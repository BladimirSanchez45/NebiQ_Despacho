// ============================================================
//  MODALES COMPARTIDOS de declaraciones:
//    · PresentacionModal — fecha y número de operación del acuse.
//    · SaldosModal       — qué saldos a favor de meses anteriores se aplican.
// ============================================================
import * as React from 'react'
import type { AplicacionSaldo } from '../../core/types'
import { periodoCorto, type SaldoOrigen } from '../../core/fiscal/declaraciones'
import { pesosMx } from '../../core/fiscal/format'
import { Btn, Empty, Field, Input, Modal } from '../../core/ui'

const hoyIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function PresentacionModal({ titulo, sub, fecha, acuse, onGuardar, onClose }: {
  titulo: string
  sub?: string
  fecha?: string
  acuse?: string
  onGuardar: (fecha: string, acuse: string) => void
  onClose: () => void
}) {
  const [f, setF] = React.useState((fecha ?? '').slice(0, 10) || hoyIso())
  const [a, setA] = React.useState(acuse ?? '')
  const valido = /^\d{4}-\d{2}-\d{2}$/.test(f) && a.trim().length > 0
  return (
    <Modal title={titulo} sub={sub} width={480} onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" disabled={!valido} onClick={() => { onGuardar(f, a.trim()); onClose() }}>Guardar acuse</Btn>
      </>}>
      <div className="form-grid">
        <Field label="Fecha de presentación">
          <Input type="date" value={f} max={hoyIso()} onChange={e => setF(e.target.value)} />
        </Field>
        <Field label="Número de operación">
          <Input value={a} autoFocus inputMode="numeric" placeholder="260917001234" onChange={e => setA(e.target.value)} />
        </Field>
      </div>
      <p className="text-[12.5px] text-tx-3 mt-3">Con el acuse la declaración queda como presentada.</p>
    </Modal>
  )
}

/** Distribuye saldos a favor entre los meses que los generaron. `maximo` es
 *  lo que se puede cubrir (el impuesto a cargo antes de saldos). */
export function SaldosModal({ opciones, maximo, onGuardar, onClose }: {
  opciones: SaldoOrigen[]
  maximo: number
  onGuardar: (apps: AplicacionSaldo[]) => void
  onClose: () => void
}) {
  // Propuesta inicial: lo que ya estaba aplicado o, si no había nada, los
  // saldos más viejos primero hasta cubrir el máximo.
  const [montos, setMontos] = React.useState<Record<string, string>>(() => {
    const yaHay = opciones.some(o => o.aplicadoAqui > 0)
    let resta = maximo
    return Object.fromEntries(opciones.map(o => {
      const v = yaHay ? o.aplicadoAqui : Math.max(0, Math.min(resta, o.disponible))
      resta -= v
      return [o.decl.id, v ? String(v) : '']
    }))
  })
  const total = opciones.reduce((a, o) => a + (Number(montos[o.decl.id]) || 0), 0)
  const excedido = opciones.find(o => (Number(montos[o.decl.id]) || 0) > o.disponible)
  const error = excedido ? `El saldo de ${periodoCorto(excedido.decl.periodo)} solo tiene ${pesosMx(excedido.disponible)} disponibles.`
    : total > maximo ? `No puedes aplicar más de ${pesosMx(maximo)}, que es el impuesto a cargo.` : ''

  return (
    <Modal title="Aplicar saldo a favor" width={560} onClose={onClose}
      sub={`Impuesto a cargo antes de saldos: ${pesosMx(maximo)}`}
      footer={<>
        <span className="mr-auto text-[13px] text-tx-1">Total a aplicar: <b>{pesosMx(total)}</b></span>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" disabled={!!error}
          onClick={() => {
            onGuardar(opciones.map(o => ({ origenId: o.decl.id, monto: Math.round(Number(montos[o.decl.id]) || 0) })).filter(a => a.monto > 0))
            onClose()
          }}>Aplicar</Btn>
      </>}>
      {opciones.length === 0 ? <Empty icon="check">No hay saldos a favor de meses anteriores</Empty> : (
        <div className="mini">
          <table className="tbl">
            <thead><tr><th>Saldo de</th><th className="num">Disponible</th><th className="num">Aplicar</th></tr></thead>
            <tbody>
              {opciones.map(o => (
                <tr key={o.decl.id}>
                  <td className="k capitalize">{periodoCorto(o.decl.periodo)}</td>
                  <td className="num">{pesosMx(o.disponible)}</td>
                  <td className="num" style={{ width: 150 }}>
                    <Input type="number" min="0" step="1" className="text-right" value={montos[o.decl.id] ?? ''}
                      onChange={e => setMontos(m => ({ ...m, [o.decl.id]: e.target.value }))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {error && <p className="text-[12.8px] text-danger mt-3">{error}</p>}
      <p className="text-[12.3px] text-tx-3 mt-3">Solo aparecen saldos de meses anteriores del mismo impuesto.</p>
    </Modal>
  )
}
