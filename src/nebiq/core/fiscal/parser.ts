// ============================================================
//  PARSER DE CFDI — de XML a `Cfdi`.
//
//  Se parsea UNA vez, al importar: el complemento de pagos, los impuestos y
//  los conceptos quedan ya estructurados y los cálculos de ISR/IVA no vuelven
//  a abrir el XML. Soporta CFDI 3.3 y 4.0, y Pagos 1.0 y 2.0.
//
//  Se trabaja con `localName` para no depender de los prefijos (cfdi:, pago20:,
//  tfd:), que cada proveedor de timbrado declara a su manera.
// ============================================================
import type { Cfdi, DoctoPago, ImpuestoCfdi, OrigenCfdi, PagoCfdi, TipoCfdi } from './types'

const TIPOS: TipoCfdi[] = ['I', 'E', 'P', 'N', 'T']

/** Atributos que pesan mucho y no sirven para filtrar ni para reglas. */
const OMITIR = /@(Sello|SelloCFD|SelloSAT|Certificado|schemaLocation)$/

const num = (v: string | null | undefined) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}
const numOpt = (v: string | null) => (v == null || v === '' ? undefined : num(v))
const attr = (el: Element | null | undefined, n: string) => el?.getAttribute(n) ?? ''
const txt = (el: Element | null | undefined, n: string) => el?.getAttribute(n) || undefined

const hijos = (el: Element | null | undefined, nombre: string) =>
  el ? [...el.children].filter(x => x.localName === nombre) : []
const hijo = (el: Element | null | undefined, nombre: string) => hijos(el, nombre)[0] ?? null
/** Primer descendiente con ese nombre, a cualquier profundidad. */
const buscar = (el: Element, nombre: string) =>
  [...el.getElementsByTagName('*')].find(x => x.localName === nombre) ?? null

/** Traslados o retenciones de un nodo <Impuestos> (o ImpuestosDR / ImpuestosP).
 *  `sufijo` es "" para el comprobante, "DR" para el documento relacionado y
 *  "P" para el pago, que es como el SAT nombra los atributos en cada nivel. */
function impuestos(nodo: Element | null, grupo: 'Traslados' | 'Retenciones', sufijo = ''): ImpuestoCfdi[] {
  const item = grupo === 'Traslados' ? 'Traslado' : 'Retencion'
  return hijos(hijo(nodo, grupo + sufijo), item + sufijo).map(t => ({
    impuesto: attr(t, 'Impuesto' + sufijo),
    tipoFactor: txt(t, 'TipoFactor' + sufijo),
    tasa: numOpt(t.getAttribute('TasaOCuota' + sufijo)),
    base: numOpt(t.getAttribute('Base' + sufijo)),
    importe: num(t.getAttribute('Importe' + sufijo)),
  }))
}

/** Aplana el XML en rutas → valor. Los nodos repetidos llevan índice
 *  ("Concepto[2]") para no pisarse entre sí. */
function aplanar(raiz: Element): Record<string, string> {
  const out: Record<string, string> = {}
  const walk = (el: Element, ruta: string) => {
    for (const a of [...el.attributes]) {
      if (a.name === 'xmlns' || a.name.startsWith('xmlns:')) continue
      const k = `${ruta}.@${a.localName}`
      if (!OMITIR.test(k)) out[k] = a.value
    }
    const kids = [...el.children]
    if (!kids.length) {
      const v = (el.textContent ?? '').trim()
      if (v) out[ruta] = v
      return
    }
    const cuenta: Record<string, number> = {}
    for (const k of kids) cuenta[k.localName] = (cuenta[k.localName] ?? 0) + 1
    const visto: Record<string, number> = {}
    for (const k of kids) {
      visto[k.localName] = (visto[k.localName] ?? 0) + 1
      walk(k, `${ruta}.${k.localName}${cuenta[k.localName] > 1 ? `[${visto[k.localName]}]` : ''}`)
    }
  }
  walk(raiz, raiz.localName)
  return out
}

function pagos(comprobante: Element): PagoCfdi[] {
  const complemento = hijo(comprobante, 'Complemento')
  if (!complemento) return []
  // <Pagos> es hijo directo del complemento tanto en 1.0 como en 2.0.
  const nodo = hijos(complemento, 'Pagos')[0]
  if (!nodo) return []
  return hijos(nodo, 'Pago').map(p => {
    const documentos: DoctoPago[] = hijos(p, 'DoctoRelacionado').map(d => {
      const imp = hijo(d, 'ImpuestosDR')
      return {
        uuid: attr(d, 'IdDocumento').trim().toUpperCase(),
        parcialidad: numOpt(d.getAttribute('NumParcialidad')),
        moneda: txt(d, 'MonedaDR'),
        // 2.0 usa EquivalenciaDR; 1.0 usaba TipoCambioDR con el mismo sentido.
        equivalencia: numOpt(d.getAttribute('EquivalenciaDR') ?? d.getAttribute('TipoCambioDR')),
        saldoAnterior: num(d.getAttribute('ImpSaldoAnt')),
        pagado: num(d.getAttribute('ImpPagado')),
        saldoInsoluto: num(d.getAttribute('ImpSaldoInsoluto')),
        traslados: impuestos(imp, 'Traslados', 'DR'),
        retenciones: impuestos(imp, 'Retenciones', 'DR'),
      }
    })
    const moneda = attr(p, 'MonedaP') || 'MXN'
    return {
      fecha: attr(p, 'FechaPago').slice(0, 10),
      formaPago: txt(p, 'FormaDePagoP'),
      moneda,
      tipoCambio: moneda === 'MXN' ? 1 : num(p.getAttribute('TipoCambioP')) || 1,
      monto: num(p.getAttribute('Monto')),
      documentos,
      retenciones: impuestos(hijo(p, 'ImpuestosP'), 'Retenciones', 'P'),
    }
  })
}

export class CfdiInvalido extends Error {}

/** Datos del CFDI que salen del XML. La clasificación y el id los pone quien
 *  importa. Lanza `CfdiInvalido` con el motivo ya redactado. */
export type CfdiParseado = Omit<Cfdi, 'id' | 'origen' | 'modoClasif' | 'importadoEl'>

export function parsearCfdi(xml: string, archivo: string): CfdiParseado {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new CfdiInvalido('El XML está mal formado.')
  const r = doc.documentElement
  if (r.localName !== 'Comprobante') throw new CfdiInvalido('No es un CFDI (falta el nodo Comprobante).')

  const tipo = attr(r, 'TipoDeComprobante').toUpperCase() as TipoCfdi
  if (!TIPOS.includes(tipo)) throw new CfdiInvalido(`Tipo de comprobante desconocido: «${tipo || 'vacío'}».`)

  const timbre = buscar(r, 'TimbreFiscalDigital')
  const uuid = attr(timbre, 'UUID').trim().toUpperCase()
  if (!uuid) throw new CfdiInvalido('No está timbrado (falta el UUID).')

  const emisor = hijo(r, 'Emisor')
  const receptor = hijo(r, 'Receptor')
  const imp = hijo(r, 'Impuestos')
  const moneda = attr(r, 'Moneda') || 'MXN'

  return {
    uuid,
    archivo,
    tipo,
    version: attr(r, 'Version'),
    fecha: attr(r, 'Fecha'),
    serie: txt(r, 'Serie'),
    folio: txt(r, 'Folio'),
    lugarExpedicion: txt(r, 'LugarExpedicion'),
    exportacion: txt(r, 'Exportacion'),
    moneda,
    // "XXX" es la moneda de los CFDI de pago; se tratan como pesos.
    tipoCambio: moneda === 'MXN' || moneda === 'XXX' ? 1 : num(r.getAttribute('TipoCambio')) || 1,
    metodoPago: txt(r, 'MetodoPago')?.toUpperCase(),
    formaPago: txt(r, 'FormaPago'),
    condicionesPago: txt(r, 'CondicionesDePago'),
    rfcEmisor: attr(emisor, 'Rfc').toUpperCase(),
    nombreEmisor: attr(emisor, 'Nombre'),
    regimenEmisor: txt(emisor, 'RegimenFiscal'),
    rfcReceptor: attr(receptor, 'Rfc').toUpperCase(),
    nombreReceptor: attr(receptor, 'Nombre'),
    regimenReceptor: txt(receptor, 'RegimenFiscalReceptor'),
    usoCfdi: txt(receptor, 'UsoCFDI'),
    domicilioReceptor: txt(receptor, 'DomicilioFiscalReceptor'),
    subtotal: num(r.getAttribute('SubTotal')),
    descuento: num(r.getAttribute('Descuento')),
    total: num(r.getAttribute('Total')),
    traslados: impuestos(imp, 'Traslados'),
    retenciones: impuestos(imp, 'Retenciones'),
    conceptos: hijos(hijo(r, 'Conceptos'), 'Concepto').map(c => {
      const q: Record<string, string> = {}
      for (const a of [...c.attributes]) q[a.localName] = a.value
      return q
    }),
    pagos: tipo === 'P' ? pagos(r) : undefined,
    campos: aplanar(r),
  }
}

/** De qué lado está el cliente. null = el CFDI no es suyo. Si es emisor y
 *  receptor a la vez (autofactura), cuenta como emitido. */
export function origenPara(rfcCliente: string, c: Pick<Cfdi, 'rfcEmisor' | 'rfcReceptor'>): OrigenCfdi | null {
  const rfc = rfcCliente.trim().toUpperCase()
  if (c.rfcEmisor === rfc) return 'emitido'
  if (c.rfcReceptor === rfc) return 'recibido'
  return null
}
