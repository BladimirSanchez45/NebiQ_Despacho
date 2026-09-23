// ============================================================
//  MODELO DE DATOS — NebiQ, ERP para despacho contable
//
//  Cinco entidades: miembros del equipo, clientes (que incluyen a los
//  prospectos), declaraciones fiscales, movimientos de IMSS y el feed de
//  actividad. Todo lo demás se deriva de ellas con los selectores de
//  `core/store.tsx`.
// ============================================================

/** Rol del sistema (permisos). Distinto del PUESTO, que es texto libre. */
export type Rol = 'superadmin' | 'admin' | 'user'

/** Régimen fiscal del contribuyente. */
export type Regimen = 'moral' | 'fisica'

/** Un prospecto es un cliente que todavía no cierra: vive en el pipeline. */
export type ClienteEstatus = 'activo' | 'prospecto' | 'inactivo'

/** Prioridad de atención del cliente: 1 es la más alta. Se guarda como
 *  número para poder ordenar; las etiquetas viven en `core/store.tsx`. */
export type Prioridad = 1 | 2 | 3

/** Columnas del pipeline comercial. Solo aplica a los prospectos. */
export type EtapaPipeline = 'contactado' | 'propuesta' | 'negociacion' | 'convertido'

export interface Miembro {
  id: string
  nombre: string
  iniciales: string
  /** Puesto que se muestra en Equipo ("Contadora Senior"). Texto libre. */
  puesto: string
  email: string
  rol: Rol
  activo: boolean
  /** Carga de trabajo declarada, 0–100. Se captura a mano: no se calcula
   *  a partir del número de clientes, porque no todos pesan igual. */
  carga: number
}

export interface Cliente {
  id: string
  nombre: string
  rfc: string
  regimen: Regimen
  estatus: ClienteEstatus
  /** Miembro del equipo responsable de la cuenta. */
  encargadoId: string
  /** Prioridad de atención. Sin valor se trata como Media (`PRIORIDAD_DEFAULT`). */
  prioridad?: Prioridad
  /** Solo prospectos: columna del pipeline y fecha en que entró en ella
   *  (de ahí sale el "hace N días" de la tarjeta). */
  etapa?: EtapaPipeline
  etapaDesde?: string
  contacto?: string
  telefono?: string
  email?: string
  /** Alta en el despacho, ISO. */
  desde?: string
  notas?: string
}

export type TipoDeclaracion = 'iva_mensual' | 'isr_mensual' | 'diot' | 'anual'
export type EstatusDeclaracion = 'pendiente' | 'presentada' | 'pagada'

/** Lo que resultó a pagar (o a favor) en una declaración. */
export interface ResultadoDeclaracion {
  /** Positivo: a cargo. Negativo: a favor. Ya descontado el saldo aplicado. */
  importe: number
  /** Antes de aplicar saldos a favor. Si es negativo, genera saldo a favor. */
  antesDeSaldo: number
  /** Del papel de trabajo del sistema, o capturado a mano (antecedente). */
  origen: 'papel' | 'antecedente'
  guardadoEn: string
  notas?: string
}

/** Saldo a favor de otra declaración (del mismo cliente e impuesto) que se
 *  usó para cubrir esta. */
export interface AplicacionSaldo {
  /** Id de la declaración que generó el saldo. */
  origenId: string
  monto: number
}

/** Complementaria de una declaración ya presentada. */
export interface Complementaria {
  numero: number
  resultado?: ResultadoDeclaracion
  presentadaEl?: string
  /** Número de operación del acuse. */
  acuse?: string
}

export interface Declaracion {
  id: string
  clienteId: string
  tipo: TipoDeclaracion
  /** Periodo que se declara: "YYYY-MM" las mensuales, "YYYY" la anual. */
  periodo?: string
  /** Fecha límite, YYYY-MM-DD. */
  vence: string
  estatus: EstatusDeclaracion
  responsableId: string
  presentadaEl?: string
  /** Número de operación del acuse (o folio / nombre del archivo). */
  acuse?: string
  /** Resultado de la declaración original. El vigente es el de la última
   *  complementaria que tenga resultado (ver `core/fiscal/declaraciones.ts`). */
  resultado?: ResultadoDeclaracion
  saldosAplicados?: AplicacionSaldo[]
  complementarias?: Complementaria[]
}

export type EstatusImss = 'activo' | 'baja_pendiente' | 'baja_procesada'

export interface MovimientoImss {
  id: string
  empleado: string
  clienteId: string
  estatus: EstatusImss
  /** Fecha relevante: la del alta si sigue activo, la de la baja si es baja. */
  fecha: string
  nss?: string
}

/* ---- REPSE (ver las reglas y el catálogo en `core/repse.ts`) ---- */

/** Registro del cliente ante la STPS. Uno por cliente que preste servicios
 *  especializados; los que no aplican simplemente no tienen registro. */
export interface RegistroRepse {
  id: string
  clienteId: string
  /** Folio del acuse de registro que emite la STPS. */
  folio: string
  /** Actividades especializadas amparadas por el registro. */
  actividades: string
  registradoEl: string
  /** 3 años después del alta; se recalcula al renovar. */
  vence: string
  /** La STPS puede cancelar el registro; se marca a mano. */
  cancelado?: boolean
  notas?: string
}

/** Documento del expediente. `tipo` es una clave del catálogo `DOCS_REPSE`. */
export interface DocumentoRepse {
  id: string
  clienteId: string
  tipo: string
  archivo: string
  /** Bytes, para mostrar el peso. */
  tamano: number
  cargadoEl: string
  /** Solo si el tipo caduca. */
  vence?: string
  /** true si el binario quedó en IndexedDB y se puede volver a descargar.
   *  Los documentos de la demo son fichas sin archivo detrás. */
  guardado?: boolean
}

/** Informativa cuatrimestral: ICSOE ante el IMSS, SISUB ante el INFONAVIT. */
export interface ObligacionRepse {
  id: string
  clienteId: string
  tipo: 'icsoe' | 'sisub'
  /** Cuatrimestre reportado, "2026-C2". */
  periodo: string
  /** Fecha límite de presentación. */
  limite: string
  estatus: 'pendiente' | 'presentada'
  presentadaEl?: string
  acuse?: string
}

export type TipoActividad = 'declaracion' | 'imss' | 'cliente' | 'prospecto' | 'repse'

export interface Actividad {
  id: string
  /** ISO con hora: el feed muestra "hace 2 horas". */
  t: string
  actorId: string
  /** Se muestra después del nombre del actor: "presentó la declaración…". */
  texto: string
  tipo: TipoActividad
}

export interface AppState {
  miembros: Miembro[]
  clientes: Cliente[]
  declaraciones: Declaracion[]
  imss: MovimientoImss[]
  repse: RegistroRepse[]
  repseDocs: DocumentoRepse[]
  repseObligaciones: ObligacionRepse[]
  actividad: Actividad[]
  /** Sesión actual; null = pantalla de acceso. */
  usuario: Miembro | null
  cargando: boolean
}

export type Action =
  | { type: 'HIDRATAR'; data: Partial<AppState> }
  | { type: 'LOGIN'; usuario: Miembro }
  | { type: 'LOGOUT' }
  | { type: 'GUARDAR_CLIENTE'; cliente: Cliente }
  | { type: 'ELIMINAR_CLIENTE'; id: string }
  | { type: 'MOVER_ETAPA'; id: string; etapa: EtapaPipeline }
  | { type: 'GUARDAR_DECLARACION'; declaracion: Declaracion }
  | { type: 'ELIMINAR_DECLARACION'; id: string }
  | { type: 'GUARDAR_IMSS'; movimiento: MovimientoImss }
  | { type: 'ELIMINAR_IMSS'; id: string }
  | { type: 'GUARDAR_MIEMBRO'; miembro: Miembro }
  | { type: 'GUARDAR_REPSE'; registro: RegistroRepse }
  | { type: 'ELIMINAR_REPSE'; id: string }
  | { type: 'GUARDAR_REPSE_DOC'; documento: DocumentoRepse }
  | { type: 'ELIMINAR_REPSE_DOC'; id: string }
  | { type: 'GUARDAR_REPSE_OBLIGACION'; obligacion: ObligacionRepse }
  | { type: 'PUSH_ACTIVIDAD'; actividad: Actividad }
