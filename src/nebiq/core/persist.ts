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

const DB_NAME = 'nebiq'
const DB_VERSION = 2
const STORE = 'estado'
/** Los binarios de los documentos van en su propio almacén: si vivieran en el
 *  snapshot, cada cambio de estado reescribiría todos los archivos. */
const STORE_ARCHIVOS = 'archivos'
const KEY = 'snapshot'
const CANAL = 'nebiq-datos'
const SESION_KEY = 'nebiq_sesion'

/** Versión del snapshot. SÚBELA al agregar una colección nueva al estado: es lo
 *  que permite sembrarla en las instalaciones que ya tenían datos guardados.
 *  Sin esto, un módulo nuevo queda vacío para siempre en esos navegadores, y no
 *  hay forma de distinguir "nunca tuvo datos" de "el usuario los borró".
 *  Las migraciones viven en `migrar()` (store.tsx). */
export const SNAPSHOT_VERSION = 2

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
