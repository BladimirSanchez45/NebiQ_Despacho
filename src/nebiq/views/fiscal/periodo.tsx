// ============================================================
//  SELECTOR DE PERIODO — ejercicio + mes, o un rango libre.
//  Es uno solo para todo el módulo: cambiar de pestaña no pierde el periodo.
// ============================================================
import { Field, Input, Select } from '../../core/ui'
import { MESES_LARGOS, type Periodo } from '../../core/fiscal/format'

/** Valor del select de mes: 0 = todo el año, 1–12, o "custom". */
const PERSONALIZADO = 'custom'

export function PeriodoPicker({ value, onChange, anios, permitirRango = true }: {
  value: Periodo
  onChange: (p: Periodo) => void
  anios: number[]
  permitirRango?: boolean
}) {
  const mes = value.personalizado ? PERSONALIZADO : String(value.mes)
  return (
    <>
      {!value.personalizado && (
        <Field label="Ejercicio">
          <Select value={value.anio} onChange={e => onChange({ ...value, anio: Number(e.target.value) })}>
            {anios.map(a => <option key={a} value={a}>{a}</option>)}
          </Select>
        </Field>
      )}
      <Field label="Periodo">
        <Select value={mes} onChange={e => {
          const v = e.target.value
          if (v === PERSONALIZADO) onChange({ ...value, personalizado: true })
          else onChange({ anio: value.anio, mes: Number(v) })
        }}>
          <option value="0">Todo el ejercicio</option>
          {MESES_LARGOS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          {permitirRango && <option value={PERSONALIZADO}>Rango personalizado</option>}
        </Select>
      </Field>
      {value.personalizado && (
        <>
          <Field label="Desde">
            <Input type="date" value={value.desde ?? ''} onChange={e => onChange({ ...value, desde: e.target.value })} />
          </Field>
          <Field label="Hasta">
            <Input type="date" value={value.hasta ?? ''} onChange={e => onChange({ ...value, hasta: e.target.value })} />
          </Field>
        </>
      )}
    </>
  )
}
