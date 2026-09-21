// ============================================================
//  INGRESOS / GASTOS — clasificación de los CFDI del periodo.
//
//  Una sola vista para los dos módulos: ingresos muestra las facturas y notas
//  de crédito EMITIDAS; gastos, las RECIBIDAS (con su cuenta contable).
// ============================================================
import * as React from 'react'
import type { Cfdi, ExpedienteFiscal, ModuloRegla } from '../../core/fiscal/types'
import {
  TIPO_CFDI_LABELS, TONO_CLASIF, aMxn, clasificacion, clasificacionLabel, contraparte, dinero, dineroCfdi, enPeriodo,
  fechaCfdi, ivaTrasladado, periodoLabel, type Periodo,
} from '../../core/fiscal/format'
import { ORIGEN_DE, clasificable } from '../../core/fiscal/reglas'
import { Badge, Btn, Card, Empty, IconBtn, KPI, Search, Select } from '../../core/ui'
import { RESULTADOS } from './reglas'
import { ClasificarModal } from './clasificar'
import { CfdiDetalle } from './detalle'

const POR_PAGINA = 50
const neto = (c: Cfdi) => aMxn(c, Math.max(0, c.subtotal - c.descuento))

export function ClasificacionTab({ exp, periodo, modulo }: { exp: ExpedienteFiscal; periodo: Periodo; modulo: ModuloRegla }) {
  const [q, setQ] = React.useState('')
  const [clasif, setClasif] = React.useState('')
  const [modo, setModo] = React.useState('')
  const [cuenta, setCuenta] = React.useState('')
  const [pagina, setPagina] = React.useState(1)
  const [sel, setSel] = React.useState<Set<string>>(new Set())
  const [clasificar, setClasificar] = React.useState<Cfdi[] | null>(null)
  const [abierto, setAbierto] = React.useState<Cfdi | null>(null)
  const gastos = modulo === 'gastos'

  const delPeriodo = React.useMemo(
    () => exp.cfdi.filter(c => c.origen === ORIGEN_DE[modulo] && clasificable(c) && enPeriodo(c.fecha, periodo)),
    [exp.cfdi, modulo, periodo],
  )
  const filtrados = React.useMemo(() => {
    const t = q.trim().toLowerCase()
    return delPeriodo
      .filter(c => {
        if (clasif && clasificacion(c) !== clasif) return false
        if (modo && c.modoClasif !== modo) return false
        if (cuenta === '-' ? !!c.cuentaId : cuenta && c.cuentaId !== cuenta) return false
        if (t) {
          const cp = contraparte(c)
          const heno = [c.uuid, cp.rfc, cp.nombre, c.folio, ...c.conceptos.map(x => x.Descripcion)].join(' ').toLowerCase()
          if (!heno.includes(t)) return false
        }
        return true
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
  }, [delPeriodo, q, clasif, modo, cuenta])

  // Cambiar filtros regresa a la primera página y suelta la selección:
  // accionar sobre filas que ya no se ven sería una sorpresa.
  React.useEffect(() => { setPagina(1); setSel(new Set()) }, [q, clasif, modo, cuenta, periodo, modulo])

  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))
  const pag = Math.min(pagina, paginas)
  const visibles = filtrados.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA)
  const todosVisibles = visibles.length > 0 && visibles.every(c => sel.has(c.id))
  const alternar = (id: string) => setSel(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const alternarVisibles = () => setSel(s => {
    const n = new Set(s)
    visibles.forEach(c => (todosVisibles ? n.delete(c.id) : n.add(c.id)))
    return n
  })

  const cuentaDe = (id?: string) => exp.cuentas.find(c => c.id === id)
  const porClasif = (k: string) => delPeriodo.filter(c => clasificacion(c) === k)
  const [positivo, negativo] = gastos ? ['deducible', 'no_deducible'] : ['acumulable', 'no_acumulable']

  return (
    <div>
      <div className="kpi-grid">
        <KPI label="Pendientes" value={porClasif('pendiente').length} icon="reloj" foot="sin clasificar en el periodo" />
        <KPI label={RESULTADOS[modulo][positivo]} value={porClasif(positivo).length} icon="check"
          foot={`${dinero(porClasif(positivo).reduce((a, c) => a + neto(c), 0))} sin IVA`} />
        <KPI label={RESULTADOS[modulo][negativo]} value={porClasif(negativo).length} icon="cerrar"
          foot={gastos ? `${porClasif('personal').length} erogaciones personales aparte` : 'no suman al ingreso'} />
        <KPI label={gastos ? 'Recibidos del periodo' : 'Emitidos del periodo'} value={dinero(delPeriodo.reduce((a, c) => a + neto(c), 0))}
          icon="factura" foot={`${delPeriodo.length} CFDI · ${periodoLabel(periodo)}`} />
      </div>

      <div className="filters">
        <Search value={q} onChange={setQ} placeholder="Buscar por UUID, RFC, nombre, folio o concepto…" />
        <Select value={clasif} onChange={e => setClasif(e.target.value)}>
          <option value="">Todas las clasificaciones</option>
          {Object.entries(RESULTADOS[modulo]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select value={modo} onChange={e => setModo(e.target.value)}>
          <option value="">Por regla y a mano</option>
          <option value="automatica">Por regla</option>
          <option value="manual">A mano</option>
        </Select>
        {gastos && (
          <Select value={cuenta} onChange={e => setCuenta(e.target.value)}>
            <option value="">Todas las cuentas</option>
            <option value="-">Sin cuenta</option>
            {[...exp.cuentas].sort((a, b) => a.numero.localeCompare(b.numero)).map(c => <option key={c.id} value={c.id}>{c.numero} · {c.nombre}</option>)}
          </Select>
        )}
      </div>

      {sel.size > 0 && (
        <div className="sel-bar">
          {sel.size} {sel.size === 1 ? 'CFDI seleccionado' : 'CFDI seleccionados'}
          <Btn variant="primary" icon="editar" className="!h-8" onClick={() => setClasificar(exp.cfdi.filter(c => sel.has(c.id)))}>Clasificar</Btn>
          <Btn className="!h-8" onClick={() => setSel(new Set())}>Quitar selección</Btn>
        </div>
      )}

      <Card pad={false}>
        <div className="tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th className="chk"><input type="checkbox" checked={todosVisibles} onChange={alternarVisibles} title="Seleccionar la página" /></th>
                <th>Fecha</th><th>Tipo</th><th>{gastos ? 'Emisor' : 'Receptor'}</th>
                <th className="num">Subtotal</th><th className="num">IVA</th><th className="num">Total</th>
                <th>Clasificación</th>{gastos && <th>Cuenta</th>}<th className="right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map(c => {
                const cp = contraparte(c)
                const cl = clasificacion(c)
                const regla = c.reglaId ? exp.reglas[modulo].find(r => r.id === c.reglaId) : undefined
                const cta = cuentaDe(c.cuentaId)
                return (
                  <tr key={c.id} className="fila-click" onClick={() => setAbierto(c)}>
                    <td className="chk" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={sel.has(c.id)} onChange={() => alternar(c.id)} />
                    </td>
                    <td className="text-tx-2">{fechaCfdi(c.fecha).slice(0, 10)}</td>
                    <td>{TIPO_CFDI_LABELS[c.tipo]}{c.metodoPago && <span className="text-tx-3"> · {c.metodoPago}</span>}</td>
                    <td>
                      <div className="k truncate max-w-[280px]">{cp.nombre || '—'}</div>
                      <div className="rfc text-[12px]">{cp.rfc}</div>
                    </td>
                    <td className="num">{dineroCfdi(c.subtotal, c.moneda)}</td>
                    <td className="num">{dineroCfdi(ivaTrasladado(c), c.moneda)}</td>
                    <td className="num k">{dineroCfdi(c.total, c.moneda)}</td>
                    <td>
                      <Badge tono={TONO_CLASIF[cl]}>{clasificacionLabel(c)}</Badge>
                      <div className="text-[11.8px] text-tx-3 mt-1 truncate max-w-[200px]">
                        {c.modoClasif === 'manual' ? 'A mano' : regla ? `Regla: ${regla.nombre}` : 'Sin regla'}
                      </div>
                    </td>
                    {gastos && <td className="text-[12.8px]">{cta ? <><span className="mono">{cta.numero}</span> {cta.nombre}</> : <span className="text-tx-3">—</span>}</td>}
                    <td className="right" onClick={e => e.stopPropagation()}>
                      <div className="row-actions">
                        <IconBtn icon="editar" title="Clasificar" onClick={() => setClasificar([c])} />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {filtrados.length === 0 && (
          <Empty icon="factura">
            {delPeriodo.length === 0
              ? `No hay CFDI ${gastos ? 'recibidos' : 'emitidos'} en ${periodoLabel(periodo)}`
              : 'Ningún CFDI coincide con los filtros'}
          </Empty>
        )}
        {filtrados.length > POR_PAGINA && (
          <div className="pager">
            <span>{(pag - 1) * POR_PAGINA + 1}–{Math.min(pag * POR_PAGINA, filtrados.length)} de {filtrados.length} CFDI</span>
            <div className="pager-btns">
              <IconBtn icon="chevron" className="rotate-90" title="Página anterior" disabled={pag <= 1} onClick={() => setPagina(pag - 1)} />
              <span className="px-1.5">Página {pag} de {paginas}</span>
              <IconBtn icon="chevron" className="-rotate-90" title="Página siguiente" disabled={pag >= paginas} onClick={() => setPagina(pag + 1)} />
            </div>
          </div>
        )}
      </Card>

      {clasificar && (
        <ClasificarModal exp={exp} cfdis={clasificar}
          onClose={() => { setClasificar(null); setSel(new Set()) }} />
      )}
      {abierto && <CfdiDetalle cfdi={abierto} exp={exp} onClose={() => setAbierto(null)} />}
    </div>
  )
}
