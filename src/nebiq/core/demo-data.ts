// ============================================================
//  DATOS DEMO
//
//  Reproducen las capturas del diseño: 14 clientes (con prioridad repartida) (9 activos, 4 prospectos,
//  1 inactivo · 8 personas morales, 6 físicas), 3 miembros del equipo,
//  11 declaraciones y 10 movimientos de IMSS.
//
//  Las fechas son RELATIVAS a hoy, para que la demo nunca se vea vieja: los
//  "Vence en 6 días" / "Venció hace 3 días" de las capturas salen de estos
//  desfases, no de fechas fijas.
//
//  Todo es ficticio: nombres, RFC y teléfonos son inventados.
// ============================================================
import type {
  Actividad, Cliente, Declaracion, DocumentoRepse, Miembro, MovimientoImss,
  ObligacionRepse, RegistroRepse,
} from './types'
import { limitePeriodo, periodoAnterior, periodoDe, vencimientoDoc, vencimientoRegistro } from './repse'

const DIA = 24 * 60 * 60 * 1000
/** ISO con hora, desfasado en días respecto a ahora. */
const iso = (dias: number, horas = 0) => new Date(Date.now() + dias * DIA + horas * 3600_000).toISOString()
/** Solo fecha (YYYY-MM-DD), desfasada en días respecto a hoy. */
const fecha = (dias: number) => iso(dias).slice(0, 10)

export const DEMO_PASSWORD = 'demo1234'

/* ---- Equipo ---- */
export const miembros: Miembro[] = [
  { id: 'm-ana', nombre: 'Ana Torres', iniciales: 'AT', puesto: 'Contadora Senior', email: 'ana@nebiq.mx', rol: 'admin', activo: true, carga: 85 },
  { id: 'm-luis', nombre: 'Luis Ramírez', iniciales: 'LR', puesto: 'Contador', email: 'luis@nebiq.mx', rol: 'user', activo: true, carga: 70 },
  { id: 'm-maria', nombre: 'María López', iniciales: 'ML', puesto: 'Contadora Junior', email: 'maria@nebiq.mx', rol: 'user', activo: true, carga: 55 },
  { id: 'm-super', nombre: 'Soporte NebiQ', iniciales: 'SN', puesto: 'Superadministrador', email: 'super@nebiq.mx', rol: 'superadmin', activo: true, carga: 0 },
]

export const credenciales = miembros.map(m => ({ email: m.email, password: DEMO_PASSWORD }))

/* ---- Clientes y prospectos ---- */
export const clientes: Cliente[] = [
  { id: 'c-abc', nombre: 'Empresa ABC S.A. de C.V.', rfc: 'ABC120345K7A', regimen: 'moral', estatus: 'activo', encargadoId: 'm-ana', prioridad: 2, contacto: 'Rodrigo Salas', telefono: '55 4412 8890', email: 'contacto@abc.demo', desde: fecha(-980) },
  { id: 'c-xyz', nombre: 'Comercializadora XYZ', rfc: 'CXY980212L45', regimen: 'moral', estatus: 'activo', encargadoId: 'm-luis', prioridad: 3, contacto: 'Elsa Nava', telefono: '81 2255 3390', email: 'admin@xyz.demo', desde: fecha(-740) },
  { id: 'c-jperez', nombre: 'Juan Pérez Consultoría', rfc: 'PEJJ850614Q12', regimen: 'fisica', estatus: 'activo', encargadoId: 'm-ana', prioridad: 1, contacto: 'Juan Pérez', telefono: '33 3140 7788', email: 'juan@jperez.demo', desde: fecha(-610) },
  { id: 'c-norte', nombre: 'Grupo Industrial del Norte', rfc: 'GIN110809M89', regimen: 'moral', estatus: 'activo', encargadoId: 'm-maria', prioridad: 2, contacto: 'Hugo Cantú', telefono: '81 1190 2244', email: 'compras@gin.demo', desde: fecha(-520) },
  { id: 'c-disenos', nombre: 'Diseños Creativos SC', rfc: 'DCR200711P34', regimen: 'moral', estatus: 'prospecto', encargadoId: 'm-luis', prioridad: 3, etapa: 'contactado', etapaDesde: fecha(-2), contacto: 'Paola Ibarra', telefono: '55 8890 1122', email: 'hola@disenos.demo' },
  { id: 'c-rivera', nombre: 'Talleres Mecánicos Rivera', rfc: 'RIRJ700322H56', regimen: 'fisica', estatus: 'activo', encargadoId: 'm-ana', prioridad: 1, contacto: 'Javier Rivera', telefono: '477 220 4410', email: 'jrivera@rivera.demo', desde: fecha(-430) },
  { id: 'c-soluciones', nombre: 'Soluciones Digitales MX', rfc: 'SDM190423T67', regimen: 'moral', estatus: 'prospecto', encargadoId: 'm-maria', prioridad: 2, etapa: 'propuesta', etapaDesde: fecha(-1), contacto: 'Mario Beltrán', telefono: '55 6677 9080', email: 'ventas@sdmx.demo' },
  { id: 'c-farmacia', nombre: 'Farmacia San José', rfc: 'FSJ150908R23', regimen: 'fisica', estatus: 'activo', encargadoId: 'm-luis', prioridad: 3, contacto: 'Lucía Sandoval', telefono: '222 318 7744', email: 'lucia@sanjose.demo', desde: fecha(-350) },
  { id: 'c-pena', nombre: 'Constructora Peña', rfc: 'CPE080115U78', regimen: 'moral', estatus: 'inactivo', encargadoId: 'm-ana', prioridad: 1, contacto: 'Ramiro Peña', telefono: '33 2204 5510', email: 'rpena@pena.demo', desde: fecha(-1200), notas: 'Suspendió servicios en marzo.' },
  { id: 'c-boutique', nombre: 'Boutique Elegance', rfc: 'BEL160630V45', regimen: 'fisica', estatus: 'activo', encargadoId: 'm-maria', prioridad: 2, contacto: 'Regina Ortiz', telefono: '55 1188 3321', email: 'regina@elegance.demo', desde: fecha(-290) },
  { id: 'c-transportes', nombre: 'Transportes Unidos', rfc: 'TUN101201W56', regimen: 'moral', estatus: 'prospecto', encargadoId: 'm-luis', prioridad: 3, etapa: 'negociacion', etapaDesde: fecha(-3), contacto: 'Óscar Camargo', telefono: '81 1190 4432', email: 'ocamargo@tunidos.demo' },
  { id: 'c-dental', nombre: 'Consultorio Dental Sonrisa', rfc: 'CDS170504X67', regimen: 'fisica', estatus: 'activo', encargadoId: 'm-ana', prioridad: 1, contacto: 'Dra. Norma Iglesias', telefono: '55 5588 2201', email: 'citas@sonrisa.demo', desde: fecha(-240) },
  { id: 'c-ferreteria', nombre: 'Ferretería Central', rfc: 'FCE130218Y89', regimen: 'moral', estatus: 'activo', encargadoId: 'm-maria', prioridad: 2, contacto: 'Raúl Alcaraz', telefono: '33 3812 4409', email: 'ralcaraz@central.demo', desde: fecha(-660) },
  { id: 'c-estudio', nombre: 'Estudio Contable Asociado', rfc: 'ECA210415Z12', regimen: 'fisica', estatus: 'prospecto', encargadoId: 'm-luis', prioridad: 3, etapa: 'contactado', etapaDesde: fecha(-5), contacto: 'Teresa Kuh', telefono: '999 220 3315', email: 'tkuh@estudio.demo' },
]

/* ---- Declaraciones ----
   Los desfases reproducen los estatus de la captura de Vencimientos: tres ya
   atendidas (del corte anterior) y ocho pendientes, dos de ellas vencidas. */
export const declaraciones: Declaracion[] = [
  { id: 'd-1', clienteId: 'c-dental', tipo: 'isr_mensual', vence: fecha(-13), estatus: 'presentada', responsableId: 'm-ana', presentadaEl: iso(-13, 3) },
  { id: 'd-2', clienteId: 'c-abc', tipo: 'diot', vence: fecha(-13), estatus: 'pagada', responsableId: 'm-ana', presentadaEl: iso(-14) },
  { id: 'd-3', clienteId: 'c-xyz', tipo: 'iva_mensual', vence: fecha(-13), estatus: 'presentada', responsableId: 'm-luis', presentadaEl: iso(-13, 5) },
  { id: 'd-4', clienteId: 'c-rivera', tipo: 'diot', vence: fecha(-4), estatus: 'pendiente', responsableId: 'm-ana' },
  { id: 'd-5', clienteId: 'c-xyz', tipo: 'isr_mensual', vence: fecha(-3), estatus: 'pendiente', responsableId: 'm-luis' },
  { id: 'd-6', clienteId: 'c-ferreteria', tipo: 'iva_mensual', vence: fecha(-2), estatus: 'pendiente', responsableId: 'm-maria' },
  { id: 'd-7', clienteId: 'c-norte', tipo: 'iva_mensual', vence: fecha(4), estatus: 'pendiente', responsableId: 'm-maria' },
  { id: 'd-8', clienteId: 'c-abc', tipo: 'isr_mensual', vence: fecha(6), estatus: 'pendiente', responsableId: 'm-ana' },
  { id: 'd-9', clienteId: 'c-boutique', tipo: 'iva_mensual', vence: fecha(7), estatus: 'pendiente', responsableId: 'm-maria' },
  { id: 'd-10', clienteId: 'c-jperez', tipo: 'anual', vence: fecha(20), estatus: 'pendiente', responsableId: 'm-ana' },
  { id: 'd-11', clienteId: 'c-farmacia', tipo: 'iva_mensual', vence: fecha(20), estatus: 'pendiente', responsableId: 'm-luis' },
]

/* ---- Movimientos de IMSS ---- */
export const imss: MovimientoImss[] = [
  { id: 'i-1', empleado: 'Roberto Sánchez', clienteId: 'c-abc', estatus: 'activo', fecha: fecha(-880), nss: '12-08-95-1234-5' },
  { id: 'i-2', empleado: 'Patricia Gómez', clienteId: 'c-abc', estatus: 'baja_pendiente', fecha: fecha(-8), nss: '45-11-02-7788-1' },
  { id: 'i-3', empleado: 'Miguel Ángel Cruz', clienteId: 'c-xyz', estatus: 'activo', fecha: fecha(-985), nss: '33-07-99-4412-9' },
  { id: 'i-4', empleado: 'Laura Jiménez', clienteId: 'c-xyz', estatus: 'baja_procesada', fecha: fecha(-23), nss: '21-04-01-3390-2' },
  { id: 'i-5', empleado: 'Fernando Ortiz', clienteId: 'c-norte', estatus: 'activo', fecha: fecha(-1518), nss: '18-02-88-9080-7' },
  { id: 'i-6', empleado: 'Sofía Herrera', clienteId: 'c-norte', estatus: 'baja_pendiente', fecha: fecha(-4), nss: '52-09-06-2244-3' },
  { id: 'i-7', empleado: 'Diego Morales', clienteId: 'c-rivera', estatus: 'activo', fecha: fecha(-565), nss: '27-12-93-5510-8' },
  { id: 'i-8', empleado: 'Carmen Reyes', clienteId: 'c-farmacia', estatus: 'activo', fecha: fecha(-1792), nss: '14-06-90-7744-4' },
  { id: 'i-9', empleado: 'Alejandro Vargas', clienteId: 'c-ferreteria', estatus: 'baja_pendiente', fecha: fecha(-18), nss: '39-03-97-4409-6' },
  { id: 'i-10', empleado: 'Isabel Moreno', clienteId: 'c-dental', estatus: 'activo', fecha: fecha(-1255), nss: '48-10-94-2201-5' },
]

/* ============================================================
   REPSE
   Tres clientes que prestan servicios especializados, cada uno en un estado
   distinto del ciclo: uno al día, uno entrando a la ventana de renovación y
   uno con el registro ya vencido.
   ============================================================ */

export const repse: RegistroRepse[] = [
  {
    id: 'r-abc', clienteId: 'c-abc', folio: 'REPSE/2025/024118',
    actividades: 'Servicios de logística y maniobras especializadas',
    registradoEl: fecha(-400), vence: vencimientoRegistro(fecha(-400)),
  },
  {
    id: 'r-norte', clienteId: 'c-norte', folio: 'REPSE/2024/018452',
    actividades: 'Mantenimiento industrial y montaje de equipo',
    registradoEl: fecha(-700), vence: vencimientoRegistro(fecha(-700)),
  },
  {
    // Registrado hace casi 3 años: ya dentro de los 90 días de aviso.
    id: 'r-ferreteria', clienteId: 'c-ferreteria', folio: 'REPSE/2023/007733',
    actividades: 'Servicios de instalación eléctrica especializada',
    registradoEl: fecha(-1035), vence: vencimientoRegistro(fecha(-1035)),
  },
  {
    // Vencido: no se renovó a tiempo.
    id: 'r-rivera', clienteId: 'c-rivera', folio: 'REPSE/2023/002190',
    actividades: 'Reparación y mantenimiento de flotilla vehicular',
    registradoEl: fecha(-1140), vence: vencimientoRegistro(fecha(-1140)),
    notas: 'Pendiente reunir el expediente para volver a registrar.',
  },
]

/** Pesos verosímiles por tipo de documento: un acta constitutiva no pesa lo
 *  mismo que una opinión de cumplimiento. Solo son para que la lista se vea
 *  real; no hay archivo detrás (`guardado` queda en falso, así que la fila no
 *  ofrece descarga hasta que se suba uno de verdad). */
const PESO_KB: Record<string, number> = {
  acta_constitutiva: 1840,
  poder_legal: 620,
  contrato: 510,
  domicilio: 240,
  constancia_repse: 205,
  csf: 178,
  opinion_sat: 120,
  opinion_infonavit: 104,
  opinion_imss: 98,
  registro_patronal: 86,
}

/** Documento del expediente, con su vigencia calculada del catálogo. */
const doc = (clienteId: string, slug: string, tipo: string, dias: number): DocumentoRepse => {
  const cargadoEl = iso(dias)
  const vence = vencimientoDoc(tipo, cargadoEl)
  return {
    id: `rd-${clienteId}-${tipo}`,
    clienteId,
    tipo,
    archivo: `${tipo}_${slug}.pdf`,
    tamano: (PESO_KB[tipo] ?? 150) * 1024,
    cargadoEl,
    ...(vence ? { vence } : {}),
  }
}

/** Expediente de un cliente: pares [clave del documento, días desde la carga]. */
const expediente = (clienteId: string, slug: string, entradas: [string, number][]) =>
  entradas.map(([tipo, dias]) => doc(clienteId, slug, tipo, dias))

// Expedientes en distintos grados de avance, para ver el contador X/10 en todos
// sus estados: completo, a medias, apenas empezado y vacío.
export const repseDocs: DocumentoRepse[] = [
  // 10/10 — completo y al día.
  ...expediente('c-norte', 'gin', [
    ['constancia_repse', -700], ['acta_constitutiva', -700], ['poder_legal', -700],
    ['csf', -60], ['opinion_sat', -6], ['opinion_imss', -6], ['opinion_infonavit', -8],
    ['registro_patronal', -700], ['domicilio', -25], ['contrato', -180],
  ]),
  // 8 cargados, 1 vencido → 7/10. Faltan opinión INFONAVIT y comprobante de domicilio.
  ...expediente('c-abc', 'abc', [
    ['constancia_repse', -400], ['acta_constitutiva', -400], ['poder_legal', -400],
    ['csf', -90], ['opinion_sat', -12], ['opinion_imss', -33],
    ['registro_patronal', -400], ['contrato', -150],
  ]),
  // 7 cargados, 1 vencido → 6/10, y la opinión del SAT por vencer.
  ...expediente('c-ferreteria', 'fc', [
    ['constancia_repse', -1035], ['acta_constitutiva', -1035], ['poder_legal', -1035],
    ['csf', -120], ['opinion_sat', -22], ['opinion_imss', -34],
    ['registro_patronal', -1035],
  ]),
  // 5/10 — sin registro ante la STPS todavía, pero ya juntando papeles.
  ...expediente('c-xyz', 'xyz', [
    ['acta_constitutiva', -500], ['poder_legal', -500], ['csf', -70],
    ['registro_patronal', -500], ['contrato', -220],
  ]),
  // 4/10
  ...expediente('c-jperez', 'jpc', [
    ['acta_constitutiva', -300], ['csf', -45], ['registro_patronal', -300], ['domicilio', -20],
  ]),
  // 3/10 — registro vencido, expediente mínimo.
  ...expediente('c-rivera', 'tmr', [
    ['acta_constitutiva', -1140], ['csf', -200], ['registro_patronal', -1140],
  ]),
  // 2/10
  ...expediente('c-dental', 'cds', [
    ['acta_constitutiva', -220], ['csf', -30],
  ]),
  // 1/10
  ...expediente('c-farmacia', 'fsj', [
    ['acta_constitutiva', -180],
  ]),
  // Boutique Elegance y Constructora Peña: 0/10, sin nada cargado.
]

/** Cuatrimestre en curso y el anterior, para tener un ciclo presentado y otro abierto. */
const periodoActual = periodoDe()
const periodoPasado = periodoAnterior(periodoActual)

const obligacion = (
  clienteId: string, tipo: ObligacionRepse['tipo'], periodo: string,
  estatus: ObligacionRepse['estatus'], acuse?: string,
): ObligacionRepse => ({
  id: `ro-${clienteId}-${tipo}-${periodo}`, clienteId, tipo, periodo,
  limite: limitePeriodo(periodo), estatus,
  ...(estatus === 'presentada' ? { presentadaEl: iso(-95), acuse } : {}),
})

export const repseObligaciones: ObligacionRepse[] = [
  // Ciclo anterior, cerrado y presentado.
  obligacion('c-abc', 'icsoe', periodoPasado, 'presentada', 'ICSOE-2026-0388'),
  obligacion('c-abc', 'sisub', periodoPasado, 'presentada', 'SISUB-2026-0155'),
  obligacion('c-abc', 'icsoe', periodoActual, 'pendiente'),
  obligacion('c-abc', 'sisub', periodoActual, 'pendiente'),
  obligacion('c-norte', 'icsoe', periodoPasado, 'presentada', 'ICSOE-2026-0441'),
  obligacion('c-norte', 'sisub', periodoPasado, 'presentada', 'SISUB-2026-0198'),
  obligacion('c-ferreteria', 'icsoe', periodoPasado, 'presentada', 'ICSOE-2026-0512'),
  // Ferretería no presentó el SISUB del ciclo pasado: quedó vencido.
  obligacion('c-ferreteria', 'sisub', periodoPasado, 'pendiente'),
  obligacion('c-rivera', 'icsoe', periodoPasado, 'pendiente'),
  obligacion('c-rivera', 'sisub', periodoPasado, 'pendiente'),
  // Ciclo en curso, todavía dentro de plazo.
  obligacion('c-norte', 'icsoe', periodoActual, 'pendiente'),
  obligacion('c-norte', 'sisub', periodoActual, 'pendiente'),
  obligacion('c-ferreteria', 'icsoe', periodoActual, 'pendiente'),
  obligacion('c-ferreteria', 'sisub', periodoActual, 'pendiente'),
]

/* ---- Feed de actividad ---- */
export const actividad: Actividad[] = [
  { id: 'a-1', t: iso(0, -2), actorId: 'm-ana', texto: 'presentó la declaración de ISR de Consultorio Dental Sonrisa.', tipo: 'declaracion' },
  { id: 'a-2', t: iso(0, -5), actorId: 'm-luis', texto: 'registró una baja IMSS para Comercializadora XYZ.', tipo: 'imss' },
  { id: 'a-3', t: iso(-1, -3), actorId: 'm-maria', texto: 'agregó a Soluciones Digitales MX al pipeline como propuesta enviada.', tipo: 'prospecto' },
  { id: 'a-4', t: iso(-1, -7), actorId: 'm-ana', texto: 'marcó como pagada la DIOT de Empresa ABC S.A. de C.V.', tipo: 'declaracion' },
  { id: 'a-5', t: iso(-2), actorId: 'm-luis', texto: 'dio de alta a Estudio Contable Asociado como prospecto.', tipo: 'prospecto' },
  { id: 'a-6', t: iso(-3), actorId: 'm-maria', texto: 'actualizó los datos fiscales de Ferretería Central.', tipo: 'cliente' },
  { id: 'a-7', t: iso(-6), actorId: 'm-maria', texto: 'cargó la opinión de cumplimiento SAT de Grupo Industrial del Norte al expediente REPSE.', tipo: 'repse' },
  { id: 'a-8', t: iso(-9), actorId: 'm-ana', texto: 'avisó a Ferretería Central que su registro REPSE entra en ventana de renovación.', tipo: 'repse' },
]
