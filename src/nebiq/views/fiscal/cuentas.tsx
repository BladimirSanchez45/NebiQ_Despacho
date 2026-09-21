// ============================================================
//  CATÁLOGO DE CUENTAS — cuentas del cliente ligadas al código agrupador
//  del SAT. Se asignan a los gastos, a mano o con una regla.
// ============================================================
import * as React from 'react'
import type { Cuenta, ExpedienteFiscal } from '../../core/fiscal/types'
import { CATALOGO_SAT, nombreSat } from '../../core/fiscal/catalogo-sat'
import {
  FORMATO_CUENTA, arbolCuentas, descendientes, eliminarCuenta, esAgrupadora, guardarCuenta, nivelCuenta, usosCuenta,
} from '../../core/fiscal/reglas'
import { actualizarExpediente } from '../../core/fiscal/store'
import { uid } from '../../core/store'
import { Badge, Btn, Card, Confirm, Empty, Field, IconBtn, Input, Modal, Select } from '../../core/ui'
import { Icon } from '../../core/icons'

/** Sangría para las opciones de un <select>, que no admite CSS. */
const sangria = (n: number) => '\u00a0\u00a0\u00a0'.repeat(n)

/** Selector de cuenta para asignar a un gasto: las agrupadoras no se pueden elegir. */
export function CuentaSelect({ cuentas, value, onChange }: {
  cuentas: Cuenta[]
  value: string
  onChange: (id: string) => void
}) {
  return (
    <Select value={value} onChange={e => onChange(e.target.value)} className="w-full">
      <option value="">Sin cuenta</option>
      {arbolCuentas(cuentas).map(c => {
        const grupo = esAgrupadora(cuentas, c.id)
        return (
          <option key={c.id} value={c.id} disabled={grupo}>
            {sangria(nivelCuenta(cuentas, c))}{c.numero} · {c.nombre}{grupo ? ' (agrupadora)' : ''}
          </option>
        )
      })}
    </Select>
  )
}

/** Alta y edición. `onGuardada` recibe la cuenta, para que quien la abrió
 *  (el modal de clasificar, una regla) la deje seleccionada. */
export function CuentaForm({ exp, cuenta, onClose, onGuardada }: {
  exp: ExpedienteFiscal
  cuenta?: Cuenta
  onClose: () => void
  onGuardada?: (c: Cuenta) => void
}) {
  const [c, setC] = React.useState<Cuenta>(() => cuenta ?? { id: '', numero: '', nombre: '', codigoSat: '601.84' })
  const [error, setError] = React.useState('')
  const set = (k: keyof Cuenta, v: string) => { setC(s => ({ ...s, [k]: v })); setError('') }
  // No se puede colgar de sí misma ni de una de sus hijas.
  const bloqueadas = cuenta ? new Set([cuenta.id, ...descendientes(exp.cuentas, cuenta.id)]) : new Set<string>()

  const guardar = () => {
    const final: Cuenta = { ...c, id: c.id || uid('cta'), numero: c.numero.trim(), nombre: c.nombre.trim(), padreId: c.padreId || undefined }
    const r = guardarCuenta(exp, final)
    if (typeof r === 'string') { setError(r); return }
    actualizarExpediente(exp.clienteId, e => {
      const x = guardarCuenta(e, final)
      return typeof x === 'string' ? e : x
    })
    onGuardada?.(final)
    onClose()
  }

  return (
    <Modal title={cuenta ? 'Editar cuenta' : 'Nueva cuenta'} width={560} onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" disabled={!FORMATO_CUENTA.test(c.numero.trim()) || !c.nombre.trim()} onClick={guardar}>Guardar</Btn>
      </>}>
      {error && <div className="aviso aviso-danger"><Icon name="alerta" size={16} />{error}</div>}
      <div className="form-grid">
        <Field label="Número (XXX-XX-XXX)">
          <Input value={c.numero} autoFocus placeholder="601-49-001" maxLength={10}
            onChange={e => set('numero', e.target.value.replace(/[^\d-]/g, ''))} />
        </Field>
        <Field label="Nombre">
          <Input value={c.nombre} placeholder="Casetas" onChange={e => set('nombre', e.target.value)} />
        </Field>
        <Field label="Subcuenta de" span={2}>
          <Select value={c.padreId ?? ''} onChange={e => set('padreId', e.target.value)} className="w-full">
            <option value="">Ninguna (nivel superior)</option>
            {arbolCuentas(exp.cuentas).filter(x => !bloqueadas.has(x.id)).map(x => (
              <option key={x.id} value={x.id}>{sangria(nivelCuenta(exp.cuentas, x))}{x.numero} · {x.nombre}</option>
            ))}
          </Select>
        </Field>
        <Field label="Código agrupador SAT" span={2}>
          <Select value={c.codigoSat} onChange={e => set('codigoSat', e.target.value)} className="w-full">
            {CATALOGO_SAT.map(s => (
              <option key={s.codigo} value={s.codigo}>{sangria(s.nivel - 1)}{s.codigo} · {s.nombre}</option>
            ))}
          </Select>
        </Field>
      </div>
      <p className="text-[12.5px] text-tx-3 mt-3">
        La jerarquía la define «Subcuenta de», no el número. Una cuenta con subcuentas es agrupadora:
        no se le asignan CFDI directamente.
      </p>
    </Modal>
  )
}

export function CuentasTab({ exp }: { exp: ExpedienteFiscal }) {
  const [form, setForm] = React.useState<Cuenta | 'nueva' | null>(null)
  const [borrar, setBorrar] = React.useState<Cuenta | null>(null)
  const [error, setError] = React.useState('')
  const lista = arbolCuentas(exp.cuentas)

  return (
    <div>
      {error && <div className="aviso aviso-danger"><Icon name="alerta" size={16} />{error}</div>}
      <Card pad={false} title="Catálogo de cuentas"
        right={<Btn variant="primary" icon="mas" onClick={() => setForm('nueva')}>Nueva cuenta</Btn>}>
        <p className="text-[13px] text-tx-2 px-[22px] pb-4">
          Cuentas del cliente ligadas al código agrupador del SAT. Se asignan a los gastos, a mano o con una regla.
        </p>
        <table className="tbl">
          <thead>
            <tr><th>Número</th><th>Nombre</th><th>Código SAT</th><th className="num">CFDI y reglas</th><th className="right">Acción</th></tr>
          </thead>
          <tbody>
            {lista.map(c => {
              const nivel = nivelCuenta(exp.cuentas, c)
              const grupo = esAgrupadora(exp.cuentas, c.id)
              return (
                <tr key={c.id}>
                  <td className="mono" style={{ paddingLeft: 18 + nivel * 22 }}>{nivel > 0 && '↳ '}{c.numero}</td>
                  <td>
                    <span className={grupo ? 'k' : ''}>{c.nombre}</span>
                    {grupo && <span className="ml-2"><Badge>Agrupadora</Badge></span>}
                  </td>
                  <td><span className="mono">{c.codigoSat}</span> <span className="text-tx-2">{nombreSat(c.codigoSat)}</span></td>
                  <td className="num">{usosCuenta(exp, c.id) || '—'}</td>
                  <td className="right">
                    <div className="row-actions">
                      <IconBtn icon="editar" title="Editar cuenta" onClick={() => setForm(c)} />
                      <IconBtn icon="borrar" title="Eliminar cuenta" onClick={() => { setError(''); setBorrar(c) }} />
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {lista.length === 0 && <Empty icon="archivo">Este cliente todavía no tiene cuentas. Crea la primera para asignarla a sus gastos.</Empty>}
      </Card>

      {form && <CuentaForm exp={exp} cuenta={form === 'nueva' ? undefined : form} onClose={() => setForm(null)} />}
      {borrar && (
        <Confirm title="Eliminar cuenta"
          message={<>Se eliminará la cuenta <b>{borrar.numero} · {borrar.nombre}</b>.</>}
          onConfirm={() => {
            const r = eliminarCuenta(exp, borrar.id)
            if (typeof r === 'string') setError(`No se puede eliminar ${borrar.numero}: ${r}`)
            else actualizarExpediente(exp.clienteId, e => { const x = eliminarCuenta(e, borrar.id); return typeof x === 'string' ? e : x })
          }}
          onClose={() => setBorrar(null)} />
      )}
    </div>
  )
}
