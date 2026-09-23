// ============================================================
//  STORE — estado, acciones, selectores y formato
//
//  Un solo reducer para las cinco entidades. La persistencia se delega a
//  `persist.ts` (IndexedDB); aquí no hay nada específico del almacenamiento.
// ============================================================
import * as React from 'react'
import type {
  Action, Actividad, AppState, Cliente, Declaracion, DocumentoRepse, EstatusDeclaracion,
  EstatusImss, EtapaPipeline, Miembro, MovimientoImss, Prioridad, Regimen, RegistroRepse, Rol, TipoDeclaracion,
} from './types'
import * as demo from './demo-data'
import { DIAS_AVISO_RENOVACION, DOCS_REPSE } from './repse'
import { inferirPeriodo } from './fiscal/declaraciones'
import {
  SNAPSHOT_VERSION, borrar, escribirSesion, guardar, leer, leerSesion, suscribir, type Snapshot,
} from './persist'

/* ============================================================
   ETIQUETAS Y CATÁLOGOS
   ============================================================ */

export const ROL_LABELS: Record<Rol, string> = {
  superadmin: 'Superadministrador',
  admin: 'Admin del despacho',
  user: 'Colaborador',
}
export const rolLabel = (rol?: Rol | null) => (rol ? ROL_LABELS[rol] : '—')
/** Acceso administrativo: dar de alta gente, borrar clientes, ver todo el equipo. */
export const esAdmin = (rol?: Rol | null) => rol === 'admin' || rol === 'superadmin'

export const REGIMEN_LABELS: Record<Regimen, string> = {
  moral: 'Persona Moral',
  fisica: 'Persona Física',
}

/** Prioridad de atención del cliente. Cambiar aquí las etiquetas las cambia
 *  en toda la app; el número es lo que se guarda y lo que ordena la lista. */
export const PRIORIDAD_LABELS: Record<Prioridad, string> = { 1: 'Alta', 2: 'Media', 3: 'Baja' }
export const PRIORIDADES: Prioridad[] = [1, 2, 3]
/** Un cliente sin prioridad capturada se atiende como Media. */
export const PRIORIDAD_DEFAULT: Prioridad = 2
export const prioridadDe = (c?: Cliente): Prioridad => c?.prioridad ?? PRIORIDAD_DEFAULT
export const prioridadLabel = (c?: Cliente) => PRIORIDAD_LABELS[prioridadDe(c)]

export const ESTATUS_CLIENTE_LABELS = {
  activo: 'Cliente activo',
  prospecto: 'Prospecto',
  inactivo: 'Inactivo',
} as const

export const TIPO_DECLARACION_LABELS: Record<TipoDeclaracion, string> = {
  iva_mensual: 'IVA mensual',
  isr_mensual: 'ISR mensual',
  diot: 'DIOT',
  anual: 'Declaración anual',
}

export const ESTATUS_DECLARACION_LABELS: Record<EstatusDeclaracion, string> = {
  pendiente: 'Pendiente',
  presentada: 'Presentada',
  pagada: 'Pagada',
}

export const ESTATUS_IMSS_LABELS: Record<EstatusImss, string> = {
  activo: 'Activo',
  baja_pendiente: 'Baja pendiente',
  baja_procesada: 'Baja procesada',
}

/** Columnas del pipeline, en orden. */
export const ETAPAS: { id: EtapaPipeline; label: string }[] = [
  { id: 'contactado', label: 'Contactado' },
  { id: 'propuesta', label: 'Propuesta enviada' },
  { id: 'negociacion', label: 'Negociación' },
  { id: 'convertido', label: 'Convertido' },
]

/** Ventana del panel: una declaración "por vencer" es la que cae en los
 *  próximos 7 días. Las ya vencidas se cuentan aparte. */
export const DIAS_POR_VENCER = 7
/** Una baja de IMSS sin capturar más de esto se marca como urgente. */
export const DIAS_IMSS_URGENTE = 15

/* ============================================================
   FORMATO
   ============================================================ */

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

const hoy = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }
/** Fecha local de una cadena YYYY-MM-DD, sin corrimiento por zona horaria. */
const aFecha = (d: string) => new Date(d + 'T00:00:00')

/** "15 jul 2026" */
export const fmtFecha = (d?: string) => {
  if (!d) return '—'
  const x = aFecha(d.slice(0, 10))
  return `${String(x.getDate()).padStart(2, '0')} ${MESES[x.getMonth()]} ${x.getFullYear()}`
}
/** "20/07/2026" */
export const fmtFechaCorta = (d?: string) => {
  if (!d) return '—'
  const x = aFecha(d.slice(0, 10))
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`
}
/** "martes 28 de julio, 2026" — encabezado del panel. */
export const fmtFechaLarga = (d = new Date()) =>
  `${DIAS_SEM[d.getDay()]} ${d.getDate()} de ${MESES_L[d.getMonth()]}, ${d.getFullYear()}`

/** Días de hoy a `d`: negativo si ya pasó. */
export const diasHasta = (d?: string) => {
  if (!d) return null
  return Math.round((aFecha(d.slice(0, 10)).getTime() - hoy().getTime()) / 86400000)
}

/** "hace 2 horas", "hace 3 semanas". */
export const hace = (t: string) => {
  const min = Math.floor((Date.now() - new Date(t).getTime()) / 60000)
  if (min < 1) return 'hace un momento'
  if (min < 60) return `hace ${min} ${min === 1 ? 'minuto' : 'minutos'}`
  const h = Math.floor(min / 60)
  if (h < 24) return `hace ${h} ${h === 1 ? 'hora' : 'horas'}`
  const d = Math.floor(h / 24)
  if (d < 7) return `hace ${d} ${d === 1 ? 'día' : 'días'}`
  const sem = Math.floor(d / 7)
  if (sem < 5) return `hace ${sem} ${sem === 1 ? 'semana' : 'semanas'}`
  const mes = Math.floor(d / 30)
  return `hace ${mes} ${mes === 1 ? 'mes' : 'meses'}`
}

/** Tono de la insignia de prioridad. */
export const TONO_PRIORIDAD: Record<Prioridad, Tono> = { 1: 'danger', 2: 'warn', 3: 'neutral' }

/** Texto y tono del vencimiento de una declaración pendiente. */
export type Tono = 'ok' | 'warn' | 'danger' | 'neutral'
export const textoVence = (vence?: string): { texto: string; tono: Tono } => {
  const d = diasHasta(vence)
  if (d == null) return { texto: '—', tono: 'neutral' }
  if (d < 0) return { texto: `Venció hace ${-d} ${-d === 1 ? 'día' : 'días'}`, tono: 'danger' }
  if (d === 0) return { texto: 'Vence hoy', tono: 'danger' }
  if (d <= DIAS_POR_VENCER) return { texto: `Vence en ${d} ${d === 1 ? 'día' : 'días'}`, tono: 'warn' }
  return { texto: `Vence en ${d} días`, tono: 'ok' }
}

let n = 0
export const uid = (p = 'id') => `${p}-${Date.now().toString(36)}${(++n).toString(36)}`

/** Iniciales a partir del nombre, para avatares de registros sin miembro. */
export const iniciales = (nombre: string) =>
  nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()

/* ============================================================
   SELECTORES
   ============================================================ */

export const sel = {
  cliente: (s: AppState, id: string) => s.clientes.find(c => c.id === id),
  clienteNombre: (s: AppState, id: string) => s.clientes.find(c => c.id === id)?.nombre ?? '—',
  miembro: (s: AppState, id: string) => s.miembros.find(m => m.id === id),
  miembroNombre: (s: AppState, id: string) => s.miembros.find(m => m.id === id)?.nombre ?? '—',
  /** Miembros que atienden cuentas (el superadmin es soporte, no se cuenta). */
  equipo: (s: AppState) => s.miembros.filter(m => m.activo && m.rol !== 'superadmin'),

  activos: (s: AppState) => s.clientes.filter(c => c.estatus === 'activo'),
  /** Cartera sin prospectos: primero los activos, y dentro de cada grupo los
   *  de prioridad más alta. Es lo que muestra la vista Clientes mientras el
   *  Pipeline está en pausa (un inactivo no encabeza la lista por su prioridad). */
  cartera: (s: AppState) => s.clientes
    .filter(c => c.estatus !== 'prospecto')
    .sort((a, b) =>
      Number(a.estatus === 'inactivo') - Number(b.estatus === 'inactivo')
      || prioridadDe(a) - prioridadDe(b)
      || a.nombre.localeCompare(b.nombre)),
  prospectos: (s: AppState) => s.clientes.filter(c => c.estatus === 'prospecto'),
  porRegimen: (s: AppState, r: Regimen) => s.clientes.filter(c => c.regimen === r),
  clientesDe: (s: AppState, miembroId: string) => s.clientes.filter(c => c.encargadoId === miembroId),

  declaracionesDe: (s: AppState, clienteId: string) =>
    s.declaraciones.filter(d => d.clienteId === clienteId).sort((a, b) => a.vence.localeCompare(b.vence)),
  /** Pendientes de todo el despacho, las más urgentes primero. */
  pendientes: (s: AppState) =>
    s.declaraciones.filter(d => d.estatus === 'pendiente').sort((a, b) => a.vence.localeCompare(b.vence)),
  /** Pendientes que caen dentro de la ventana de aviso (sin contar las vencidas). */
  porVencer: (s: AppState) => sel.pendientes(s).filter(d => {
    const dias = diasHasta(d.vence)
    return dias != null && dias >= 0 && dias <= DIAS_POR_VENCER
  }),
  vencidas: (s: AppState) => sel.pendientes(s).filter(d => (diasHasta(d.vence) ?? 0) < 0),
  /** La pendiente más próxima de un cliente; undefined si está al día. */
  proximaDe: (s: AppState, clienteId: string) =>
    sel.pendientes(s).find(d => d.clienteId === clienteId),

  imssDe: (s: AppState, clienteId: string) => s.imss.filter(m => m.clienteId === clienteId),
  bajasPendientes: (s: AppState) => s.imss.filter(m => m.estatus === 'baja_pendiente'),
  /** Días que lleva una baja sin capturarse ante el IMSS. */
  diasSinProcesar: (m: MovimientoImss) =>
    m.estatus === 'baja_pendiente' ? Math.max(0, -(diasHasta(m.fecha) ?? 0)) : null,

  actividadReciente: (s: AppState, max = 6) =>
    [...s.actividad].sort((a, b) => b.t.localeCompare(a.t)).slice(0, max),

  /* ---- REPSE ---- */
  repseDe: (s: AppState, clienteId: string) => s.repse.find(r => r.clienteId === clienteId),
  /** Clientes con registro, ordenados por lo que vence primero. */
  registros: (s: AppState) => [...s.repse].sort((a, b) => a.vence.localeCompare(b.vence)),
  docsDe: (s: AppState, clienteId: string) => s.repseDocs.filter(d => d.clienteId === clienteId),
  docDe: (s: AppState, clienteId: string, tipo: string) =>
    s.repseDocs.find(d => d.clienteId === clienteId && d.tipo === tipo),
  obligacionesDe: (s: AppState, clienteId: string) =>
    s.repseObligaciones.filter(o => o.clienteId === clienteId)
      .sort((a, b) => b.periodo.localeCompare(a.periodo) || a.tipo.localeCompare(b.tipo)),
  /** Informativas cuatrimestrales sin presentar, las más urgentes primero. */
  obligacionesPendientes: (s: AppState) => s.repseObligaciones
    .filter(o => o.estatus === 'pendiente')
    .sort((a, b) => a.limite.localeCompare(b.limite)),
  /** Registros que ya entraron a la ventana de renovación (o vencieron). */
  registrosPorRenovar: (s: AppState) => s.repse.filter(r => {
    if (r.cancelado) return false
    const d = diasHasta(r.vence)
    return d != null && d <= DIAS_AVISO_RENOVACION
  }),
  /** Documentos del expediente vencidos o por vencer en todo el despacho. */
  docsPorVencer: (s: AppState) => s.repseDocs.filter(d => {
    if (!d.vence) return false
    const dias = diasHasta(d.vence)
    return dias != null && dias <= 15
  }),
  /** Cuántos documentos del catálogo tiene cargados y vigentes un cliente. */
  avanceExpediente: (s: AppState, clienteId: string) => {
    const docs = sel.docsDe(s, clienteId)
    const ok = DOCS_REPSE.filter(t => {
      const d = docs.find(x => x.tipo === t.clave)
      return d && estatusDoc(d) !== 'vencido'
    }).length
    return { ok, total: DOCS_REPSE.length }
  },
}

/* ============================================================
   ESTATUS DERIVADOS DE REPSE
   ============================================================ */

export type EstatusRegistro = 'vigente' | 'por_renovar' | 'vencido' | 'cancelado'

export const ESTATUS_REGISTRO_LABELS: Record<EstatusRegistro, string> = {
  vigente: 'Vigente',
  por_renovar: 'Por renovar',
  vencido: 'Vencido',
  cancelado: 'Cancelado',
}

/** El estatus del registro no se guarda: se deduce de la fecha de vencimiento,
 *  salvo la cancelación, que es una decisión de la STPS y sí se marca. */
export function estatusRegistro(r: RegistroRepse): EstatusRegistro {
  if (r.cancelado) return 'cancelado'
  const d = diasHasta(r.vence)
  if (d == null) return 'vigente'
  if (d < 0) return 'vencido'
  return d <= DIAS_AVISO_RENOVACION ? 'por_renovar' : 'vigente'
}

export const TONO_REGISTRO: Record<EstatusRegistro, Tono> = {
  vigente: 'ok', por_renovar: 'warn', vencido: 'danger', cancelado: 'neutral',
}

export type EstatusDoc = 'vigente' | 'por_vencer' | 'vencido' | 'falta'

/** Un documento por vencer avisa 15 días antes: da margen para pedirle al
 *  cliente la opinión de cumplimiento del mes siguiente. */
export const DIAS_AVISO_DOC = 15

export function estatusDoc(d?: DocumentoRepse): EstatusDoc {
  if (!d) return 'falta'
  if (!d.vence) return 'vigente'          // no caduca
  const dias = diasHasta(d.vence)
  if (dias == null) return 'vigente'
  if (dias < 0) return 'vencido'
  return dias <= DIAS_AVISO_DOC ? 'por_vencer' : 'vigente'
}

export const DOC_LABELS: Record<EstatusDoc, string> = {
  vigente: 'Vigente', por_vencer: 'Por vencer', vencido: 'Vencido', falta: 'Falta',
}
export const TONO_DOC: Record<EstatusDoc, Tono> = {
  vigente: 'ok', por_vencer: 'warn', vencido: 'danger', falta: 'neutral',
}

/** Etiqueta de tamaño de archivo para la lista del expediente. */
export const fmtPeso = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`

/* ============================================================
   REDUCER
   ============================================================ */

const vacio: AppState = {
  miembros: [], clientes: [], declaraciones: [], imss: [],
  repse: [], repseDocs: [], repseObligaciones: [], actividad: [],
  usuario: null, cargando: true,
}

/** Inserta o reemplaza por id, conservando el orden. */
function upsert<T extends { id: string }>(lista: T[], item: T): T[] {
  const i = lista.findIndex(x => x.id === item.id)
  if (i < 0) return [...lista, item]
  const copia = [...lista]
  copia[i] = item
  return copia
}

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'HIDRATAR': return { ...s, ...a.data, cargando: false }
    case 'LOGIN': return { ...s, usuario: a.usuario }
    case 'LOGOUT': return { ...s, usuario: null }

    case 'GUARDAR_CLIENTE': return { ...s, clientes: upsert(s.clientes, a.cliente) }
    case 'ELIMINAR_CLIENTE': return {
      ...s,
      clientes: s.clientes.filter(c => c.id !== a.id),
      // Un cliente que se va se lleva todo lo suyo: dejarlo suelto rompería
      // los conteos del panel y del módulo REPSE.
      declaraciones: s.declaraciones.filter(d => d.clienteId !== a.id),
      imss: s.imss.filter(m => m.clienteId !== a.id),
      repse: s.repse.filter(r => r.clienteId !== a.id),
      repseDocs: s.repseDocs.filter(d => d.clienteId !== a.id),
      repseObligaciones: s.repseObligaciones.filter(o => o.clienteId !== a.id),
    }
    case 'MOVER_ETAPA': {
      const c = s.clientes.find(x => x.id === a.id)
      if (!c) return s
      const ahora = new Date().toISOString()
      // El movimiento tiene que ser reversible en los dos sentidos:
      //   · al llegar a "convertido" el prospecto pasa a cliente activo;
      //   · al SALIR de "convertido" vuelve a ser prospecto.
      // Sin lo segundo la tarjeta quedaba con estatus activo y una etapa de
      // prospecto: no cumplía el filtro de ninguna columna y desaparecía del
      // tablero. El `desde` se conserva para no perder la fecha de alta
      // original si se vuelve a convertir.
      const saliendoDeConvertido = c.etapa === 'convertido' && a.etapa !== 'convertido'
      const cambios: Cliente = {
        ...c,
        etapa: a.etapa,
        etapaDesde: ahora,
        ...(a.etapa === 'convertido'
          ? { estatus: 'activo' as const, desde: c.desde ?? ahora.slice(0, 10) }
          : saliendoDeConvertido
            ? { estatus: 'prospecto' as const }
            : {}),
      }
      return { ...s, clientes: upsert(s.clientes, cambios) }
    }

    case 'GUARDAR_DECLARACION': return { ...s, declaraciones: upsert(s.declaraciones, a.declaracion) }
    case 'ELIMINAR_DECLARACION': return { ...s, declaraciones: s.declaraciones.filter(d => d.id !== a.id) }

    case 'GUARDAR_IMSS': return { ...s, imss: upsert(s.imss, a.movimiento) }
    case 'ELIMINAR_IMSS': return { ...s, imss: s.imss.filter(m => m.id !== a.id) }

    case 'GUARDAR_MIEMBRO': return { ...s, miembros: upsert(s.miembros, a.miembro) }

    case 'GUARDAR_REPSE': return { ...s, repse: upsert(s.repse, a.registro) }
    case 'ELIMINAR_REPSE': {
      const reg = s.repse.find(r => r.id === a.id)
      if (!reg) return s
      // Dar de baja el registro se lleva su expediente y sus informativas:
      // sin registro, esas obligaciones dejan de existir.
      return {
        ...s,
        repse: s.repse.filter(r => r.id !== a.id),
        repseDocs: s.repseDocs.filter(d => d.clienteId !== reg.clienteId),
        repseObligaciones: s.repseObligaciones.filter(o => o.clienteId !== reg.clienteId),
      }
    }
    case 'GUARDAR_REPSE_DOC': return { ...s, repseDocs: upsert(s.repseDocs, a.documento) }
    case 'ELIMINAR_REPSE_DOC': return { ...s, repseDocs: s.repseDocs.filter(d => d.id !== a.id) }
    case 'GUARDAR_REPSE_OBLIGACION': return { ...s, repseObligaciones: upsert(s.repseObligaciones, a.obligacion) }

    case 'PUSH_ACTIVIDAD': return { ...s, actividad: [a.actividad, ...s.actividad].slice(0, 60) }
    default: return s
  }
}

/* ============================================================
   PROVIDER
   ============================================================ */

const semilla = (): Snapshot => ({
  v: SNAPSHOT_VERSION,
  miembros: demo.miembros,
  clientes: demo.clientes,
  declaraciones: demo.declaraciones,
  imss: demo.imss,
  repse: demo.repse,
  repseDocs: demo.repseDocs,
  repseObligaciones: demo.repseObligaciones,
  actividad: demo.actividad,
})

const aSnapshot = (s: AppState): Snapshot => ({
  v: SNAPSHOT_VERSION,
  miembros: s.miembros, clientes: s.clientes, declaraciones: s.declaraciones,
  imss: s.imss, repse: s.repse, repseDocs: s.repseDocs,
  repseObligaciones: s.repseObligaciones, actividad: s.actividad,
})

/** Pone al día un snapshot guardado con una versión anterior del estado.
 *
 *  Dos casos distintos, y hay que atenderlos por separado:
 *
 *  1. La colección NO EXISTE en lo guardado (el módulo se agregó después de que
 *     se escribió ese snapshot): se rellena con la semilla dejándola debajo.
 *  2. La colección existe pero está VACÍA porque una versión anterior la guardó
 *     así antes de que hubiera datos demo. Eso no se puede distinguir de "el
 *     usuario los borró", así que solo se siembra al cruzar la versión: una vez
 *     migrado, manda siempre lo guardado. */
function migrar(guardado: Snapshot | null): Snapshot {
  const base = semilla()
  const datos: Snapshot = guardado ? { ...base, ...guardado } : base

  const v = guardado ? guardado.v ?? 1 : SNAPSHOT_VERSION

  // v1 → v2: llegó el módulo REPSE con sus tres colecciones.
  if (v < 2) {
    if (datos.repse.length === 0) datos.repse = base.repse
    if (datos.repseDocs.length === 0) datos.repseDocs = base.repseDocs
    if (datos.repseObligaciones.length === 0) datos.repseObligaciones = base.repseObligaciones
  }

  // v2 → v3: repara las tarjetas que el pipeline dejó a medias. Sacar un
  // prospecto de "Convertido" cambiaba su etapa pero le dejaba el estatus en
  // activo, y así desaparecía del tablero. Un cliente activo de verdad nunca
  // tiene etapa de prospecto, así que la combinación identifica el daño.
  if (v < 3) {
    datos.clientes = datos.clientes.map(c =>
      c.etapa && c.etapa !== 'convertido' && c.estatus === 'activo'
        ? { ...c, estatus: 'prospecto' as const }
        : c)
  }

  // v3 → v4: las declaraciones llevan el periodo que declaran, que es lo que
  // las une con los papeles de trabajo. Se infiere del vencimiento. Corre
  // también sobre la semilla, cuyas fechas son relativas a hoy.
  datos.declaraciones = datos.declaraciones.map(d => (d.periodo ? d : { ...d, periodo: inferirPeriodo(d) }))

  datos.v = SNAPSHOT_VERSION
  return datos
}

export interface StoreValue {
  state: AppState
  dispatch: React.Dispatch<Action>
  /** Registra una línea en el feed a nombre del usuario en sesión. */
  registrar: (texto: string, tipo: Actividad['tipo']) => void
}
const Ctx = React.createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = React.useReducer(reducer, vacio)
  const hidratado = React.useRef(false)

  // Carga inicial: lo guardado, o los datos demo la primera vez.
  React.useEffect(() => {
    let vivo = true
    void (async () => {
      const datos = migrar(await leer())
      if (!vivo) return
      const id = leerSesion()
      const usuario = id ? datos.miembros.find(m => m.id === id) ?? null : null
      dispatch({ type: 'HIDRATAR', data: { ...datos, usuario } })
      hidratado.current = true
    })()
    return () => { vivo = false }
  }, [])

  // Guarda en cada cambio, ya hidratado (si no, el primer render borraría todo).
  React.useEffect(() => {
    if (!hidratado.current || state.cargando) return
    void guardar(aSnapshot(state))
  }, [state])

  // Otra pestaña guardó: recarga para no pisar sus cambios.
  React.useEffect(() => suscribir(() => {
    void leer().then(snap => { if (snap) dispatch({ type: 'HIDRATAR', data: snap }) })
  }), [])

  const registrar = React.useCallback((texto: string, tipo: Actividad['tipo']) => {
    const actorId = state.usuario?.id
    if (!actorId) return
    dispatch({ type: 'PUSH_ACTIVIDAD', actividad: { id: uid('a'), t: new Date().toISOString(), actorId, texto, tipo } })
  }, [state.usuario?.id])

  return <Ctx.Provider value={{ state, dispatch, registrar }}>{children}</Ctx.Provider>
}

export function useStore(): StoreValue {
  const v = React.useContext(Ctx)
  if (!v) throw new Error('useStore fuera de <StoreProvider>')
  return v
}

/* ============================================================
   SESIÓN
   ============================================================ */

/** Valida contra las credenciales demo. Devuelve el miembro o lanza el error
 *  ya redactado para mostrarse en pantalla. */
export function iniciarSesion(miembros: Miembro[], email: string, password: string): Miembro {
  const mail = email.trim().toLowerCase()
  const cred = demo.credenciales.find(c => c.email.toLowerCase() === mail)
  if (!cred) throw new Error('No hay ninguna cuenta con ese correo.')
  if (cred.password !== password) throw new Error('La contraseña no es correcta.')
  const m = miembros.find(x => x.email.toLowerCase() === mail)
  if (!m) throw new Error('La cuenta existe pero no tiene perfil en el despacho.')
  if (!m.activo) throw new Error('Esta cuenta está desactivada.')
  escribirSesion(m.id)
  return m
}

export function cerrarSesion() {
  escribirSesion(null)
}

/** Borra lo guardado y vuelve a sembrar los datos demo. */
export async function reiniciarDatos(): Promise<void> {
  await borrar()
  escribirSesion(null)
  location.reload()
}

/* ---- Ayudas de tipos para los formularios ---- */
export type NuevoCliente = Omit<Cliente, 'id'> & { id?: string }
export type NuevaDeclaracion = Omit<Declaracion, 'id'> & { id?: string }
export type NuevoImss = Omit<MovimientoImss, 'id'> & { id?: string }
