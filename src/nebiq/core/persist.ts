// ============================================================
//  PERSISTENCIA LOCAL — IndexedDB
//
//  ÚNICO archivo que sabe dónde viven los datos. El store (`store.tsx`) solo
//  llama a `leer`, `guardar` y `suscribir`, así que para pasar a un backend
//  real (Postgres/Supabase, una API propia) se reimplementan estas tres
//  funciones y nada más.
//
//  Los volúmenes de un despacho son chicos, así que se guarda un ÚNICO
//  snapshot completo en cada cambio: sin migraciones ni diffs.
// ============================================================
import type { AppState } from './types'
import type { ExpedienteFiscal } from './fiscal/types'

const DB_NAME = 'nebiq'
const DB_VERSION = 3
const STORE = 'estado'
/** Los binarios de los documentos van en su propio almacén: si vivieran en el
 *  snapshot, cada cambio de estado reescribiría todos los archivos. */
const STORE_ARCHIVOS = 'archivos'
/** Un expediente fiscal por cliente (llave: id del cliente). Aparte del
 *  snapshot por la misma razón: son miles de CFDI por cliente. */
const STORE_FISCAL = 'fiscal'
/** XML original de cada CFDI (llave: "clienteId:cfdiId"). Solo se lee al abrir
 *  el detalle, así que no viaja con el expediente. */
const STORE_XML = 'xml'
const KEY = 'snapshot'
const CANAL = 'nebiq-datos'
const SESION_KEY = 'nebiq_sesion'

/** Versión del snapshot. SÚBELA al agregar una colección nueva al estado: es lo
 *  que permite sembrarla en las instalaciones que ya tenían datos guardados.
 *  Sin esto, un módulo nuevo queda vacío para siempre en esos navegadores, y no
 *  hay forma de distinguir "nunca tuvo datos" de "el usuario los borró".
 *  Las migraciones viven en `migrar()` (store.tsx). */
export const SNAPSHOT_VERSION = 4

/** Lo que se persiste: el estado sin la sesión ni banderas de UI. */
export type Snapshot = Omit<AppState, 'usuario' | 'cargando'> & {
  /** Ausente en los snapshots anteriores al versionado: se tratan como v1. */
  v?: number
}

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
      if (!db.objectStoreNames.contains(STORE_ARCHIVOS)) db.createObjectStore(STORE_ARCHIVOS)
      if (!db.objectStoreNames.contains(STORE_FISCAL)) db.createObjectStore(STORE_FISCAL)
      if (!db.objectStoreNames.contains(STORE_XML)) db.createObjectStore(STORE_XML)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function tx<T>(modo: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>, almacen = STORE): Promise<T> {
  return abrir().then(db => new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(almacen, modo).objectStore(almacen))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
}

/** Snapshot guardado, o null si es la primera vez que se abre la app. */
export async function leer(): Promise<Snapshot | null> {
  try {
    return (await tx<Snapshot | undefined>('readonly', s => s.get(KEY))) ?? null
  } catch {
    return null   // navegador sin IndexedDB (o modo privado): se corre en memoria
  }
}

export async function guardar(snap: Snapshot): Promise<void> {
  try {
    await tx('readwrite', s => s.put(snap, KEY))
    avisar()
  } catch {
    /* sin persistencia disponible: la sesión sigue funcionando en memoria */
  }
}

/** Borra todo para volver a sembrar los datos demo. */
export async function borrar(): Promise<void> {
  try {
    await tx('readwrite', s => s.delete(KEY))
    await tx('readwrite', s => s.clear(), STORE_ARCHIVOS)
    await tx('readwrite', s => s.clear(), STORE_FISCAL)
    await tx('readwrite', s => s.clear(), STORE_XML)
  } catch { /* nada que borrar */ }
}

/* ---- Archivos del expediente ----
   El binario se guarda aparte, con el id del documento como llave. Cuando se
   conecte un backend, esto pasa a ser una subida a su almacenamiento y lo
   único que cambia es el cuerpo de estas tres funciones. */

/** Guarda el binario. Devuelve false si el navegador no deja persistir. */
export async function guardarArchivo(id: string, archivo: Blob): Promise<boolean> {
  try {
    await tx('readwrite', s => s.put(archivo, id), STORE_ARCHIVOS)
    return true
  } catch {
    return false
  }
}

/** Recupera el binario, o null si no quedó guardado. */
export async function leerArchivo(id: string): Promise<Blob | null> {
  try {
    return (await tx<Blob | undefined>('readonly', s => s.get(id), STORE_ARCHIVOS)) ?? null
  } catch {
    return null
  }
}

export async function borrarArchivo(id: string): Promise<void> {
  try {
    await tx('readwrite', s => s.delete(id), STORE_ARCHIVOS)
  } catch { /* ignore */ }
}

/* ---- Expediente fiscal ----
   A diferencia del snapshot, aquí los errores SÍ se propagan: perder en
   silencio una importación de 500 facturas es peor que avisar. */

export async function leerExpediente(clienteId: string): Promise<ExpedienteFiscal | null> {
  try {
    return (await tx<ExpedienteFiscal | undefined>('readonly', s => s.get(clienteId), STORE_FISCAL)) ?? null
  } catch {
    return null
  }
}

export async function guardarExpediente(exp: ExpedienteFiscal): Promise<void> {
  await tx('readwrite', s => s.put(exp, exp.clienteId), STORE_FISCAL)
}

const llaveXml = (clienteId: string, cfdiId: string) => `${clienteId}:${cfdiId}`
/** Todas las llaves de un cliente: "id:" hasta "id:\uffff". */
const rangoCliente = (clienteId: string) => IDBKeyRange.bound(`${clienteId}:`, `${clienteId}:\uffff`)

/** Guarda varios XML en una sola transacción: una por archivo haría la
 *  importación de un lote grande innecesariamente lenta. */
export async function guardarXmls(clienteId: string, xmls: { id: string; xml: string }[]): Promise<void> {
  if (!xmls.length) return
  const db = await abrir()
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction(STORE_XML, 'readwrite')
    const st = t.objectStore(STORE_XML)
    for (const x of xmls) st.put(x.xml, llaveXml(clienteId, x.id))
    t.oncomplete = () => resolve()
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error)
  })
}

export async function leerXml(clienteId: string, cfdiId: string): Promise<string | null> {
  try {
    return (await tx<string | undefined>('readonly', s => s.get(llaveXml(clienteId, cfdiId)), STORE_XML)) ?? null
  } catch {
    return null
  }
}

export async function borrarXml(clienteId: string, cfdiId: string): Promise<void> {
  try {
    await tx('readwrite', s => s.delete(llaveXml(clienteId, cfdiId)), STORE_XML)
  } catch { /* ya no estaba */ }
}

/** Borra el expediente y los XML de un cliente (al eliminarlo, o al vaciar su
 *  almacén de CFDI con `soloXml`). */
export async function borrarFiscal(clienteId: string, { soloXml = false } = {}): Promise<void> {
  try {
    await tx('readwrite', s => s.delete(rangoCliente(clienteId)), STORE_XML)
    if (!soloXml) await tx('readwrite', s => s.delete(clienteId), STORE_FISCAL)
  } catch { /* nada que borrar */ }
}

/* ---- Sincronía entre pestañas del mismo navegador ---- */
let canal: BroadcastChannel | null = null
const obtenerCanal = () => {
  if (!canal && typeof BroadcastChannel !== 'undefined') canal = new BroadcastChannel(CANAL)
  return canal
}
const avisar = () => obtenerCanal()?.postMessage('cambio')

/** Llama a `fn` cuando OTRA pestaña guarda cambios. Devuelve la baja. */
export function suscribir(fn: () => void): () => void {
  const c = obtenerCanal()
  if (!c) return () => {}
  const handler = () => fn()
  c.addEventListener('message', handler)
  return () => c.removeEventListener('message', handler)
}

/* ---- Sesión (sobrevive al refresco) ---- */
export const leerSesion = (): string | null => {
  try { return localStorage.getItem(SESION_KEY) } catch { return null }
}
export const escribirSesion = (id: string | null) => {
  try { id ? localStorage.setItem(SESION_KEY, id) : localStorage.removeItem(SESION_KEY) } catch { /* ignore */ }
}
