// ============================================================
//  REPSE — Registro de Prestadoras de Servicios Especializados u Obras
//  Especializadas (STPS).
//
//  Qué es: desde la reforma en materia de subcontratación (abril 2021), toda
//  empresa que preste servicios especializados u ejecute obras especializadas
//  con trabajadores propios —y cuya actividad NO forme parte del objeto social
//  ni de la actividad económica preponderante de quien la contrata— debe estar
//  inscrita en el REPSE ante la STPS. Sin registro, el contratante no puede
//  deducir ni acreditar el IVA de esos servicios, así que el despacho lo vigila
//  por los dos lados: el cliente que presta y el que contrata.
//
//  Tres relojes distintos, que este módulo lleva por separado:
//
//   1. EL REGISTRO   vigencia de 3 años; la renovación se inicia con
//                    antelación (la STPS recomienda ~90 días naturales antes).
//   2. LAS INFORMATIVAS  cuatrimestrales: ICSOE ante el IMSS y SISUB ante el
//                    INFONAVIT, a más tardar el día 17 de enero, mayo y
//                    septiembre. No presentarlas puede costar el registro.
//   3. EL EXPEDIENTE  documentos de soporte. Los importantes son los de
//                    vigencia corta: las opiniones de cumplimiento (SAT 32-D,
//                    IMSS e INFONAVIT) se renuevan cada mes, y en la práctica
//                    se refrescan en cada ciclo cuatrimestral.
//
//  OJO: los plazos son constantes con nombre a propósito. Las reglas se han
//  ajustado varias veces desde 2021; confírmalas contra el acuerdo vigente de
//  STPS/IMSS/INFONAVIT antes de usarlas en producción.
// ============================================================

/** Vigencia del registro ante la STPS. */
export const VIGENCIA_ANIOS = 3
/** Con cuántos días de antelación se avisa que toca renovar. */
export const DIAS_AVISO_RENOVACION = 90
/** Día del mes en que vencen ICSOE y SISUB. */
export const DIA_LIMITE = 17

/* ============================================================
   EXPEDIENTE — catálogo de documentos
   ============================================================ */

export interface TipoDoc {
  clave: string
  label: string
  /** Días de vigencia del documento. `null` = no caduca (se reemplaza cuando cambia). */
  vigenciaDias: number | null
  /** Ayuda que se muestra bajo el nombre. */
  nota?: string
}

export const DOCS_REPSE: TipoDoc[] = [
  { clave: 'constancia_repse', label: 'Constancia de registro REPSE', vigenciaDias: null, nota: 'Acuse de la STPS; vence con el registro' },
  { clave: 'acta_constitutiva', label: 'Acta constitutiva', vigenciaDias: null },
  { clave: 'poder_legal', label: 'Poder del representante legal', vigenciaDias: null },
  { clave: 'csf', label: 'Constancia de Situación Fiscal', vigenciaDias: null, nota: 'Se reemplaza cuando cambian los datos' },
  { clave: 'opinion_sat', label: 'Opinión de cumplimiento SAT (32-D)', vigenciaDias: 30, nota: 'Debe ser positiva y del mes en curso' },
  { clave: 'opinion_imss', label: 'Opinión de cumplimiento IMSS', vigenciaDias: 30 },
  { clave: 'opinion_infonavit', label: 'Opinión de cumplimiento INFONAVIT', vigenciaDias: 30 },
  { clave: 'registro_patronal', label: 'Registro patronal IMSS', vigenciaDias: null },
  { clave: 'domicilio', label: 'Comprobante de domicilio', vigenciaDias: 90, nota: 'Recibo no mayor a 3 meses' },
  { clave: 'contrato', label: 'Contrato de servicios especializados', vigenciaDias: null },
]

export const DOC_POR_CLAVE = Object.fromEntries(DOCS_REPSE.map(d => [d.clave, d])) as Record<string, TipoDoc>

/* ============================================================
   INFORMATIVAS CUATRIMESTRALES
   ============================================================ */

export const OBLIGACIONES = {
  icsoe: { label: 'ICSOE', ante: 'IMSS', descripcion: 'Informativa de Contratos de Servicios u Obras Especializadas' },
  sisub: { label: 'SISUB', ante: 'INFONAVIT', descripcion: 'Sistema de Información de Subcontratación' },
} as const

export type TipoObligacion = keyof typeof OBLIGACIONES

/** Los tres cuatrimestres y el mes en que se reporta cada uno. */
export const CUATRIMESTRES = [
  { n: 1, label: 'Ene–Abr', mesLimite: 5, anioSiguiente: false },   // se presenta en mayo
  { n: 2, label: 'May–Ago', mesLimite: 9, anioSiguiente: false },   // en septiembre
  { n: 3, label: 'Sep–Dic', mesLimite: 1, anioSiguiente: true },    // en enero del año siguiente
] as const

/** Periodo con el formato que se guarda: "2026-C2". */
export const periodoId = (anio: number, n: number) => `${anio}-C${n}`

export function partesPeriodo(periodo: string): { anio: number; n: number } {
  const [a, c] = periodo.split('-C')
  return { anio: Number(a), n: Number(c) }
}

/** Etiqueta legible: "May–Ago 2026". */
export function etiquetaPeriodo(periodo: string): string {
  const { anio, n } = partesPeriodo(periodo)
  return `${CUATRIMESTRES.find(c => c.n === n)?.label ?? '?'} ${anio}`
}

/** Fecha límite de presentación (YYYY-MM-DD) de un periodo. */
export function limitePeriodo(periodo: string): string {
  const { anio, n } = partesPeriodo(periodo)
  const c = CUATRIMESTRES.find(x => x.n === n) ?? CUATRIMESTRES[0]
  const anioLimite = anio + (c.anioSiguiente ? 1 : 0)
  return `${anioLimite}-${String(c.mesLimite).padStart(2, '0')}-${String(DIA_LIMITE).padStart(2, '0')}`
}

/** Cuatrimestre en el que cae una fecha. */
export function periodoDe(f = new Date()): string {
  const n = Math.floor(f.getMonth() / 4) + 1        // meses 0-3 → 1, 4-7 → 2, 8-11 → 3
  return periodoId(f.getFullYear(), n)
}

/** El cuatrimestre siguiente al dado. */
export function periodoSiguiente(periodo: string): string {
  const { anio, n } = partesPeriodo(periodo)
  return n === 3 ? periodoId(anio + 1, 1) : periodoId(anio, n + 1)
}

/** El cuatrimestre anterior al dado. */
export function periodoAnterior(periodo: string): string {
  const { anio, n } = partesPeriodo(periodo)
  return n === 1 ? periodoId(anio - 1, 3) : periodoId(anio, n - 1)
}

/* ============================================================
   FECHAS DERIVADAS
   ============================================================ */

/** Vencimiento del registro: `VIGENCIA_ANIOS` después del alta. */
export function vencimientoRegistro(registradoEl: string): string {
  const d = new Date(registradoEl + 'T00:00:00')
  d.setFullYear(d.getFullYear() + VIGENCIA_ANIOS)
  return d.toISOString().slice(0, 10)
}

/** Vencimiento de un documento según su tipo; null si no caduca. */
export function vencimientoDoc(clave: string, cargadoEl: string): string | null {
  const tipo = DOC_POR_CLAVE[clave]
  if (!tipo?.vigenciaDias) return null
  const d = new Date(cargadoEl.slice(0, 10) + 'T00:00:00')
  d.setDate(d.getDate() + tipo.vigenciaDias)
  return d.toISOString().slice(0, 10)
}
