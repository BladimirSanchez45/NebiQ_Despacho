// ============================================================
//  DECLARACIONES FISCALES — el puente entre los papeles de trabajo y
//  Vencimientos.
//
//  La `Declaracion` (estado general) es la ÚNICA fuente de la presentación:
//  estatus, acuse, resultado, complementarias y saldos a favor aplicados. El
//  papel de trabajo (expediente) guarda el cálculo; al guardarlo, su resultado
//  se escribe aquí.
//
//  Ciclo de una declaración mensual:
//    sin resultado → por presentar (papel guardado) → presentada (acuse)
//      → complementaria abierta → … → presentada otra vez
//
//  Saldos a favor: no se guardan como entidad. Se DERIVAN: lo que genera una
//  declaración (su resultado vigente antes de saldos, si es a favor) menos lo
//  que otras declaraciones del mismo cliente e impuesto le aplicaron.
// ============================================================
import type { Cliente, Complementaria, Declaracion, ResultadoDeclaracion, TipoDeclaracion } from '../types'
import type { ImpuestoPapel } from './types'

export const TIPO_DECL: Record<ImpuestoPapel, TipoDeclaracion> = { isr: 'isr_mensual', iva: 'iva_mensual' }
export const IMPUESTO_DE: Partial<Record<TipoDeclaracion, ImpuestoPapel>> = { isr_mensual: 'isr', iva_mensual: 'iva' }

/** Las mensuales vencen el día 17 del mes siguiente; si cae en fin de
 *  semana, el siguiente día hábil. Los días festivos no se consideran. */
export const DIA_LIMITE_MENSUAL = 17

const pad = (n: number) => String(n).padStart(2, '0')
const suma = <T>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0)

export function vencimientoMensual(periodo: string): string {
  const [y, m] = periodo.split('-').map(Number)
  const d = new Date(y, m, DIA_LIMITE_MENSUAL)   // mes `m` (base 0) = el siguiente
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Periodo de las declaraciones guardadas antes de que existiera el campo:
 *  el mes anterior al vencimiento (o el año anterior, en la anual). */
export function inferirPeriodo(d: Declaracion): string {
  const [y, m] = d.vence.split('-').map(Number)
  if (d.tipo === 'anual') return String(y - 1)
  const prev = new Date(y, m - 2, 1)
  return `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}`
}

const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** "sep 2026" / "2025" */
export const periodoCorto = (p?: string) => {
  if (!p) return '—'
  const [y, m] = p.split('-')
  return m ? `${MESES_C[Number(m) - 1]} ${y}` : y
}

export const declaracionDe = (decls: Declaracion[], clienteId: string, impuesto: ImpuestoPapel, periodo: string) =>
  decls.find(d => d.clienteId === clienteId && d.tipo === TIPO_DECL[impuesto] && d.periodo === periodo)

/* ============================================================
   VERSIÓN VIGENTE Y ESTADO
   ============================================================ */

/** Complementaria creada y todavía sin presentar. Solo puede haber una. */
export const compAbierta = (d?: Declaracion) => d?.complementarias?.find(c => !c.presentadaEl)

export interface Vigente {
  /** 0 = original; n = complementaria n. */
  numero: number
  resultado?: ResultadoDeclaracion
  presentadaEl?: string
  acuse?: string
}

/** Lo que cuenta hoy: la última complementaria con resultado, o la original. */
export function vigente(d: Declaracion): Vigente {
  const conResultado = (d.complementarias ?? []).filter(c => c.resultado)
  const c = conResultado[conResultado.length - 1]
  if (c) return { numero: c.numero, resultado: c.resultado, presentadaEl: c.presentadaEl, acuse: c.acuse }
  return { numero: 0, resultado: d.resultado, presentadaEl: d.estatus !== 'pendiente' ? d.presentadaEl : undefined, acuse: d.acuse }
}

export type EstadoDecl = 'sin_resultado' | 'por_presentar' | 'presentada' | 'complementaria'

export function estadoDecl(d?: Declaracion): EstadoDecl {
  if (!d) return 'sin_resultado'
  if (compAbierta(d)) return 'complementaria'
  if (d.estatus !== 'pendiente') return 'presentada'
  return d.resultado ? 'por_presentar' : 'sin_resultado'
}

export const ESTADO_DECL_LABELS: Record<EstadoDecl, string> = {
  sin_resultado: 'Sin resultado', por_presentar: 'Por presentar', presentada: 'Presentada', complementaria: 'Complementaria',
}
export const TONO_ESTADO_DECL = { sin_resultado: 'neutral', por_presentar: 'warn', presentada: 'ok', complementaria: 'warn' } as const

export const esAntecedente = (d?: Declaracion) => !!d && vigente(d).resultado?.origen === 'antecedente'

/* ============================================================
   SALDOS A FAVOR
   ============================================================ */

/** Saldo a favor que genera la declaración con su resultado vigente. */
export function saldoGenerado(d: Declaracion) {
  const r = vigente(d).resultado
  return r ? Math.max(0, -r.antesDeSaldo) : 0
}

/** Cuánto del saldo de `origenId` usaron otras declaraciones. */
export const aplicadoDesde = (decls: Declaracion[], origenId: string, exceptoDestinoId?: string) =>
  suma(decls.filter(d => d.id !== exceptoDestinoId), d => suma((d.saldosAplicados ?? []).filter(a => a.origenId === origenId), a => a.monto))

export const saldoDisponible = (decls: Declaracion[], d: Declaracion, exceptoDestinoId?: string) =>
  saldoGenerado(d) - aplicadoDesde(decls, d.id, exceptoDestinoId)

export const saldoAplicadoEn = (d?: Declaracion) => suma(d?.saldosAplicados ?? [], a => a.monto)

export interface SaldoOrigen {
  decl: Declaracion
  /** Máximo que se le puede aplicar a la declaración destino (ya incluye
   *  lo que esta misma tenga aplicado, para poder redistribuirlo). */
  disponible: number
  aplicadoAqui: number
}

/** Saldos a favor de meses ANTERIORES del mismo cliente e impuesto. */
export function saldosParaAplicar(
  decls: Declaracion[], clienteId: string, impuesto: ImpuestoPapel, periodo: string, destino?: Declaracion,
): SaldoOrigen[] {
  return decls
    .filter(d => d.clienteId === clienteId && d.tipo === TIPO_DECL[impuesto] && d.periodo && d.periodo < periodo && d.id !== destino?.id)
    .map(d => ({
      decl: d,
      disponible: saldoDisponible(decls, d, destino?.id),
      aplicadoAqui: destino?.saldosAplicados?.find(a => a.origenId === d.id)?.monto ?? 0,
    }))
    .filter(x => x.disponible > 0 || x.aplicadoAqui > 0)
    .sort((a, b) => (a.decl.periodo ?? '').localeCompare(b.decl.periodo ?? ''))
}

/** Total disponible de un cliente e impuesto (para los indicadores). */
export const saldoTotal = (decls: Declaracion[], clienteId: string, impuesto: ImpuestoPapel) =>
  suma(decls.filter(d => d.clienteId === clienteId && d.tipo === TIPO_DECL[impuesto]), d => Math.max(0, saldoDisponible(decls, d)))

/** Por qué no se puede quitar el resultado de una declaración, o null. Si su
 *  saldo a favor ya se usó en otro mes, quitarlo dejaría esa aplicación sin
 *  origen. */
export function bloqueoPorSaldo(decls: Declaracion[], d?: Declaracion): string | null {
  if (!d) return null
  const usado = aplicadoDesde(decls, d.id)
  if (usado <= 0) return null
  const destinos = decls.filter(x => x.saldosAplicados?.some(a => a.origenId === d.id)).map(x => periodoCorto(x.periodo))
  return `Su saldo a favor ya se aplicó en ${destinos.join(', ')}. Quita esa aplicación primero.`
}

/* ============================================================
   OPERACIONES (devuelven la declaración nueva)
   ============================================================ */

export function nuevaDeclaracion(id: string, cliente: Cliente, impuesto: ImpuestoPapel, periodo: string): Declaracion {
  return {
    id, clienteId: cliente.id, tipo: TIPO_DECL[impuesto], periodo,
    vence: vencimientoMensual(periodo), estatus: 'pendiente', responsableId: cliente.encargadoId,
  }
}

const conComp = (d: Declaracion, fn: (c: Complementaria) => Complementaria): Declaracion => ({
  ...d, complementarias: (d.complementarias ?? []).map(c => (c.presentadaEl ? c : fn(c))),
})

/** Escribe el resultado en la versión abierta: la complementaria, o la original. */
export const conResultado = (d: Declaracion, r: ResultadoDeclaracion | undefined): Declaracion =>
  compAbierta(d) ? conComp(d, c => ({ ...c, resultado: r })) : { ...d, resultado: r }

export const registrarPresentacion = (d: Declaracion, fecha: string, acuse: string): Declaracion =>
  compAbierta(d)
    ? conComp(d, c => ({ ...c, presentadaEl: fecha, acuse }))
    : { ...d, estatus: d.estatus === 'pagada' ? 'pagada' : 'presentada', presentadaEl: fecha, acuse }

export function abrirComplementaria(d: Declaracion): Declaracion {
  const comps = d.complementarias ?? []
  return { ...d, complementarias: [...comps, { numero: (comps[comps.length - 1]?.numero ?? 0) + 1 }] }
}

export const cancelarComplementaria = (d: Declaracion): Declaracion =>
  ({ ...d, complementarias: (d.complementarias ?? []).filter(c => c.presentadaEl) })
