// ============================================================
//  PAPELES DE TRABAJO — ISR e IVA RESICO de personas físicas, mensuales.
//
//  Los dos impuestos son de FLUJO DE EFECTIVO: cuenta lo cobrado y lo pagado
//  en el mes, no lo facturado. De ahí salen tres fuentes por impuesto:
//
//    · Facturas PUE del mes: se tratan como cobradas/pagadas al emitirse.
//    · Complementos de pago del mes: cada <DoctoRelacionado> es un cobro de
//      una factura PPD. Se usan los impuestos del propio documento (Pagos 2.0)
//      y, si no los trae (Pagos 1.0), la proporción de la factura.
//    · Notas de crédito (tipo E) del mes: restan.
//
//  Todo se lleva a pesos con el tipo de cambio del comprobante (o, en los
//  cobros, con el del pago y la equivalencia del documento). Las cifras del
//  formulario del SAT van en pesos enteros: se redondean al final de cada
//  rubro, no factura por factura.
//
//  Qué quedó distinto respecto al CFDI Analyzer original, a propósito:
//    · El IVA retenido de un cobro se toma del documento O del pago, nunca de
//      los dos (en Pagos 2.0 el del pago es la suma de los documentos).
//    · El IVA acreditable de facturas PPD también exige que el gasto esté
//      clasificado como deducible, igual que en las PUE.
//    · Los ingresos clasificados «no acumulable» no entran al ISR.
//    · Moneda extranjera convertida a pesos.
//
//  La tarifa y los criterios son constantes con nombre: confírmalos contra la
//  LISR (art. 113-E) y la LIVA vigentes antes de presentar.
// ============================================================
import type {
  AjustePapel, CalculoIsr, CalculoIva, Cfdi, DoctoPago, ExpedienteFiscal, FilaPapel, ImpuestoCfdi, PagoCfdi,
  RubroPapel,
} from './types'
import { aMxn, contraparte } from './format'

/** Tarifa mensual del art. 113-E LISR. `hasta` es el límite superior de
 *  ingresos del mes, en pesos. */
export const TARIFA_RESICO_PF = [
  { hasta: 25_000, tasa: 0.01 },
  { hasta: 50_000, tasa: 0.011 },
  { hasta: 83_333.33, tasa: 0.015 },
  { hasta: 208_333.33, tasa: 0.02 },
  { hasta: 3_500_000, tasa: 0.025 },
]
/** Tope anual de ingresos para tributar en RESICO. */
export const TOPE_ANUAL_RESICO = 3_500_000

export const tasaResico = (ingresos: number) =>
  (TARIFA_RESICO_PF.find(t => ingresos <= t.hasta) ?? TARIFA_RESICO_PF[TARIFA_RESICO_PF.length - 1]).tasa

export const clavePeriodo = (anio: number, mes: number) => `${anio}-${String(mes).padStart(2, '0')}`

const pesos = (n: number) => Math.round(n)
const suma = <T>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0)
const cerca = (a: number | undefined, b: number) => a != null && Math.abs(a - b) < 0.0001

/* ============================================================
   DESGLOSE DE UNA FACTURA O DE UN COBRO
   ============================================================ */

/** Montos de una operación separados por tratamiento de IVA, en la moneda
 *  de origen. `neto` es la base para ISR (sin IVA). */
export interface Desglose {
  neto: number
  base16: number; iva16: number
  base8: number; iva8: number
  base0: number
  exento: number
  noObjeto: number
  retIsr: number
  retIva: number
}
const cero = (): Desglose => ({ neto: 0, base16: 0, iva16: 0, base8: 0, iva8: 0, base0: 0, exento: 0, noObjeto: 0, retIsr: 0, retIva: 0 })
const escalar = (d: Desglose, k: number): Desglose =>
  Object.fromEntries(Object.entries(d).map(([c, v]) => [c, v * k])) as unknown as Desglose

/** Acomoda traslados de IVA y retenciones. Devuelve si hubo un 0% sin base
 *  (CFDI 3.3 a nivel comprobante), para asignarle el remanente. */
function acomodar(d: Desglose, traslados: ImpuestoCfdi[], retenciones: ImpuestoCfdi[]) {
  let ceroSinBase = false
  for (const t of traslados) {
    if (t.impuesto !== '002') continue
    if (t.tipoFactor === 'Exento') d.exento += t.base ?? 0
    else if (cerca(t.tasa, 0.16)) { d.iva16 += t.importe; d.base16 += t.base ?? t.importe / 0.16 }
    else if (cerca(t.tasa, 0.08)) { d.iva8 += t.importe; d.base8 += t.base ?? t.importe / 0.08 }
    else if (cerca(t.tasa, 0)) { if (t.base == null) ceroSinBase = true; d.base0 += t.base ?? 0 }
  }
  d.retIsr += suma(retenciones.filter(r => r.impuesto === '001'), r => r.importe)
  d.retIva += suma(retenciones.filter(r => r.impuesto === '002'), r => r.importe)
  return ceroSinBase
}

/** Desglose de una factura completa, en su moneda. */
export function desgloseFactura(c: Cfdi): Desglose {
  const d = cero()
  d.neto = Math.max(0, c.subtotal - c.descuento)
  const ceroSinBase = acomodar(d, c.traslados, c.retenciones)
  // Conceptos «no objeto de impuesto» (ObjetoImp 01, CFDI 4.0).
  const objetos = c.conceptos.map(q => q.ObjetoImp)
  d.noObjeto = suma(c.conceptos.filter(q => q.ObjetoImp === '01'), q => Number(q.Importe || 0) - Number(q.Descuento || 0))
  // Lo que no quedó explicado por los impuestos (típico de CFDI 3.3 o de
  // conceptos exentos sin traslado) se asigna al tratamiento más probable.
  const resto = d.neto - (d.base16 + d.base8 + d.base0 + d.exento + d.noObjeto)
  if (resto > 0.5) {
    if (ceroSinBase) d.base0 += resto
    else if (objetos.length && objetos.every(o => o === '01')) d.noObjeto += resto
    else d.exento += resto
  }
  return d
}

/** Desglose de lo cobrado de un documento en un pago, en la moneda del
 *  documento. `estimado` = se prorrateó con la factura porque el complemento
 *  no traía los impuestos del documento. */
function desgloseCobro(doc: DoctoPago, factura?: Cfdi): { d: Desglose; estimado: boolean; sinFactura: boolean } {
  if (doc.traslados.length || doc.retenciones.length) {
    const d = cero()
    acomodar(d, doc.traslados, doc.retenciones)
    d.neto = d.base16 + d.base8 + d.base0 + d.exento
    // Solo IEPS u otro impuesto: su base es la base del cobro.
    if (!d.neto) d.neto = doc.traslados[0]?.base ?? 0
    return { d, estimado: false, sinFactura: !factura }
  }
  if (factura && factura.total > 0) return { d: escalar(desgloseFactura(factura), doc.pagado / factura.total), estimado: true, sinFactura: false }
  // Sin impuestos en el documento y sin la factura: lo pagado se toma como
  // base sin IVA. Es la mejor aproximación posible, y se avisa.
  const d = cero()
  d.neto = doc.pagado
  d.noObjeto = doc.pagado
  return { d, estimado: true, sinFactura: true }
}

/** Pesos por unidad de la moneda del documento, en un pago. */
function factorCobro(p: PagoCfdi, doc: DoctoPago, factura?: Cfdi) {
  const moneda = doc.moneda ?? p.moneda
  if (moneda === 'MXN') return 1
  // Equivalencia = unidades de la moneda del documento por unidad de la del pago.
  if (doc.equivalencia) return p.tipoCambio / doc.equivalencia
  if (moneda === p.moneda) return p.tipoCambio
  return factura?.tipoCambio ?? 1
}

/* ============================================================
   COBROS DEL MES
   ============================================================ */

interface Cobro {
  pago: Cfdi
  p: PagoCfdi
  doc: DoctoPago
  factura?: Cfdi
  /** Pesos por unidad de la moneda del documento. */
  factor: number
}

/** Cada documento pagado en el mes, del lado indicado. */
function cobros(exp: ExpedienteFiscal, origen: Cfdi['origen'], periodo: string): Cobro[] {
  const facturas = new Map(exp.cfdi.filter(c => c.origen === origen && c.tipo === 'I').map(c => [c.uuid, c]))
  const out: Cobro[] = []
  for (const pago of exp.cfdi) {
    if (pago.origen !== origen || pago.tipo !== 'P') continue
    for (const p of pago.pagos ?? []) {
      if (p.fecha.slice(0, 7) !== periodo) continue
      for (const doc of p.documentos) {
        const factura = facturas.get(doc.uuid)
        out.push({ pago, p, doc, factura, factor: factorCobro(p, doc, factura) })
      }
    }
  }
  return out
}

/** Retenciones a nivel pago (RetencionesP) de los pagos cuyos documentos no
 *  traen las suyas. En Pagos 2.0 son la suma de las de los documentos: tomar
 *  las dos cuenta la retención doble. */
function retencionesDePago(lista: Cobro[], impuesto: '001' | '002'): FilaPapel[] {
  const out: FilaPapel[] = []
  const vistos = new Set<PagoCfdi>()
  for (const c of lista) {
    if (vistos.has(c.p)) continue
    vistos.add(c.p)
    const docsDelPago = lista.filter(x => x.p === c.p)
    if (docsDelPago.some(x => x.doc.retenciones.some(r => r.impuesto === impuesto))) continue
    const monto = suma(c.p.retenciones.filter(r => r.impuesto === impuesto), r => r.importe) * c.p.tipoCambio
    if (monto > 0) out.push(filaDe(c.pago, monto, c.p.fecha, 'Retención del pago completo'))
  }
  return out
}

/* ============================================================
   RENGLONES Y AJUSTES
   ============================================================ */

function filaDe(c: Cfdi, importe: number, fecha = c.fecha, nota?: string, uuid = c.uuid, nombre?: string): FilaPapel {
  const cp = contraparte(c)
  return { cfdiId: c.id, fecha: fecha.slice(0, 10), uuid, contraparte: nombre ?? (cp.nombre || cp.rfc), importe, nota }
}

function filaCobro(c: Cobro, importe: number, nota?: string): FilaPapel {
  const f = c.factura
  const notas = [nota, !f && 'Factura no cargada'].filter(Boolean).join(' · ') || undefined
  return {
    cfdiId: f?.id ?? c.pago.id,
    fecha: c.p.fecha,
    uuid: c.doc.uuid,
    contraparte: f ? (contraparte(f).nombre || contraparte(f).rfc) : (contraparte(c.pago).nombre || contraparte(c.pago).rfc),
    importe,
    nota: notas,
  }
}

function rubro(filas: FilaPapel[], ajustes: AjustePapel[], clave: string): RubroPapel {
  const f = filas.filter(x => Math.abs(x.importe) >= 0.005)
  const calculado = suma(f, x => x.importe)
  const ajuste = suma(ajustes.filter(a => a.rubro === clave), a => a.monto)
  return { calculado, ajuste, total: Math.max(0, calculado + ajuste), filas: f }
}

const ajustesDe = (exp: ExpedienteFiscal, periodo: string, impuesto: 'isr' | 'iva') =>
  (exp.papeles[periodo]?.ajustes ?? []).filter(a => a.impuesto === impuesto)

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/* ============================================================
   ISR
   ============================================================ */

export function calcularIsr(exp: ExpedienteFiscal, anio: number, mes: number, saldoDisponible = 0): CalculoIsr {
  const periodo = clavePeriodo(anio, mes)
  const aj = ajustesDe(exp, periodo, 'isr')
  const delMes = exp.cfdi.filter(c => c.origen === 'emitido' && c.fecha.slice(0, 7) === periodo)
  const acumulable = (c?: Cfdi) => c?.clasifIngreso !== 'no_acumulable'
  const avisos: string[] = []

  // Sin método de pago se trata como PUE: es lo que dice el SAT para las
  // facturas que no lo declaran.
  const pue = delMes.filter(c => c.tipo === 'I' && c.metodoPago !== 'PPD' && acumulable(c))
  const ppdEmitidos = delMes.filter(c => c.tipo === 'I' && c.metodoPago === 'PPD')
  const egresos = delMes.filter(c => c.tipo === 'E' && acumulable(c))

  const lista = cobros(exp, 'emitido', periodo)
  const filasPpd: FilaPapel[] = []
  const filasRet: FilaPapel[] = pue
    .map(c => filaDe(c, aMxn(c, desgloseFactura(c).retIsr)))
  let estimados = 0, sinFactura = 0, puePagados = 0
  for (const c of lista) {
    if (c.factura && c.factura.metodoPago !== 'PPD') { puePagados++; continue }
    if (!acumulable(c.factura)) continue
    const { d, estimado, sinFactura: sf } = desgloseCobro(c.doc, c.factura)
    if (estimado) estimados++
    if (sf) sinFactura++
    filasPpd.push(filaCobro(c, d.neto * c.factor, estimado ? 'Proporcional al total de la factura' : undefined))
    if (d.retIsr) filasRet.push(filaCobro(c, d.retIsr * c.factor))
  }
  filasRet.push(...retencionesDePago(lista, '001'))

  const r = {
    pue: rubro(pue.map(c => filaDe(c, aMxn(c, desgloseFactura(c).neto))), aj, 'pue'),
    ppd: rubro(filasPpd, aj, 'ppd'),
    egresos: rubro(egresos.map(c => filaDe(c, aMxn(c, Math.max(0, c.subtotal - c.descuento)))), aj, 'egresos'),
    retenciones: rubro(filasRet, aj, 'retenciones'),
    pendientesPpd: rubro(ppdEmitidos.map(c => filaDe(c, aMxn(c, Math.max(0, c.subtotal - c.descuento)))), [], ''),
  }

  const ingresos = pesos(Math.max(0, r.pue.total + r.ppd.total - r.egresos.total))
  const tasa = tasaResico(ingresos)
  const impuesto = pesos(ingresos * tasa)
  const retenido = pesos(r.retenciones.total)
  const antes = impuesto - retenido
  const saldoAplicado = pesos(Math.min(Math.max(0, saldoDisponible), Math.max(0, antes)))

  const pendientes = [...pue, ...egresos, ...lista.map(c => c.factura).filter((f): f is Cfdi => !!f)]
    .filter((c, i, a) => a.indexOf(c) === i && (c.clasifIngreso ?? 'pendiente') === 'pendiente').length
  if (pendientes) avisos.push(pendientes === 1
    ? '1 CFDI de ingreso sin clasificar se tomó como acumulable.'
    : `${pendientes} CFDI de ingreso sin clasificar se tomaron como acumulables.`)
  if (sinFactura) avisos.push(`${plural(sinFactura, 'cobro es', 'cobros son')} de facturas que no están en el almacén: carga el XML de la factura para confirmar el monto.`)
  if (estimados - sinFactura > 0) avisos.push(`En ${plural(estimados - sinFactura, 'cobro', 'cobros')} el complemento no traía impuestos por documento: la base se prorrateó con la factura.`)
  if (puePagados) avisos.push(`${plural(puePagados, 'complemento paga', 'complementos pagan')} facturas PUE, que ya se contaron al emitirse: no se sumaron otra vez.`)
  if (ingresos > TARIFA_RESICO_PF[TARIFA_RESICO_PF.length - 1].hasta) avisos.push('Los ingresos del mes rebasan el tope de RESICO.')

  return { periodo, ...r, ingresos, tasa, impuesto, retenido, saldoAplicado, resultado: antes - saldoAplicado, avisos }
}

/* ============================================================
   IVA
   ============================================================ */

export function calcularIva(exp: ExpedienteFiscal, anio: number, mes: number, saldoDisponible = 0): CalculoIva {
  const periodo = clavePeriodo(anio, mes)
  const aj = ajustesDe(exp, periodo, 'iva')
  const avisos: string[] = []
  const delMes = (origen: Cfdi['origen']) => exp.cfdi.filter(c => c.origen === origen && c.fecha.slice(0, 7) === periodo)

  const filas = { g16: [] as FilaPapel[], g8: [] as FilaPapel[], g0: [] as FilaPapel[], ex: [] as FilaPapel[], no: [] as FilaPapel[], cargo: [] as FilaPapel[], ret: [] as FilaPapel[] }
  const ventas = (fila: (importe: number, nota?: string) => FilaPapel, d: Desglose, factor: number, nota?: string) => {
    const add = (lista: FilaPapel[], v: number) => { if (v) lista.push(fila(v * factor, nota)) }
    add(filas.g16, d.base16); add(filas.g8, d.base8); add(filas.g0, d.base0)
    add(filas.ex, d.exento); add(filas.no, d.noObjeto)
    add(filas.cargo, d.iva16 + d.iva8); add(filas.ret, d.retIva)
  }

  // Actividades: TODAS las ventas cobradas, sin importar si son acumulables
  // para ISR: el IVA se causa por el acto, no por la clasificación del ingreso.
  const emitidos = delMes('emitido')
  for (const c of emitidos.filter(c => c.tipo === 'I' && c.metodoPago !== 'PPD'))
    ventas((v, n) => filaDe(c, v, c.fecha, n), desgloseFactura(c), c.tipoCambio)
  const cobrosVentas = cobros(exp, 'emitido', periodo)
  let estimados = 0, sinFactura = 0
  for (const c of cobrosVentas) {
    if (c.factura && c.factura.metodoPago !== 'PPD') continue
    const { d, estimado, sinFactura: sf } = desgloseCobro(c.doc, c.factura)
    if (estimado) estimados++
    if (sf) sinFactura++
    ventas((v, n) => filaCobro(c, v, n), d, c.factor, estimado ? 'Proporcional al total de la factura' : undefined)
  }
  filas.ret.push(...retencionesDePago(cobrosVentas, '002'))

  const ivaDe = (c: Cfdi) => { const d = desgloseFactura(c); return aMxn(c, d.iva16 + d.iva8) }
  const devVentas = emitidos.filter(c => c.tipo === 'E').map(c => filaDe(c, ivaDe(c)))

  // Acreditable: solo lo que el gasto clasificado como deducible trae de IVA.
  const recibidos = delMes('recibido')
  const deducible = (c?: Cfdi) => c?.clasifGasto === 'deducible'
  const acreditable = recibidos.filter(c => c.tipo === 'I' && c.metodoPago !== 'PPD' && deducible(c)).map(c => filaDe(c, ivaDe(c)))
  let pagosSinFactura = 0
  const cobrosGastos = cobros(exp, 'recibido', periodo)
  for (const c of cobrosGastos) {
    if (!c.factura) { pagosSinFactura++; continue }
    if (c.factura.metodoPago !== 'PPD' || !deducible(c.factura)) continue
    const { d, estimado } = desgloseCobro(c.doc, c.factura)
    const iva = (d.iva16 + d.iva8) * c.factor
    if (iva) acreditable.push(filaCobro(c, iva, estimado ? 'Proporcional al total de la factura' : undefined))
  }
  const devGastos = recibidos.filter(c => c.tipo === 'E' && deducible(c)).map(c => filaDe(c, ivaDe(c)))

  const r = {
    gravado16: rubro(filas.g16, [], ''),
    gravado8: rubro(filas.g8, [], ''),
    gravado0: rubro(filas.g0, [], ''),
    exento: rubro(filas.ex, [], ''),
    noObjeto: rubro(filas.no, [], ''),
    cargo: rubro(filas.cargo, aj, 'cargo'),
    devVentas: rubro(devVentas, aj, 'devVentas'),
    retenido: rubro(filas.ret, aj, 'retenido'),
    acreditable: rubro(acreditable, aj, 'acreditable'),
    devGastos: rubro(devGastos, aj, 'devGastos'),
  }
  const antes = pesos(r.cargo.total) - pesos(r.devVentas.total) - pesos(r.retenido.total)
    - pesos(r.acreditable.total) + pesos(r.devGastos.total)
  const saldoAplicado = pesos(Math.min(Math.max(0, saldoDisponible), Math.max(0, antes)))

  // Los del mes y los de meses anteriores que se pagaron en este mes.
  const gastosPend = new Set([
    ...recibidos.filter(c => c.tipo === 'I' || c.tipo === 'E'),
    ...cobrosGastos.map(c => c.factura).filter((f): f is Cfdi => !!f),
  ].filter(c => (c.clasifGasto ?? 'pendiente') === 'pendiente')).size
  if (gastosPend) avisos.push(`${plural(gastosPend, 'gasto sin clasificar no se acreditó', 'gastos sin clasificar no se acreditaron')}: clasifícalos como deducibles para acreditar su IVA.`)
  if (sinFactura) avisos.push(`${plural(sinFactura, 'cobro es', 'cobros son')} de facturas que no están en el almacén.`)
  if (estimados - sinFactura > 0) avisos.push(`En ${plural(estimados - sinFactura, 'cobro', 'cobros')} el complemento no traía impuestos por documento: se prorrateó con la factura.`)
  if (pagosSinFactura) avisos.push(`${plural(pagosSinFactura, 'pago a proveedor es', 'pagos a proveedores son')} de facturas que no están en el almacén: su IVA no se acreditó.`)

  return { periodo, ...r, saldoAplicado, resultado: antes - saldoAplicado, avisos }
}

/* ============================================================
   OPERACIONES SOBRE EL EXPEDIENTE
   ============================================================ */

const conPeriodo = (exp: ExpedienteFiscal, periodo: string, fn: (p: ExpedienteFiscal['papeles'][string]) => ExpedienteFiscal['papeles'][string]) => ({
  ...exp,
  papeles: { ...exp.papeles, [periodo]: fn(exp.papeles[periodo] ?? { ajustes: [] }) },
})

export const agregarAjuste = (exp: ExpedienteFiscal, periodo: string, ajuste: AjustePapel) =>
  conPeriodo(exp, periodo, p => ({ ...p, ajustes: [...p.ajustes, ajuste] }))

export const quitarAjuste = (exp: ExpedienteFiscal, periodo: string, id: string) =>
  conPeriodo(exp, periodo, p => ({ ...p, ajustes: p.ajustes.filter(a => a.id !== id) }))

export const guardarPapel = (
  exp: ExpedienteFiscal, periodo: string, impuesto: 'isr' | 'iva', calculo: CalculoIsr | CalculoIva, usuarioId?: string, version = 0,
) => conPeriodo(exp, periodo, p => ({ ...p, [impuesto]: { calculo, version, guardadoEn: new Date().toISOString(), guardadoPor: usuarioId } }))

/** Al abrir una complementaria: la versión presentada pasa al historial y el
 *  papel vuelve a borrador (con los mismos ajustes, para partir de ahí). */
export const archivarPapel = (exp: ExpedienteFiscal, periodo: string, impuesto: 'isr' | 'iva') =>
  conPeriodo(exp, periodo, p => {
    const actual = p[impuesto]
    if (!actual) return p
    const { [impuesto]: _, ...resto } = p
    const hist = p.historial ?? {}
    return { ...resto, historial: { ...hist, [impuesto]: [...(hist[impuesto] ?? []), actual] } } as typeof p
  })

/** Al cancelar una complementaria sin presentar: regresa la última versión
 *  presentada. */
export const restaurarPapel = (exp: ExpedienteFiscal, periodo: string, impuesto: 'isr' | 'iva') =>
  conPeriodo(exp, periodo, p => {
    const lista = p.historial?.[impuesto] ?? []
    const ultima = lista[lista.length - 1]
    if (!ultima) return p
    return { ...p, [impuesto]: ultima, historial: { ...p.historial, [impuesto]: lista.slice(0, -1) } } as typeof p
  })

export const eliminarPapel = (exp: ExpedienteFiscal, periodo: string, impuesto: 'isr' | 'iva') =>
  conPeriodo(exp, periodo, p => { const { [impuesto]: _, ...resto } = p; return resto as typeof p })

export const marcarRevisado = (exp: ExpedienteFiscal, periodo: string, impuesto: 'isr' | 'iva', revisorId: string) =>
  conPeriodo(exp, periodo, p => {
    const papel = p[impuesto]
    return papel ? { ...p, [impuesto]: { ...papel, revisadoPor: revisorId, revisadoEn: new Date().toISOString() } } : p
  })
