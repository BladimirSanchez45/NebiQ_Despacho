// ============================================================
//  MODELO FISCAL — el acervo de CFDI de cada cliente.
//
//  Vive APARTE del snapshot general (`core/types.ts`): un cliente puede traer
//  miles de facturas y reescribirlas todas en cada cambio del resto de la app
//  (mover una tarjeta del pipeline, marcar una baja) no tiene sentido. Cada
//  cliente tiene su propio `ExpedienteFiscal` en IndexedDB, y el XML original
//  de cada CFDI va en otro almacén más, porque solo se lee al abrir el detalle.
//
//  Los nombres siguen a `prisma/schema.prisma` (modelos `Cfdi` y `CfdiPagoDr`)
//  para que la migración al backend sea directa.
// ============================================================

export type TipoCfdi = 'I' | 'E' | 'P' | 'N' | 'T'

/** Desde el punto de vista del cliente: lo que factura o lo que le facturan. */
export type OrigenCfdi = 'emitido' | 'recibido'

/** Impuesto trasladado o retenido. `impuesto` es la clave del SAT:
 *  001 ISR · 002 IVA · 003 IEPS. */
export interface ImpuestoCfdi {
  impuesto: string
  /** Solo trasladados: "Tasa", "Cuota" o "Exento". */
  tipoFactor?: string
  tasa?: number
  base?: number
  importe: number
}

/** Los atributos de un <Concepto>, tal cual vienen (ClaveProdServ, Descripcion…). */
export type ConceptoCfdi = Record<string, string>

/** Un <DoctoRelacionado> del complemento de pago: cuánto se pagó de qué
 *  factura. Es lo que convierte una factura PPD en ingreso cobrado. */
export interface DoctoPago {
  /** UUID de la factura pagada, en mayúsculas. */
  uuid: string
  parcialidad?: number
  moneda?: string
  /** Moneda del documento por unidad de la moneda del pago (Pagos 2.0). */
  equivalencia?: number
  saldoAnterior: number
  pagado: number
  saldoInsoluto: number
  /** Impuestos del documento proporcionales a este pago (Pagos 2.0). En la
   *  moneda del DOCUMENTO, no del pago. */
  traslados: ImpuestoCfdi[]
  retenciones: ImpuestoCfdi[]
}

/** Un nodo <Pago>. Un CFDI tipo P puede traer varios. */
export interface PagoCfdi {
  /** YYYY-MM-DD: la fecha en que se cobró, que es la que manda para el ISR. */
  fecha: string
  formaPago?: string
  moneda: string
  tipoCambio: number
  monto: number
  documentos: DoctoPago[]
  /** Retenciones del pago completo (<ImpuestosP><RetencionesP>). En Pagos 2.0
   *  son la SUMA de las retenciones por documento: no se deben sumar dos veces. */
  retenciones: ImpuestoCfdi[]
}

export type ClasifIngreso = 'pendiente' | 'acumulable' | 'no_acumulable'
export type ClasifGasto = 'pendiente' | 'deducible' | 'no_deducible' | 'personal'

export interface Cfdi {
  id: string
  uuid: string
  archivo: string
  origen: OrigenCfdi
  tipo: TipoCfdi
  version: string
  /** ISO local tal como viene en el XML (sin zona). */
  fecha: string
  serie?: string
  folio?: string
  lugarExpedicion?: string
  exportacion?: string
  moneda: string
  /** 1 para MXN. Todos los importes de abajo están en la moneda del CFDI;
   *  para pesos, multiplica por esto. */
  tipoCambio: number
  metodoPago?: string
  formaPago?: string
  condicionesPago?: string

  rfcEmisor: string
  nombreEmisor: string
  regimenEmisor?: string
  rfcReceptor: string
  nombreReceptor: string
  regimenReceptor?: string
  usoCfdi?: string
  domicilioReceptor?: string

  subtotal: number
  descuento: number
  total: number
  traslados: ImpuestoCfdi[]
  retenciones: ImpuestoCfdi[]
  conceptos: ConceptoCfdi[]
  /** Solo CFDI tipo P. */
  pagos?: PagoCfdi[]

  /** Todos los atributos y hojas del XML aplanados ("Comprobante.Emisor.@Rfc").
   *  Alimentan las columnas dinámicas del Almacén y las condiciones de las reglas. */
  campos: Record<string, string>

  /** Clasificación. Solo aplica la que corresponde al origen. */
  clasifIngreso?: ClasifIngreso
  clasifGasto?: ClasifGasto
  /** 'manual' protege la clasificación de que las reglas la pisen. */
  modoClasif: 'automatica' | 'manual'
  reglaId?: string
  cuentaId?: string

  importadoEl: string
}

/* ---- Reglas de clasificación ---- */

/** Las reglas de ingresos solo tocan CFDI emitidos; las de gastos, recibidos. */
export type ModuloRegla = 'ingresos' | 'gastos'

export type OperadorRegla =
  | 'contiene' | 'no_contiene' | 'igual' | 'distinto' | 'empieza' | 'termina' | 'mayor' | 'menor'

export interface CondicionRegla {
  /** Clave de `CAMPOS_REGLA` (core/fiscal/reglas.ts) o "xml:<ruta>" para
   *  cualquier atributo del XML. */
  campo: string
  operador: OperadorRegla
  valor: string
}

/** Todas las condiciones deben cumplirse (AND). Las reglas se evalúan en el
 *  orden del arreglo y gana la primera que coincide. */
export interface Regla {
  id: string
  nombre: string
  activa: boolean
  condiciones: CondicionRegla[]
  resultado: ClasifIngreso | ClasifGasto
  /** Solo reglas de gastos: cuenta contable que se asigna. */
  cuentaId?: string
}

/* ---- Catálogo de cuentas ---- */

/** Cuenta del catálogo del cliente, ligada a un código agrupador del SAT.
 *  La jerarquía la da `padreId`, no el número: una cuenta con hijas es
 *  agrupadora y no se le pueden asignar CFDI. */
export interface Cuenta {
  id: string
  /** Formato XXX-XX-XXX. */
  numero: string
  nombre: string
  codigoSat: string
  padreId?: string
}

/* ---- Papeles de trabajo (ISR e IVA RESICO) ---- */

export type ImpuestoPapel = 'isr' | 'iva'

/** Un renglón del detalle de un rubro: de qué CFDI sale cada peso. */
export interface FilaPapel {
  cfdiId?: string
  fecha: string
  uuid: string
  contraparte: string
  /** En pesos. */
  importe: number
  /** "Proporcional al total", "Factura no cargada"… */
  nota?: string
}

/** Un rubro del papel: lo que sale de los CFDI más los ajustes manuales. */
export interface RubroPapel {
  calculado: number
  ajuste: number
  /** calculado + ajuste, nunca negativo. */
  total: number
  filas: FilaPapel[]
}

/** Rubros de cada impuesto que admiten ajuste manual: los que mueven el resultado. */
export type RubroIsr = 'pue' | 'ppd' | 'egresos' | 'retenciones'
export type RubroIva = 'cargo' | 'devVentas' | 'retenido' | 'acreditable' | 'devGastos'

export interface CalculoIsr {
  /** YYYY-MM */
  periodo: string
  pue: RubroPapel
  ppd: RubroPapel
  egresos: RubroPapel
  retenciones: RubroPapel
  /** Informativo: PPD facturados en el mes que todavía no se cobran. */
  pendientesPpd: RubroPapel
  /** Ingresos efectivamente cobrados, en pesos enteros (la base). */
  ingresos: number
  tasa: number
  impuesto: number
  retenido: number
  saldoAplicado: number
  /** Positivo: a cargo. Negativo: a favor. */
  resultado: number
  avisos: string[]
}

export interface CalculoIva {
  periodo: string
  gravado16: RubroPapel
  gravado8: RubroPapel
  gravado0: RubroPapel
  exento: RubroPapel
  noObjeto: RubroPapel
  cargo: RubroPapel
  devVentas: RubroPapel
  retenido: RubroPapel
  acreditable: RubroPapel
  devGastos: RubroPapel
  saldoAplicado: number
  resultado: number
  avisos: string[]
}

export interface AjustePapel {
  id: string
  impuesto: ImpuestoPapel
  rubro: RubroIsr | RubroIva
  /** En pesos; negativo disminuye el rubro. */
  monto: number
  motivo: string
  autorId?: string
  fecha: string
}

/** Resultado guardado: queda congelado aunque después se carguen o
 *  reclasifiquen CFDI del periodo. */
export interface PapelGuardado<T> {
  calculo: T
  /** 0 = declaración original; n = complementaria n. */
  version?: number
  guardadoEn: string
  guardadoPor?: string
  revisadoPor?: string
  revisadoEn?: string
}

export interface PeriodoFiscal {
  ajustes: AjustePapel[]
  isr?: PapelGuardado<CalculoIsr>
  iva?: PapelGuardado<CalculoIva>
  /** Versiones anteriores ya presentadas (la original y las complementarias
   *  previas), de la más vieja a la más nueva. */
  historial?: { isr?: PapelGuardado<CalculoIsr>[]; iva?: PapelGuardado<CalculoIva>[] }
}

/** Todo lo fiscal de un cliente. */
export interface ExpedienteFiscal {
  clienteId: string
  /** Versión del formato, para migrar expedientes guardados. */
  v: number
  cfdi: Cfdi[]
  reglas: Record<ModuloRegla, Regla[]>
  cuentas: Cuenta[]
  /** Papeles de trabajo por mes, con llave "YYYY-MM". */
  papeles: Record<string, PeriodoFiscal>
}

/** Resultado de importar un lote de XML. */
export interface ResumenCarga {
  nuevos: number
  duplicados: number
  ajenos: number
  errores: { archivo: string; motivo: string }[]
}
