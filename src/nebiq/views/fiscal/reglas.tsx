// ============================================================
//  REGLAS DE CLASIFICACIÓN — por módulo (ingresos / gastos).
//
//  Todas las condiciones de una regla se cumplen a la vez (AND), y entre
//  reglas gana la primera de la lista que coincide: el orden ES la prioridad
//  y se cambia con las flechas. Cada cambio vuelve a clasificar al momento los
//  CFDI automáticos; los clasificados a mano no se tocan.
// ============================================================
import * as React from 'react'
import type {
  Cfdi, ClasifGasto, ClasifIngreso, CondicionRegla, Cuenta, ExpedienteFiscal, ModuloRegla, OperadorRegla, Regla,
} from '../../core/fiscal/types'
import {
  CAMPOS_REGLA, OPERADORES, alternarRegla, campoXml, coincidencias, eliminarRegla, etiquetaCampoRegla, guardarRegla,
  moverRegla,
} from '../../core/fiscal/reglas'
import { CLASIF_GASTO_LABELS, CLASIF_INGRESO_LABELS, TONO_CLASIF, contraparte, etiquetaCampo } from '../../core/fiscal/format'
import { actualizarExpediente } from '../../core/fiscal/store'
import { uid } from '../../core/store'
import { Badge, Btn, Card, Confirm, Empty, Field, IconBtn, Input, Modal, Select } from '../../core/ui'
import { Icon } from '../../core/icons'
import { CuentaForm, CuentaSelect } from './cuentas'

export const RESULTADOS: Record<ModuloRegla, Record<string, string>> = {
  ingresos: CLASIF_INGRESO_LABELS,
  gastos: CLASIF_GASTO_LABELS,
}
const MODULO_LABEL: Record<ModuloRegla, string> = { ingresos: 'Ingresos', gastos: 'Gastos' }

/** Borrador de regla a partir de un CFDI: misma contraparte por RFC, que es
 *  más estable que el nombre (los proveedores lo escriben de mil maneras). */
export function reglaDesdeCfdi(c: Cfdi): Regla {
  const cp = contraparte(c)
  const actual = c.origen === 'emitido' ? c.clasifIngreso : c.clasifGasto
  return {
    id: '',
    nombre: cp.nombre || cp.rfc,
    activa: true,
    condiciones: [{ campo: 'rfc_contraparte', operador: 'igual', valor: cp.rfc }],
    resultado: actual && actual !== 'pendiente' ? actual : c.origen === 'emitido' ? 'acumulable' : 'deducible',
    cuentaId: c.origen === 'recibido' ? c.cuentaId : undefined,
  }
}

const describir = (q: CondicionRegla) => `${etiquetaCampoRegla(q.campo)} ${OPERADORES[q.operador]} «${q.valor}»`

export function ReglaForm({ exp, modulo, regla, onClose }: {
  exp: ExpedienteFiscal
  modulo: ModuloRegla
  regla?: Regla
  onClose: () => void
}) {
  const nueva = !regla?.id
  const [r, setR] = React.useState<Regla>(() => regla ?? {
    id: '', nombre: '', activa: true,
    condiciones: [{ campo: 'descripcion', operador: 'contiene', valor: '' }],
    resultado: modulo === 'ingresos' ? 'acumulable' : 'deducible',
  })
  const [crearCuenta, setCrearCuenta] = React.useState(false)
  const set = <K extends keyof Regla>(k: K, v: Regla[K]) => setR(s => ({ ...s, [k]: v }))
  const setCond = (i: number, cambios: Partial<CondicionRegla>) =>
    set('condiciones', r.condiciones.map((q, j) => (j === i ? { ...q, ...cambios } : q)))

  const camposXml = React.useMemo(() => {
    const s = new Set<string>()
    for (const c of exp.cfdi) for (const k of Object.keys(c.campos)) s.add(k)
    return [...s].sort()
  }, [exp.cfdi])

  const completas = r.condiciones.filter(q => q.valor.trim())
  const valida = r.nombre.trim() && completas.length > 0
  const coinciden = completas.length ? coincidencias(exp, modulo, { ...r, condiciones: completas }) : []
  const aMano = coinciden.filter(c => c.modoClasif === 'manual').length

  const guardar = () => {
    const final: Regla = {
      ...r, id: r.id || uid('rg'), nombre: r.nombre.trim(), condiciones: completas,
      cuentaId: modulo === 'gastos' ? r.cuentaId || undefined : undefined,
    }
    actualizarExpediente(exp.clienteId, e => guardarRegla(e, modulo, final).exp)
    onClose()
  }

  return (
    <Modal title={nueva ? `Nueva regla de ${MODULO_LABEL[modulo].toLowerCase()}` : 'Editar regla'} width={760} onClose={onClose}
      sub={modulo === 'ingresos' ? 'Se aplica a los CFDI emitidos' : 'Se aplica a los CFDI recibidos'}
      footer={<>
        <span className="mr-auto text-[12.8px] text-tx-2">
          {completas.length
            ? <>Coincide con <b className="text-tx-0">{coinciden.length}</b> CFDI del almacén{aMano > 0 && <> · {aMano} a mano no cambian</>}</>
            : 'Agrega al menos una condición con valor'}
        </span>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" disabled={!valida} onClick={guardar}>Guardar y aplicar</Btn>
      </>}>
      <Field label="Nombre de la regla">
        <Input value={r.nombre} autoFocus placeholder="Gasolina como deducible" onChange={e => set('nombre', e.target.value)} />
      </Field>

      <div className="sec-head"><h3>Condiciones</h3><span className="sec-hint">se deben cumplir todas</span></div>
      <div className="flex flex-col gap-2">
        {r.condiciones.map((q, i) => {
          const numerico = CAMPOS_REGLA.find(x => x.clave === q.campo)?.numerico
          return (
            <div key={i} className="regla-cond">
              <Select value={q.campo} onChange={e => setCond(i, { campo: e.target.value })}>
                <optgroup label="Campos comunes">
                  {CAMPOS_REGLA.map(x => <option key={x.clave} value={x.clave}>{x.label}</option>)}
                </optgroup>
                {camposXml.length > 0 && (
                  <optgroup label="Cualquier campo del XML">
                    {camposXml.map(k => <option key={k} value={campoXml(k)}>{etiquetaCampo(k)}</option>)}
                  </optgroup>
                )}
              </Select>
              <Select value={q.operador} onChange={e => setCond(i, { operador: e.target.value as OperadorRegla })}>
                {Object.entries(OPERADORES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <Input value={q.valor} placeholder={numerico ? '0.00' : 'Valor'} inputMode={numerico ? 'decimal' : undefined}
                onChange={e => setCond(i, { valor: e.target.value })} />
              <IconBtn icon="cerrar" title="Quitar condición" disabled={r.condiciones.length === 1}
                onClick={() => set('condiciones', r.condiciones.filter((_, j) => j !== i))} />
            </div>
          )
        })}
      </div>
      <Btn icon="mas" className="mt-2.5"
        onClick={() => set('condiciones', [...r.condiciones, { campo: 'descripcion', operador: 'contiene', valor: '' }])}>
        Agregar condición
      </Btn>
      <p className="text-[12.3px] text-tx-3 mt-2.5">
        No distingue mayúsculas ni acentos. En campos con varios valores (una factura con varios conceptos)
        basta con que uno cumpla; con «no contiene» y «no es igual a», ninguno debe cumplir.
      </p>

      <div className="sec-head"><h3>Resultado</h3></div>
      <div className="form-grid">
        <Field label="Clasificación">
          <Select value={r.resultado} onChange={e => set('resultado', e.target.value as ClasifIngreso | ClasifGasto)} className="w-full">
            {Object.entries(RESULTADOS[modulo]).filter(([k]) => k !== 'pendiente').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        {modulo === 'gastos' && (
          <Field label="Cuenta contable">
            <div className="flex gap-2">
              <div className="flex-1 min-w-0"><CuentaSelect cuentas={exp.cuentas} value={r.cuentaId ?? ''} onChange={v => set('cuentaId', v)} /></div>
              <IconBtn icon="mas" title="Crear cuenta" onClick={() => setCrearCuenta(true)} />
            </div>
          </Field>
        )}
      </div>

      {crearCuenta && (
        <CuentaForm exp={exp} onClose={() => setCrearCuenta(false)} onGuardada={(c: Cuenta) => set('cuentaId', c.id)} />
      )}
    </Modal>
  )
}

function ListaReglas({ exp, modulo, onEditar }: { exp: ExpedienteFiscal; modulo: ModuloRegla; onEditar: (r: Regla) => void }) {
  const [borrar, setBorrar] = React.useState<Regla | null>(null)
  const reglas = exp.reglas[modulo]
  const cuenta = (id?: string) => exp.cuentas.find(c => c.id === id)
  const usos = (id: string) => exp.cfdi.filter(c => c.reglaId === id).length
  const cambiar = (fn: (e: ExpedienteFiscal) => { exp: ExpedienteFiscal }) => actualizarExpediente(exp.clienteId, e => fn(e).exp)

  if (!reglas.length) return <Empty icon="archivo">Sin reglas. Crea una aquí o desde un CFDI con «Crear regla».</Empty>
  return (
    <>
      <table className="tbl">
        <thead>
          <tr><th className="num">#</th><th>Regla</th><th>Resultado</th><th className="num">CFDI</th><th>Estado</th><th className="right">Acción</th></tr>
        </thead>
        <tbody>
          {reglas.map((r, i) => (
            <tr key={r.id} className={r.activa ? '' : 'opacity-55'}>
              <td className="num text-tx-3">{i + 1}</td>
              <td className="!whitespace-normal">
                <div className="k">{r.nombre}</div>
                <div className="text-[12.3px] text-tx-2 mt-0.5">{r.condiciones.map(describir).join(' y ')}</div>
              </td>
              <td>
                <Badge tono={TONO_CLASIF[r.resultado]}>{RESULTADOS[modulo][r.resultado]}</Badge>
                {cuenta(r.cuentaId) && <div className="text-[12px] text-tx-2 mt-1">{cuenta(r.cuentaId)!.numero} · {cuenta(r.cuentaId)!.nombre}</div>}
              </td>
              <td className="num">{usos(r.id)}</td>
              <td><Badge tono={r.activa ? 'ok' : 'neutral'}>{r.activa ? 'Activa' : 'Inactiva'}</Badge></td>
              <td className="right">
                <div className="row-actions">
                  <IconBtn icon="chevron" className="rotate-180" title="Subir prioridad" disabled={i === 0}
                    onClick={() => cambiar(e => moverRegla(e, modulo, r.id, -1))} />
                  <IconBtn icon="chevron" title="Bajar prioridad" disabled={i === reglas.length - 1}
                    onClick={() => cambiar(e => moverRegla(e, modulo, r.id, 1))} />
                  <IconBtn icon={r.activa ? 'ojoNo' : 'ojo'} title={r.activa ? 'Desactivar' : 'Activar'}
                    onClick={() => cambiar(e => alternarRegla(e, modulo, r.id))} />
                  <IconBtn icon="editar" title="Editar regla" onClick={() => onEditar(r)} />
                  <IconBtn icon="borrar" title="Eliminar regla" onClick={() => setBorrar(r)} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {borrar && (
        <Confirm title="Eliminar regla"
          message={<>Se eliminará la regla <b>{borrar.nombre}</b>. Los CFDI que clasificaba se vuelven a evaluar con las demás reglas.</>}
          onConfirm={() => cambiar(e => eliminarRegla(e, modulo, borrar.id))}
          onClose={() => setBorrar(null)} />
      )}
    </>
  )
}

export function ReglasTab({ exp }: { exp: ExpedienteFiscal }) {
  const [form, setForm] = React.useState<{ modulo: ModuloRegla; regla?: Regla } | null>(null)
  return (
    <div>
      <div className="aviso aviso-ok">
        <Icon name="check" size={16} />
        Las reglas se aplican solas al guardarlas y a cada XML nuevo que cargues. Gana la primera de la lista
        que coincide; los CFDI que clasificaste a mano no se tocan.
      </div>
      {(['ingresos', 'gastos'] as const).map(m => (
        <Card key={m} pad={false} className="mb-4"
          title={`${MODULO_LABEL[m]} · ${m === 'ingresos' ? 'CFDI emitidos' : 'CFDI recibidos'}`}
          right={<Btn variant="primary" icon="mas" onClick={() => setForm({ modulo: m })}>Nueva regla</Btn>}>
          <div className="pt-3"><ListaReglas exp={exp} modulo={m} onEditar={regla => setForm({ modulo: m, regla })} /></div>
        </Card>
      ))}
      {form && <ReglaForm exp={exp} modulo={form.modulo} regla={form.regla} onClose={() => setForm(null)} />}
    </div>
  )
}
