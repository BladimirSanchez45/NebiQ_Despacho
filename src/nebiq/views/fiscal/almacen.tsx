// ============================================================
//  ALMACÉN DE CFDI — todos los comprobantes del cliente, con filtros,
//  columnas tomadas de cualquier campo del XML y exportación a CSV.
// ============================================================
import * as React from 'react'
import type { Cfdi, ExpedienteFiscal } from '../../core/fiscal/types'
import {
  TIPO_CFDI_LABELS, TONO_CLASIF, clasificacion, clasificacionLabel, contraparte, dineroCfdi, enPeriodo,
  etiquetaCampo, fechaCfdi, ivaTrasladado, periodoLabel, type Periodo,
} from '../../core/fiscal/format'
import { Badge, Btn, Card, Empty, Field, IconBtn, Input, Search, Select } from '../../core/ui'
import { Icon } from '../../core/icons'
import { CfdiDetalle } from './detalle'

const POR_PAGINA = 50
/** Las columnas extra son una preferencia de quien mira: van a localStorage. */
const LS_COLUMNAS = 'nebiq_almacen_columnas'

const leerColumnas = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(LS_COLUMNAS) ?? '[]')
    return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []
  } catch { return [] }
}
const guardarColumnas = (cols: string[]) => {
  try { localStorage.setItem(LS_COLUMNAS, JSON.stringify(cols)) } catch { /* ignore */ }
}

/** Columnas fijas: [encabezado, valor para CSV]. */
const FIJAS: { k: string; h: string; csv: (c: Cfdi) => string | number }[] = [
  { k: 'fecha', h: 'Fecha', csv: c => c.fecha },
  { k: 'origen', h: 'Origen', csv: c => (c.origen === 'emitido' ? 'Emitido' : 'Recibido') },
  { k: 'tipo', h: 'Tipo', csv: c => TIPO_CFDI_LABELS[c.tipo] },
  { k: 'folio', h: 'Serie y folio', csv: c => [c.serie, c.folio].filter(Boolean).join('-') },
  { k: 'rfc', h: 'RFC contraparte', csv: c => contraparte(c).rfc },
  { k: 'nombre', h: 'Contraparte', csv: c => contraparte(c).nombre },
  { k: 'uuid', h: 'UUID', csv: c => c.uuid },
  { k: 'moneda', h: 'Moneda', csv: c => c.moneda },
  { k: 'subtotal', h: 'Subtotal', csv: c => c.subtotal },
  { k: 'iva', h: 'IVA', csv: c => ivaTrasladado(c) },
  { k: 'total', h: 'Total', csv: c => c.total },
  { k: 'clasif', h: 'Clasificación', csv: c => (c.tipo === 'I' || c.tipo === 'E' ? clasificacionLabel(c) : '') },
]

function exportarCsv(filas: Cfdi[], extra: string[], nombre: string) {
  const enc = [...FIJAS.map(f => f.h), ...extra.map(etiquetaCampo)]
  const cuerpo = filas.map(c => [...FIJAS.map(f => f.csv(c)), ...extra.map(k => c.campos[k] ?? '')])
  const csv = [enc, ...cuerpo]
    .map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\r\n')
  // El BOM hace que Excel abra el UTF-8 con acentos correctos.
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function AlmacenTab({ exp, periodo, rfcCliente }: { exp: ExpedienteFiscal; periodo: Periodo; rfcCliente: string }) {
  const [q, setQ] = React.useState('')
  const [origen, setOrigen] = React.useState('')
  const [tipo, setTipo] = React.useState('')
  const [columnas, setColumnas] = React.useState(leerColumnas)
  const [nuevaCol, setNuevaCol] = React.useState('')
  const [filtrosCol, setFiltrosCol] = React.useState<Record<string, string>>({})
  const [pagina, setPagina] = React.useState(1)
  const [abierto, setAbierto] = React.useState<Cfdi | null>(null)

  const camposDisponibles = React.useMemo(() => {
    const s = new Set<string>()
    for (const c of exp.cfdi) for (const k of Object.keys(c.campos)) s.add(k)
    return [...s].sort()
  }, [exp.cfdi])

  const filtrados = React.useMemo(() => {
    const t = q.trim().toLowerCase()
    const activos = Object.entries(filtrosCol).filter(([k, v]) => v.trim() && columnas.includes(k))
    return exp.cfdi
      .filter(c => {
        if (!enPeriodo(c.fecha, periodo)) return false
        if (origen && c.origen !== origen) return false
        if (tipo && c.tipo !== tipo) return false
        if (t) {
          const heno = [c.uuid, c.rfcEmisor, c.rfcReceptor, c.nombreEmisor, c.nombreReceptor, c.serie, c.folio,
            ...c.conceptos.map(x => x.Descripcion)].join(' ').toLowerCase()
          if (!heno.includes(t)) return false
        }
        return activos.every(([k, v]) => (c.campos[k] ?? '').toLowerCase().includes(v.trim().toLowerCase()))
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
  }, [exp.cfdi, periodo, origen, tipo, q, filtrosCol, columnas])

  // Cualquier cambio de filtro regresa a la primera página.
  React.useEffect(() => setPagina(1), [periodo, origen, tipo, q, filtrosCol])

  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))
  const pag = Math.min(pagina, paginas)
  const visibles = filtrados.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA)

  const setCols = (cols: string[]) => { setColumnas(cols); guardarColumnas(cols) }

  return (
    <div>
      <div className="filters">
        <Search value={q} onChange={setQ} placeholder="Buscar por UUID, RFC, nombre, folio o concepto…" />
        <Select value={origen} onChange={e => setOrigen(e.target.value)}>
          <option value="">Emitidos y recibidos</option>
          <option value="emitido">Emitidos</option>
          <option value="recibido">Recibidos</option>
        </Select>
        <Select value={tipo} onChange={e => setTipo(e.target.value)}>
          <option value="">Todos los tipos</option>
          {Object.entries(TIPO_CFDI_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Btn icon="descargar" disabled={!filtrados.length}
          onClick={() => exportarCsv(filtrados, columnas, `CFDI_${rfcCliente}_${periodoLabel(periodo).replace(/\W+/g, '_')}.csv`)}>
          Exportar CSV
        </Btn>
      </div>

      <Card className="mb-4" title="Columnas adicionales"
        right={<div className="flex items-center gap-2">
          <Select value={nuevaCol} onChange={e => setNuevaCol(e.target.value)} className="w-[300px]">
            <option value="">Elige un campo del XML…</option>
            {camposDisponibles.filter(k => !columnas.includes(k)).map(k => <option key={k} value={k}>{etiquetaCampo(k)}</option>)}
          </Select>
          <Btn icon="mas" disabled={!nuevaCol} onClick={() => { setCols([...columnas, nuevaCol]); setNuevaCol('') }}>Agregar</Btn>
        </div>}>
        {columnas.length === 0
          ? <p className="text-[13px] text-tx-3">Agrega cualquier atributo de los XML como columna, y filtra por él.</p>
          : <>
            <div className="col-chips">
              {columnas.map(k => (
                <span key={k} className="col-chip">
                  {etiquetaCampo(k)}
                  <button type="button" title="Quitar columna" onClick={() => {
                    setCols(columnas.filter(x => x !== k))
                    setFiltrosCol(f => { const { [k]: _, ...resto } = f; return resto })
                  }}><Icon name="cerrar" size={12} /></button>
                </span>
              ))}
            </div>
            <div className="col-filtros">
              {columnas.map(k => (
                <Field key={k} label={etiquetaCampo(k)}>
                  <Input value={filtrosCol[k] ?? ''} placeholder="Filtrar…"
                    onChange={e => setFiltrosCol(f => ({ ...f, [k]: e.target.value }))} />
                </Field>
              ))}
            </div>
          </>}
      </Card>

      <Card pad={false}>
        <div className="tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Fecha</th><th>Tipo</th><th>Contraparte</th><th>UUID</th>
                <th className="num">Subtotal</th><th className="num">IVA</th><th className="num">Total</th>
                <th>Clasificación</th>
                {columnas.map(k => <th key={k}>{etiquetaCampo(k)}</th>)}
              </tr>
            </thead>
            <tbody>
              {visibles.map(c => {
                const cp = contraparte(c)
                const cl = clasificacion(c)
                return (
                  <tr key={c.id} className="fila-click" onClick={() => setAbierto(c)} title="Ver detalle">
                    <td className="text-tx-2">{fechaCfdi(c.fecha).slice(0, 10)}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Badge tono={c.origen === 'emitido' ? 'ok' : 'neutral'}>{c.origen === 'emitido' ? 'E' : 'R'}</Badge>
                        {TIPO_CFDI_LABELS[c.tipo]}{c.metodoPago && c.tipo === 'I' ? <span className="text-tx-3"> · {c.metodoPago}</span> : null}
                      </div>
                    </td>
                    <td>
                      <div className="k truncate max-w-[260px]">{cp.nombre || '—'}</div>
                      <div className="rfc text-[12px]">{cp.rfc}</div>
                    </td>
                    <td className="mono">{c.uuid.slice(0, 8)}…</td>
                    <td className="num">{dineroCfdi(c.subtotal, c.moneda)}</td>
                    <td className="num">{dineroCfdi(ivaTrasladado(c), c.moneda)}</td>
                    <td className="num k">{dineroCfdi(c.total, c.moneda)}</td>
                    <td>{c.tipo === 'I' || c.tipo === 'E' ? <Badge tono={TONO_CLASIF[cl]}>{clasificacionLabel(c)}</Badge> : <span className="text-tx-3">—</span>}</td>
                    {columnas.map(k => <td key={k}>{c.campos[k] ?? ''}</td>)}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {filtrados.length === 0 && (
          <Empty icon="factura">
            {exp.cfdi.length === 0 ? 'Todavía no hay CFDI cargados para este cliente' : `Ningún CFDI coincide con los filtros en ${periodoLabel(periodo)}`}
          </Empty>
        )}
        {filtrados.length > 0 && (
          <div className="pager">
            <span>
              {(pag - 1) * POR_PAGINA + 1}–{Math.min(pag * POR_PAGINA, filtrados.length)} de {filtrados.length} CFDI
              {filtrados.length !== exp.cfdi.length && <> · {exp.cfdi.length} en el almacén</>}
            </span>
            <div className="pager-btns">
              <IconBtn icon="chevron" className="rotate-90" title="Página anterior" disabled={pag <= 1} onClick={() => setPagina(pag - 1)} />
              <span className="px-1.5">Página {pag} de {paginas}</span>
              <IconBtn icon="chevron" className="-rotate-90" title="Página siguiente" disabled={pag >= paginas} onClick={() => setPagina(pag + 1)} />
            </div>
          </div>
        )}
      </Card>

      {abierto && <CfdiDetalle cfdi={abierto} exp={exp} onClose={() => setAbierto(null)} />}
    </div>
  )
}
