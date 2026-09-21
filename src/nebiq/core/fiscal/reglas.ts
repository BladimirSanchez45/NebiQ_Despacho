// ============================================================
//  CLASIFICACIÓN — reglas automáticas, clasificación manual y catálogo de
//  cuentas. Todo son funciones puras sobre `ExpedienteFiscal`: las vistas las
//  pasan a `actualizar()` del store y ahí se guardan.
//
//  Cómo decide una clasificación:
//    1. Si el CFDI se clasificó a mano (`modoClasif: 'manual'`), se respeta.
//    2. Si no, gana la PRIMERA regla activa del módulo cuyas condiciones se
//       cumplen todas (el orden del arreglo es la prioridad).
//    3. Sin regla que coincida, queda «Pendiente».
//
//  Solo se clasifican los tipos I (facturas) y E (notas de crédito): pagos,
//  nómina y traslados no son ingreso ni gasto por sí mismos.
// ============================================================
import type {
  Cfdi, ClasifGasto, ClasifIngreso, CondicionRegla, Cuenta, ExpedienteFiscal, ModuloRegla, OperadorRegla, Regla,
} from './types'
import { TIPO_CFDI_LABELS, aMxn, etiquetaCampo } from './format'

/* ============================================================
   CAMPOS Y OPERADORES
   ============================================================ */

type Lector = (c: Cfdi) => (string | number | undefined)[]
const de = (f: (c: Cfdi) => string | number | undefined): Lector => c => [f(c)]
const conceptos = (k: string): Lector => c => c.conceptos.map(q => q[k])

/** Campos con nombre para las condiciones. Los de listas (conceptos,
 *  impuestos) devuelven un valor por elemento. Además de estos, cualquier
 *  atributo del XML se usa como "xml:<ruta>". */
export const CAMPOS_REGLA: { clave: string; label: string; leer: Lector; numerico?: boolean }[] = [
  { clave: 'rfc_contraparte', label: 'RFC de la contraparte', leer: de(c => (c.origen === 'emitido' ? c.rfcReceptor : c.rfcEmisor)) },
  { clave: 'nombre_contraparte', label: 'Nombre de la contraparte', leer: de(c => (c.origen === 'emitido' ? c.nombreReceptor : c.nombreEmisor)) },
  { clave: 'descripcion', label: 'Descripción del concepto', leer: conceptos('Descripcion') },
  { clave: 'clave_prodserv', label: 'Clave de producto o servicio', leer: conceptos('ClaveProdServ') },
  { clave: 'clave_unidad', label: 'Clave de unidad', leer: conceptos('ClaveUnidad') },
  { clave: 'objeto_imp', label: 'Objeto de impuesto', leer: conceptos('ObjetoImp') },
  { clave: 'tipo', label: 'Tipo de comprobante', leer: c => [c.tipo, TIPO_CFDI_LABELS[c.tipo]] },
  { clave: 'uso_cfdi', label: 'Uso CFDI', leer: de(c => c.usoCfdi) },
  { clave: 'metodo_pago', label: 'Método de pago', leer: de(c => c.metodoPago) },
  { clave: 'forma_pago', label: 'Forma de pago', leer: de(c => c.formaPago) },
  { clave: 'moneda', label: 'Moneda', leer: de(c => c.moneda) },
  { clave: 'regimen_emisor', label: 'Régimen del emisor', leer: de(c => c.regimenEmisor) },
  { clave: 'regimen_receptor', label: 'Régimen del receptor', leer: de(c => c.regimenReceptor) },
  { clave: 'serie', label: 'Serie', leer: de(c => c.serie) },
  { clave: 'folio', label: 'Folio', leer: de(c => c.folio) },
  // Los importes se comparan en pesos: «total mayor que 5000» se piensa en MXN
  // aunque la factura venga en dólares.
  { clave: 'subtotal', label: 'Subtotal en pesos', leer: de(c => aMxn(c, c.subtotal)), numerico: true },
  { clave: 'total', label: 'Total en pesos', leer: de(c => aMxn(c, c.total)), numerico: true },
  { clave: 'imp_trasladado', label: 'Impuesto trasladado (001/002/003)', leer: c => c.traslados.map(t => t.impuesto) },
  { clave: 'imp_retenido', label: 'Impuesto retenido (001/002)', leer: c => c.retenciones.map(t => t.impuesto) },
]
const PREFIJO_XML = 'xml:'
const campoPorClave = new Map(CAMPOS_REGLA.map(c => [c.clave, c]))

export const etiquetaCampoRegla = (clave: string) =>
  campoPorClave.get(clave)?.label ?? (clave.startsWith(PREFIJO_XML) ? `XML › ${etiquetaCampo(clave.slice(PREFIJO_XML.length))}` : clave)

export const campoXml = (ruta: string) => PREFIJO_XML + ruta

export const OPERADORES: Record<OperadorRegla, string> = {
  contiene: 'contiene', no_contiene: 'no contiene', igual: 'es igual a', distinto: 'no es igual a',
  empieza: 'empieza con', termina: 'termina con', mayor: 'es mayor que', menor: 'es menor que',
}
/** Los negativos exigen que TODOS los valores cumplan (ningún concepto
 *  contiene X); los positivos, que al menos uno cumpla. */
const NEGATIVOS: OperadorRegla[] = ['no_contiene', 'distinto']

/** Sin acentos, sin espacios dobles y en mayúsculas: "Gasolina  magna" = "GASOLINA MAGNA". */
const norm = (s: unknown) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase()

function valores(c: Cfdi, campo: string): (string | number)[] {
  const def = campoPorClave.get(campo)
  const crudos = def ? def.leer(c)
    : campo.startsWith(PREFIJO_XML) ? [c.campos[campo.slice(PREFIJO_XML.length)]]
      : []
  return crudos.filter((v): v is string | number => v != null && v !== '')
}

function compara(v: string | number, op: OperadorRegla, objetivo: string): boolean {
  if (op === 'mayor' || op === 'menor') {
    const a = Number(v), b = Number(objetivo)
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false
    return op === 'mayor' ? a > b : a < b
  }
  const a = norm(v), b = norm(objetivo)
  switch (op) {
    case 'contiene': return a.includes(b)
    case 'no_contiene': return !a.includes(b)
    case 'igual': return a === b
    case 'distinto': return a !== b
    case 'empieza': return a.startsWith(b)
    case 'termina': return a.endsWith(b)
  }
}

export function cumpleCondicion(c: Cfdi, cond: CondicionRegla): boolean {
  const vs = valores(c, cond.campo)
  // Un campo vacío solo cumple las condiciones negativas ("no contiene X").
  if (!vs.length) return NEGATIVOS.includes(cond.operador)
  return NEGATIVOS.includes(cond.operador)
    ? vs.every(v => compara(v, cond.operador, cond.valor))
    : vs.some(v => compara(v, cond.operador, cond.valor))
}

export const cumpleRegla = (c: Cfdi, r: Regla) =>
  r.activa && r.condiciones.length > 0 && r.condiciones.every(q => cumpleCondicion(c, q))

/* ============================================================
   APLICAR
   ============================================================ */

export const ORIGEN_DE: Record<ModuloRegla, Cfdi['origen']> = { ingresos: 'emitido', gastos: 'recibido' }
export const clasificable = (c: Cfdi) => c.tipo === 'I' || c.tipo === 'E'
export const moduloDe = (c: Cfdi): ModuloRegla => (c.origen === 'emitido' ? 'ingresos' : 'gastos')

/** Clasificación automática de un CFDI con las reglas dadas. No toca los manuales. */
function clasificarUno(c: Cfdi, reglas: Regla[]): Cfdi {
  if (c.modoClasif === 'manual' || !clasificable(c)) return c
  const r = reglas.find(x => cumpleRegla(c, x))
  if (c.origen === 'emitido') {
    const v = (r?.resultado ?? 'pendiente') as ClasifIngreso
    if (c.clasifIngreso === v && c.reglaId === r?.id) return c
    return { ...c, clasifIngreso: v, reglaId: r?.id }
  }
  const v = (r?.resultado ?? 'pendiente') as ClasifGasto
  const cuentaId = r?.cuentaId
  if (c.clasifGasto === v && c.reglaId === r?.id && c.cuentaId === cuentaId) return c
  return { ...c, clasifGasto: v, reglaId: r?.id, cuentaId }
}

/** Vuelve a correr las reglas de un módulo (o de los dos) sobre todos los CFDI
 *  automáticos. Devuelve también cuántos cambiaron, para avisarlo. */
export function aplicarReglas(exp: ExpedienteFiscal, modulo?: ModuloRegla): { exp: ExpedienteFiscal; cambios: number } {
  let cambios = 0
  const cfdi = exp.cfdi.map(c => {
    const m = moduloDe(c)
    if (modulo && m !== modulo) return c
    const nuevo = clasificarUno(c, exp.reglas[m])
    if (nuevo !== c) cambios++
    return nuevo
  })
  return { exp: cambios ? { ...exp, cfdi } : exp, cambios }
}

/** Clasifica los CFDI recién importados con las reglas vigentes. */
export const clasificarNuevos = (lista: Cfdi[], reglas: ExpedienteFiscal['reglas']) =>
  lista.map(c => clasificarUno(c, reglas[moduloDe(c)]))

/* ============================================================
   CLASIFICACIÓN MANUAL
   ============================================================ */

export function clasificarManual(
  exp: ExpedienteFiscal, ids: string[], valor: ClasifIngreso | ClasifGasto, cuentaId?: string,
): ExpedienteFiscal {
  const set = new Set(ids)
  return {
    ...exp,
    cfdi: exp.cfdi.map(c => {
      if (!set.has(c.id) || !clasificable(c)) return c
      const base = { ...c, modoClasif: 'manual' as const, reglaId: undefined }
      return c.origen === 'emitido'
        ? { ...base, clasifIngreso: valor as ClasifIngreso }
        // Sin cuenta elegida se conserva la que ya tenía.
        : { ...base, clasifGasto: valor as ClasifGasto, cuentaId: cuentaId ?? c.cuentaId }
    }),
  }
}

/** Regresa CFDI manuales a automáticos y les vuelve a correr las reglas. */
export function quitarManual(exp: ExpedienteFiscal, ids: string[]): ExpedienteFiscal {
  const set = new Set(ids)
  return {
    ...exp,
    cfdi: exp.cfdi.map(c => {
      if (!set.has(c.id) || c.modoClasif !== 'manual') return c
      return clasificarUno({ ...c, modoClasif: 'automatica', cuentaId: undefined }, exp.reglas[moduloDe(c)])
    }),
  }
}

/* ============================================================
   REGLAS
   ============================================================ */

const conReglas = (exp: ExpedienteFiscal, modulo: ModuloRegla, reglas: Regla[]) =>
  aplicarReglas({ ...exp, reglas: { ...exp.reglas, [modulo]: reglas } }, modulo)

export function guardarRegla(exp: ExpedienteFiscal, modulo: ModuloRegla, regla: Regla) {
  const lista = exp.reglas[modulo]
  const i = lista.findIndex(r => r.id === regla.id)
  return conReglas(exp, modulo, i < 0 ? [...lista, regla] : lista.map(r => (r.id === regla.id ? regla : r)))
}

export const eliminarRegla = (exp: ExpedienteFiscal, modulo: ModuloRegla, id: string) =>
  conReglas(exp, modulo, exp.reglas[modulo].filter(r => r.id !== id))

export const alternarRegla = (exp: ExpedienteFiscal, modulo: ModuloRegla, id: string) =>
  conReglas(exp, modulo, exp.reglas[modulo].map(r => (r.id === id ? { ...r, activa: !r.activa } : r)))

/** Sube (-1) o baja (+1) la prioridad de una regla. */
export function moverRegla(exp: ExpedienteFiscal, modulo: ModuloRegla, id: string, dir: -1 | 1) {
  const lista = [...exp.reglas[modulo]]
  const i = lista.findIndex(r => r.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= lista.length) return { exp, cambios: 0 }
  ;[lista[i], lista[j]] = [lista[j], lista[i]]
  return conReglas(exp, modulo, lista)
}

/** CFDI del módulo que cumplen la regla, sin importar su estado actual.
 *  Sirve para la vista previa del formulario. */
export const coincidencias = (exp: ExpedienteFiscal, modulo: ModuloRegla, regla: Regla) =>
  exp.cfdi.filter(c => c.origen === ORIGEN_DE[modulo] && clasificable(c) && cumpleRegla(c, { ...regla, activa: true }))

/* ============================================================
   CUENTAS
   ============================================================ */

export const FORMATO_CUENTA = /^\d{3}-\d{2}-\d{3}$/

export const ordenCuentas = (a: Cuenta, b: Cuenta) => a.numero.localeCompare(b.numero, 'es', { numeric: true })
export const esAgrupadora = (cuentas: Cuenta[], id: string) => cuentas.some(c => c.padreId === id)

/** Ids de todas las subcuentas (a cualquier profundidad) de una cuenta. */
export function descendientes(cuentas: Cuenta[], id: string): Set<string> {
  const out = new Set<string>()
  const pila = [id]
  while (pila.length) {
    const actual = pila.pop()!
    for (const c of cuentas) if (c.padreId === actual && !out.has(c.id)) { out.add(c.id); pila.push(c.id) }
  }
  return out
}

/** Profundidad en el árbol, para sangrar la lista. */
export function nivelCuenta(cuentas: Cuenta[], c: Cuenta): number {
  let n = 0
  let p = c.padreId
  const vistos = new Set<string>()
  while (p && !vistos.has(p)) {
    vistos.add(p)
    n++
    p = cuentas.find(x => x.id === p)?.padreId
  }
  return n
}

/** Lista en orden de árbol: cada padre seguido de sus hijas. */
export function arbolCuentas(cuentas: Cuenta[]): Cuenta[] {
  const ids = new Set(cuentas.map(c => c.id))
  const out: Cuenta[] = []
  const visitar = (padre: string | undefined) => {
    for (const c of cuentas.filter(x => (padre ? x.padreId === padre : !x.padreId || !ids.has(x.padreId))).sort(ordenCuentas)) {
      out.push(c)
      visitar(c.id)
    }
  }
  visitar(undefined)
  return out
}

/** Valida y guarda; devuelve el mensaje de error, o el expediente nuevo. */
export function guardarCuenta(exp: ExpedienteFiscal, cuenta: Cuenta): ExpedienteFiscal | string {
  if (!FORMATO_CUENTA.test(cuenta.numero)) return 'El número debe tener el formato XXX-XX-XXX, por ejemplo 601-49-001.'
  if (!cuenta.nombre.trim()) return 'Escribe el nombre de la cuenta.'
  if (exp.cuentas.some(c => c.id !== cuenta.id && c.numero === cuenta.numero)) return 'Ya existe una cuenta con ese número.'
  if (cuenta.padreId && (cuenta.padreId === cuenta.id || descendientes(exp.cuentas, cuenta.id).has(cuenta.padreId)))
    return 'Una cuenta no puede quedar debajo de sí misma ni de una de sus subcuentas.'
  if (cuenta.padreId && usosCuenta(exp, cuenta.padreId) > 0)
    return 'La cuenta padre ya tiene CFDI o reglas asignadas: una cuenta agrupadora no puede tenerlos.'
  const i = exp.cuentas.findIndex(c => c.id === cuenta.id)
  return { ...exp, cuentas: i < 0 ? [...exp.cuentas, cuenta] : exp.cuentas.map(c => (c.id === cuenta.id ? cuenta : c)) }
}

/** CFDI y reglas que apuntan a la cuenta. */
export const usosCuenta = (exp: ExpedienteFiscal, id: string) =>
  exp.cfdi.filter(c => c.cuentaId === id).length + exp.reglas.gastos.filter(r => r.cuentaId === id).length

export function eliminarCuenta(exp: ExpedienteFiscal, id: string): ExpedienteFiscal | string {
  if (esAgrupadora(exp.cuentas, id)) return 'Tiene subcuentas: elimínalas o muévelas primero.'
  if (usosCuenta(exp, id)) return 'Está asignada a CFDI o a reglas: reasígnalos primero.'
  return { ...exp, cuentas: exp.cuentas.filter(c => c.id !== id) }
}
