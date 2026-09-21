// ============================================================
//  ETIQUETAS, FORMATO Y SELECTORES del módulo fiscal.
// ============================================================
import type { Tono } from '../store'
import type { Cfdi, ClasifGasto, ClasifIngreso, TipoCfdi } from './types'

export const TIPO_CFDI_LABELS: Record<TipoCfdi, string> = {
  I: 'Ingreso', E: 'Egreso', P: 'Pago', N: 'Nómina', T: 'Traslado',
}

export const CLASIF_INGRESO_LABELS: Record<ClasifIngreso, string> = {
  pendiente: 'Pendiente', acumulable: 'Acumulable', no_acumulable: 'No acumulable',
}
export const CLASIF_GASTO_LABELS: Record<ClasifGasto, string> = {
  pendiente: 'Pendiente', deducible: 'Deducible', no_deducible: 'No deducible', personal: 'Erogación personal',
}
export const TONO_CLASIF: Record<ClasifIngreso | ClasifGasto, Tono> = {
  pendiente: 'warn', acumulable: 'ok', deducible: 'ok',
  no_acumulable: 'neutral', no_deducible: 'danger', personal: 'neutral',
}

export const IMPUESTO_LABELS: Record<string, string> = { '001': 'ISR', '002': 'IVA', '003': 'IEPS' }
export const impuestoLabel = (clave: string) => IMPUESTO_LABELS[clave] ?? clave

export const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

const mxn = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
/** "$12,345.67" */
export const dinero = (n: number) => mxn.format(n || 0)
const mxnEnteros = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })
/** "$12,346": pesos enteros, como se capturan en las declaraciones del SAT. */
export const pesosMx = (n: number) => mxnEnteros.format(Math.round(n || 0))

/** Importe en la moneda del CFDI, con su código si no es peso: "1,200.00 USD". */
export const dineroCfdi = (n: number, moneda: string) =>
  moneda === 'MXN' || moneda === 'XXX'
    ? dinero(n)
    : `${new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)} ${moneda}`

/** "15/07/2026 14:32" a partir de la fecha del XML (hora local, sin zona). */
export const fechaCfdi = (iso: string) => {
  const [f, h = ''] = iso.split('T')
  const [y, m, d] = f.split('-')
  return `${d}/${m}/${y}${h ? ' ' + h.slice(0, 5) : ''}`
}

/** "Comprobante.Emisor.@Rfc" → "Emisor › Rfc" */
export const etiquetaCampo = (ruta: string) =>
  ruta.replace(/^Comprobante\.?/, '').replace(/\.@/g, ' › ').replace(/\./g, ' › ') || 'Comprobante'

/* ---- Montos ---- */

/** Pasa un importe del CFDI a pesos. */
export const aMxn = (c: Pick<Cfdi, 'tipoCambio'>, n: number) => n * (c.tipoCambio || 1)

/** IVA trasladado del comprobante, en su moneda. */
export const ivaTrasladado = (c: Cfdi) =>
  c.traslados.filter(t => t.impuesto === '002').reduce((a, t) => a + t.importe, 0)

/** Contraparte: a quién le facturó o quién le facturó al cliente. */
export const contraparte = (c: Cfdi) =>
  c.origen === 'emitido'
    ? { rfc: c.rfcReceptor, nombre: c.nombreReceptor }
    : { rfc: c.rfcEmisor, nombre: c.nombreEmisor }

export const clasificacion = (c: Cfdi): ClasifIngreso | ClasifGasto =>
  c.origen === 'emitido' ? c.clasifIngreso ?? 'pendiente' : c.clasifGasto ?? 'pendiente'
export const clasificacionLabel = (c: Cfdi) =>
  c.origen === 'emitido'
    ? CLASIF_INGRESO_LABELS[c.clasifIngreso ?? 'pendiente']
    : CLASIF_GASTO_LABELS[c.clasifGasto ?? 'pendiente']

/* ---- Periodos ---- */

/** Selección de periodo compartida por las pestañas del módulo.
 *  `mes` 0 = todo el ejercicio; `desde`/`hasta` solo con `personalizado`. */
export interface Periodo {
  anio: number
  mes: number
  personalizado?: boolean
  desde?: string
  hasta?: string
}

export const periodoActual = (): Periodo => {
  const d = new Date()
  return { anio: d.getFullYear(), mes: d.getMonth() + 1 }
}

export function enPeriodo(fecha: string, p: Periodo) {
  const dia = fecha.slice(0, 10)
  if (p.personalizado) return (!p.desde || dia >= p.desde) && (!p.hasta || dia <= p.hasta)
  if (dia.slice(0, 4) !== String(p.anio)) return false
  return p.mes === 0 || Number(dia.slice(5, 7)) === p.mes
}

export const periodoLabel = (p: Periodo) =>
  p.personalizado
    ? `${p.desde ? fechaCfdi(p.desde) : 'inicio'} – ${p.hasta ? fechaCfdi(p.hasta) : 'hoy'}`
    : p.mes === 0 ? `Ejercicio ${p.anio}` : `${MESES_LARGOS[p.mes - 1]} ${p.anio}`

/** Ejercicios que tienen CFDI, más el actual, del más reciente al más viejo. */
export function aniosDisponibles(cfdi: Cfdi[]) {
  const s = new Set<number>([new Date().getFullYear()])
  for (const c of cfdi) {
    const y = Number(c.fecha.slice(0, 4))
    if (y) s.add(y)
  }
  return [...s].sort((a, b) => b - a)
}
