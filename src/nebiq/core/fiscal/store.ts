// ============================================================
//  ESTADO FISCAL — el expediente de CFDI de cada cliente.
//
//  No pasa por el reducer general a propósito (ver `fiscal/types.ts`): cada
//  expediente se carga bajo demanda, se guarda por separado y se comparte entre
//  componentes con un caché a nivel de módulo + `useSyncExternalStore`.
//
//  Los cambios se escriben con un retraso corto (`RETRASO_GUARDADO`) para que
//  una ráfaga de clasificaciones no reescriba el expediente veinte veces. Las
//  importaciones, en cambio, se guardan al momento y avisan si fallan.
// ============================================================
import * as React from 'react'
import type { Cliente } from '../types'
import type { Cfdi, ExpedienteFiscal, ResumenCarga } from './types'
import { CfdiInvalido, origenPara, parsearCfdi } from './parser'
import { clasificarNuevos } from './reglas'
import { borrarFiscal, borrarXml, guardarExpediente, guardarXmls, leerExpediente } from '../persist'

export const EXPEDIENTE_VERSION = 3
const RETRASO_GUARDADO = 400

interface Entrada {
  exp: ExpedienteFiscal | null
  cargando: boolean
  /** Último error al guardar: se muestra hasta que un guardado sale bien. */
  error?: string
}

const cache = new Map<string, Entrada>()
const oyentes = new Set<() => void>()
const pendientes = new Map<string, ReturnType<typeof setTimeout>>()
const avisar = () => oyentes.forEach(f => f())

const vacio = (clienteId: string): ExpedienteFiscal => ({
  clienteId, v: EXPEDIENTE_VERSION, cfdi: [], reglas: { ingresos: [], gastos: [] }, cuentas: [], papeles: {},
})

/** Pone al día un expediente guardado con un formato anterior.
 *  v1 → v2: llegaron las reglas y el catálogo de cuentas.
 *  v2 → v3: llegaron los papeles de trabajo de ISR e IVA. */
function migrar(guardado: ExpedienteFiscal | null, clienteId: string): ExpedienteFiscal {
  if (!guardado) return vacio(clienteId)
  const base = vacio(clienteId)
  return {
    ...base,
    ...guardado,
    reglas: { ...base.reglas, ...guardado.reglas },
    cuentas: guardado.cuentas ?? [],
    papeles: guardado.papeles ?? {},
    v: EXPEDIENTE_VERSION,
  }
}

function poner(clienteId: string, e: Entrada) {
  cache.set(clienteId, e)
  avisar()
}

async function cargar(clienteId: string) {
  poner(clienteId, { exp: null, cargando: true })
  const exp = migrar(await leerExpediente(clienteId), clienteId)
  poner(clienteId, { exp, cargando: false })
}

async function escribir(exp: ExpedienteFiscal) {
  try {
    await guardarExpediente(exp)
    const e = cache.get(exp.clienteId)
    if (e?.error) poner(exp.clienteId, { ...e, error: undefined })
  } catch (err) {
    const e = cache.get(exp.clienteId)
    const motivo = err instanceof DOMException && err.name === 'QuotaExceededError'
      ? 'El navegador se quedó sin espacio para guardar el expediente.'
      : 'No se pudo guardar el expediente en este navegador.'
    if (e) poner(exp.clienteId, { ...e, error: motivo })
  }
}

function programarGuardado(exp: ExpedienteFiscal) {
  clearTimeout(pendientes.get(exp.clienteId))
  pendientes.set(exp.clienteId, setTimeout(() => {
    pendientes.delete(exp.clienteId)
    void escribir(exp)
  }, RETRASO_GUARDADO))
}

/** Aplica un cambio inmutable al expediente y lo agenda para guardarse. */
export function actualizarExpediente(clienteId: string, fn: (e: ExpedienteFiscal) => ExpedienteFiscal) {
  const e = cache.get(clienteId)
  if (!e?.exp) return
  const exp = fn(e.exp)
  poner(clienteId, { ...e, exp })
  programarGuardado(exp)
}

/** El expediente de un cliente. `exp` es null mientras carga. */
export function useExpediente(clienteId: string | undefined) {
  const entrada = React.useSyncExternalStore(
    React.useCallback(f => { oyentes.add(f); return () => { oyentes.delete(f) } }, []),
    () => (clienteId ? cache.get(clienteId) : undefined),
  )
  React.useEffect(() => {
    if (clienteId && !cache.has(clienteId)) void cargar(clienteId)
  }, [clienteId])

  const actualizar = React.useCallback(
    (fn: (e: ExpedienteFiscal) => ExpedienteFiscal) => { if (clienteId) actualizarExpediente(clienteId, fn) },
    [clienteId],
  )
  return { exp: entrada?.exp ?? null, cargando: !entrada || entrada.cargando, error: entrada?.error, actualizar }
}

/* ============================================================
   IMPORTACIÓN
   ============================================================ */

let n = 0
const idCfdi = () => `cf-${Date.now().toString(36)}${(++n).toString(36)}`

/** Importa un lote de XML al expediente del cliente. Los duplicados (mismo
 *  UUID) y los que no son del cliente se cuentan pero no se agregan. */
export async function importarXmls(cliente: Cliente, archivos: File[]): Promise<ResumenCarga> {
  const e = cache.get(cliente.id)
  const exp = e?.exp ?? migrar(await leerExpediente(cliente.id), cliente.id)
  const vistos = new Set(exp.cfdi.map(c => c.uuid))
  const resumen: ResumenCarga = { nuevos: 0, duplicados: 0, ajenos: 0, errores: [] }
  const nuevos: Cfdi[] = []
  const xmls: { id: string; xml: string }[] = []
  const ahora = new Date().toISOString()

  const leidos = await Promise.all(archivos.map(async f => ({ f, texto: await f.text().catch(() => null) })))
  for (const { f, texto } of leidos) {
    if (texto == null) { resumen.errores.push({ archivo: f.name, motivo: 'No se pudo leer el archivo.' }); continue }
    try {
      const p = parsearCfdi(texto, f.name)
      const origen = origenPara(cliente.rfc, p)
      if (!origen) { resumen.ajenos++; continue }
      if (vistos.has(p.uuid)) { resumen.duplicados++; continue }
      vistos.add(p.uuid)
      const cfdi: Cfdi = {
        ...p,
        id: idCfdi(),
        origen,
        ...(origen === 'emitido' ? { clasifIngreso: 'pendiente' as const } : { clasifGasto: 'pendiente' as const }),
        modoClasif: 'automatica',
        importadoEl: ahora,
      }
      nuevos.push(cfdi)
      xmls.push({ id: cfdi.id, xml: texto })
    } catch (err) {
      resumen.errores.push({
        archivo: f.name,
        motivo: err instanceof CfdiInvalido ? err.message : 'No se pudo interpretar el XML.',
      })
    }
  }

  if (nuevos.length) {
    // Los nuevos entran ya clasificados con las reglas vigentes.
    const final: ExpedienteFiscal = { ...exp, cfdi: [...exp.cfdi, ...clasificarNuevos(nuevos, exp.reglas)] }
    // Primero los XML: si fallan, el expediente no queda apuntando a nada.
    await guardarXmls(cliente.id, xmls)
    await guardarExpediente(final)
    clearTimeout(pendientes.get(cliente.id))
    poner(cliente.id, { exp: final, cargando: false })
  }
  resumen.nuevos = nuevos.length
  return resumen
}

/** Quita un CFDI del expediente junto con su XML. */
export function eliminarCfdi(clienteId: string, cfdiId: string) {
  actualizarExpediente(clienteId, e => ({ ...e, cfdi: e.cfdi.filter(c => c.id !== cfdiId) }))
  void borrarXml(clienteId, cfdiId)
}

/** Vacía el almacén de CFDI del cliente (conserva lo demás del expediente). */
export async function vaciarCfdi(clienteId: string) {
  const e = cache.get(clienteId)
  if (!e?.exp) return
  const exp = { ...e.exp, cfdi: [] }
  clearTimeout(pendientes.get(clienteId))
  await borrarFiscal(clienteId, { soloXml: true })
  await guardarExpediente(exp)
  poner(clienteId, { exp, cargando: false })
}

/** Borra todo lo fiscal del cliente. Se llama al eliminar el cliente. */
export async function borrarExpediente(clienteId: string) {
  clearTimeout(pendientes.get(clienteId))
  cache.delete(clienteId)
  await borrarFiscal(clienteId)
  avisar()
}
