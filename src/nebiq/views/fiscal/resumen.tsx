// ============================================================
//  RESUMEN — cifras del periodo a partir de los CFDI cargados.
//
//  Todo en pesos (se aplica el tipo de cambio de cada comprobante) y sin IVA:
//  la base es subtotal menos descuento. Son cifras FACTURADAS; lo cobrado y
//  lo pagado (que es lo que manda para ISR e IVA) sale en los papeles de trabajo.
// ============================================================
import type { Cfdi, ExpedienteFiscal } from '../../core/fiscal/types'
import * as React from 'react'
import { MESES_LARGOS, aMxn, dinero, enPeriodo, ivaTrasladado, periodoLabel, pesosMx, type Periodo } from '../../core/fiscal/format'
import { calcularIsr, calcularIva, clavePeriodo } from '../../core/fiscal/calculo'
import { declaracionDe, esAntecedente, estadoDecl, saldoAplicadoEn, vigente } from '../../core/fiscal/declaraciones'
import type { ImpuestoPapel } from '../../core/fiscal/types'
import { useStore, type Tono } from '../../core/store'
import { Badge, Card, KPI } from '../../core/ui'
import { Icon } from '../../core/icons'

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const neto = (c: Cfdi) => aMxn(c, Math.max(0, c.subtotal - c.descuento))
const suma = (lista: Cfdi[], f: (c: Cfdi) => number) => lista.reduce((a, c) => a + f(c), 0)
const retenido = (c: Cfdi, imp: string) =>
  aMxn(c, c.retenciones.filter(r => r.impuesto === imp).reduce((a, r) => a + r.importe, 0))

function Metrica({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="metric">
      <span>{k}{sub && <span className="text-tx-3"> · {sub}</span>}</span>
      <b>{v}</b>
    </div>
  )
}

interface Celda { v: number | null; etiqueta: string; tono: Tono }

/** Resultado de un impuesto: con signo, a cargo o a favor, y su estado. */
function Resultado({ c }: { c: Celda }) {
  if (c.v == null) return <span className="text-tx-3">—</span>
  return (
    <span className="inline-flex items-center gap-2 justify-end">
      {pesosMx(Math.abs(c.v))}
      <span className="text-[11.5px] text-tx-3 w-[52px] text-left">{c.v < 0 ? 'a favor' : c.v > 0 ? 'a cargo' : ''}</span>
      <span className="w-[112px] text-left"><Badge tono={c.tono}>{c.etiqueta}</Badge></span>
    </span>
  )
}

/** ISR e IVA de cada mes del ejercicio. Manda la declaración (su resultado
 *  vigente, con complementarias y saldos); sin ella, el cálculo en vivo si el
 *  mes tiene CFDI. */
function PapelesDelAnio({ exp, anio }: { exp: ExpedienteFiscal; anio: number }) {
  const { state } = useStore()
  const filas = React.useMemo(() => MESES_LARGOS.map((nombre, i) => {
    const mes = i + 1
    const clave = clavePeriodo(anio, mes)
    const conCfdi = exp.cfdi.some(c => c.fecha.slice(0, 7) === clave || c.pagos?.some(x => x.fecha.slice(0, 7) === clave))
    const celda = (imp: ImpuestoPapel): Celda => {
      const d = declaracionDe(state.declaraciones, exp.clienteId, imp, clave)
      const r = d ? vigente(d).resultado : undefined
      if (d && r) {
        const e = estadoDecl(d)
        return {
          v: r.importe,
          etiqueta: esAntecedente(d) ? 'Antecedente' : e === 'presentada' ? 'Presentada' : e === 'complementaria' ? 'Complementaria' : 'Por presentar',
          tono: e === 'presentada' ? 'ok' : 'warn',
        }
      }
      if (!conCfdi) return { v: null, etiqueta: '', tono: 'neutral' }
      const saldo = saldoAplicadoEn(d)
      const calc = imp === 'isr' ? calcularIsr(exp, anio, mes, saldo) : calcularIva(exp, anio, mes, saldo)
      return { v: calc.resultado, etiqueta: 'Borrador', tono: 'neutral' }
    }
    return { nombre, isr: celda('isr'), iva: celda('iva') }
  }), [exp, anio, state.declaraciones])

  return (
    <Card pad={false} title={`ISR e IVA del ejercicio ${anio}`} className="mb-5">
      <table className="tbl mt-3">
        <thead><tr><th>Mes</th><th className="num">ISR</th><th className="num">IVA</th></tr></thead>
        <tbody>
          {filas.map(f => (
            <tr key={f.nombre}>
              <td className="k">{f.nombre}</td>
              <td className="num"><Resultado c={f.isr} /></td>
              <td className="num"><Resultado c={f.iva} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

export function ResumenTab({ exp, periodo }: { exp: ExpedienteFiscal; periodo: Periodo }) {
  const del = exp.cfdi.filter(c => enPeriodo(c.fecha, periodo))
  const em = del.filter(c => c.origen === 'emitido')
  const re = del.filter(c => c.origen === 'recibido')
  const ingresos = em.filter(c => c.tipo === 'I')
  const notasEm = em.filter(c => c.tipo === 'E')
  const gastos = re.filter(c => c.tipo === 'I')
  const notasRe = re.filter(c => c.tipo === 'E')
  const nomina = em.filter(c => c.tipo === 'N')
  const ppd = ingresos.filter(c => c.metodoPago === 'PPD')
  const extranjera = del.filter(c => c.tipoCambio !== 1).length

  const pendIng = ingresos.filter(c => (c.clasifIngreso ?? 'pendiente') === 'pendiente').length
  const pendGas = gastos.filter(c => (c.clasifGasto ?? 'pendiente') === 'pendiente').length
  const deducibles = gastos.filter(c => c.clasifGasto === 'deducible')

  return (
    <div>
      <div className="kpi-grid">
        <KPI label="CFDI del periodo" value={del.length} icon="factura" foot={`${plural(em.length, 'emitido', 'emitidos')} · ${plural(re.length, 'recibido', 'recibidos')}`} />
        <KPI label="Ingresos facturados" value={dinero(suma(ingresos, neto))} icon="flecha"
          foot={`${plural(ingresos.length, 'factura', 'facturas')} · ${ppd.length} PPD · sin IVA`} />
        <KPI label="Gastos recibidos" value={dinero(suma(gastos, neto))} icon="archivo"
          foot={`${plural(gastos.length, 'factura', 'facturas')} · sin IVA`} />
        <KPI label="Nómina emitida" value={dinero(suma(nomina, c => aMxn(c, c.total)))} icon="clientes"
          foot={plural(nomina.length, 'recibo', 'recibos')} />
      </div>

      {extranjera > 0 && (
        <div className="aviso aviso-warn">
          <Icon name="alerta" size={16} />
          {extranjera} {extranjera === 1 ? 'CFDI está' : 'CFDI están'} en moneda extranjera: las cifras se convirtieron a pesos con el tipo de cambio de cada comprobante.
        </div>
      )}

      <div className="fiscal-grid">
        <Card title="Emitidos" right={<span className="sec-hint">{periodoLabel(periodo)}</span>}>
          <Metrica k="Ingresos facturados" sub={`${ingresos.length}`} v={dinero(suma(ingresos, neto))} />
          <Metrica k="Notas de crédito emitidas" sub={`${notasEm.length}`} v={dinero(suma(notasEm, neto))} />
          <Metrica k="IVA trasladado" v={dinero(suma(ingresos, c => aMxn(c, ivaTrasladado(c))))} />
          <Metrica k="ISR que le retuvieron" v={dinero(suma(ingresos, c => retenido(c, '001')))} />
          <Metrica k="IVA que le retuvieron" v={dinero(suma(ingresos, c => retenido(c, '002')))} />
          <Metrica k="Complementos de pago emitidos" v={String(em.filter(c => c.tipo === 'P').length)} />
        </Card>
        <Card title="Recibidos" right={<span className="sec-hint">{periodoLabel(periodo)}</span>}>
          <Metrica k="Gastos facturados" sub={`${gastos.length}`} v={dinero(suma(gastos, neto))} />
          <Metrica k="Gastos clasificados como deducibles" sub={`${deducibles.length}`} v={dinero(suma(deducibles, neto))} />
          <Metrica k="Notas de crédito recibidas" sub={`${notasRe.length}`} v={dinero(suma(notasRe, neto))} />
          <Metrica k="IVA en gastos" v={dinero(suma(gastos, c => aMxn(c, ivaTrasladado(c))))} />
          <Metrica k="Complementos de pago recibidos" v={String(re.filter(c => c.tipo === 'P').length)} />
        </Card>
      </div>

      <PapelesDelAnio exp={exp} anio={periodo.personalizado ? Number((periodo.desde ?? '').slice(0, 4)) || new Date().getFullYear() : periodo.anio} />

      <Card title="Pendientes de clasificar">
        <Metrica k="Ingresos sin clasificar" v={String(pendIng)} />
        <Metrica k="Gastos sin clasificar" v={String(pendGas)} />
        <p className="text-[12.5px] text-tx-3 mt-3">
          Clasifícalos en las pestañas Ingresos y Gastos, o crea reglas para que se clasifiquen solos.
        </p>
      </Card>
    </div>
  )
}
