// ============================================================
//  PAPEL DE TRABAJO — ISR o IVA RESICO de un mes.
//
//  Mientras no se guarda, se recalcula con cada CFDI que se carga o se
//  reclasifica. Al guardarlo queda CONGELADO: el resultado y su detalle ya no
//  cambian aunque cambien los XML, hasta que alguien lo elimine para rehacerlo.
//  Los ajustes manuales solo se capturan sobre el borrador.
// ============================================================
import * as React from 'react'
import type { Cliente, Declaracion } from '../../core/types'
import type {
  AjustePapel, CalculoIsr as Isr, CalculoIva as Iva, ExpedienteFiscal, ImpuestoPapel, RubroPapel,
} from '../../core/fiscal/types'
import {
  TARIFA_RESICO_PF, agregarAjuste, archivarPapel, calcularIsr, calcularIva, clavePeriodo, eliminarPapel, guardarPapel,
  marcarRevisado, quitarAjuste, restaurarPapel,
} from '../../core/fiscal/calculo'
import {
  abrirComplementaria, aplicadoDesde, bloqueoPorSaldo, cancelarComplementaria, compAbierta, conResultado, declaracionDe,
  esAntecedente, estadoDecl, nuevaDeclaracion, registrarPresentacion, saldoAplicadoEn, saldosParaAplicar, vigente,
} from '../../core/fiscal/declaraciones'
import { MESES_LARGOS, dinero, fechaCfdi, pesosMx } from '../../core/fiscal/format'
import { actualizarExpediente } from '../../core/fiscal/store'
import { fmtFecha, sel, uid, useStore } from '../../core/store'
import { Badge, Btn, Card, Confirm, Empty, Field, IconBtn, Input, Modal, Select } from '../../core/ui'
import { Icon } from '../../core/icons'
import { PresentacionModal, SaldosModal } from './presentacion'

/** Un renglón de la hoja. Con `rubro` se abre su detalle; con `ajustable`,
 *  además admite ajustes manuales. */
interface Linea {
  label: string
  valor: number
  formato?: 'pesos' | 'tasa'
  signo?: '+' | '−' | '='
  rubro?: RubroPapel
  ajustable?: string
  total?: boolean
  info?: boolean
  ayuda?: string
  /** Abre algo que no es un rubro (la tarifa del ISR). */
  abrir?: () => void
}

function lineasIsr(c: Isr, verTarifa: () => void): Linea[] {
  return [
    { label: 'Ingresos cobrados de facturas PUE', signo: '+', valor: c.pue.total, rubro: c.pue, ajustable: 'pue', ayuda: 'Facturas de contado emitidas en el mes, sin IVA. No incluye las clasificadas como no acumulables.' },
    { label: 'Ingresos cobrados de facturas PPD', signo: '+', valor: c.ppd.total, rubro: c.ppd, ajustable: 'ppd', ayuda: 'Lo cobrado en el mes según los complementos de pago, sin IVA.' },
    { label: 'Descuentos, devoluciones y bonificaciones', signo: '−', valor: c.egresos.total, rubro: c.egresos, ajustable: 'egresos', ayuda: 'Notas de crédito emitidas en el mes, sin IVA.' },
    { label: 'Total de ingresos efectivamente cobrados', signo: '=', valor: c.ingresos, total: true },
    { label: 'Tasa aplicable', valor: c.tasa, formato: 'tasa', abrir: verTarifa },
    { label: 'Impuesto mensual', signo: '=', valor: c.impuesto, total: true },
    { label: 'ISR retenido por personas morales', signo: '−', valor: c.retenciones.total, rubro: c.retenciones, ajustable: 'retenciones', ayuda: 'Retenciones de ISR (001) de las facturas PUE del mes y de los cobros de PPD.' },
    ...(c.saldoAplicado ? [{ label: 'Saldo a favor aplicado', signo: '−' as const, valor: c.saldoAplicado }] : []),
    { label: c.resultado < 0 ? 'ISR a favor' : 'ISR a cargo', signo: '=', valor: Math.abs(c.resultado), total: true },
    { label: 'PPD facturados en el mes, pendientes de cobro', valor: c.pendientesPpd.total, rubro: c.pendientesPpd, info: true, ayuda: 'Informativo: se acumulan hasta que se cobren.' },
  ]
}

function lineasIva(c: Iva): Linea[] {
  return [
    { label: 'Actividades gravadas a la tasa del 16%', valor: c.gravado16.total, rubro: c.gravado16, info: true },
    ...(c.gravado8.total ? [{ label: 'Actividades gravadas a la tasa del 8%', valor: c.gravado8.total, rubro: c.gravado8, info: true }] : []),
    { label: 'Actividades gravadas a la tasa del 0%', valor: c.gravado0.total, rubro: c.gravado0, info: true },
    { label: 'Actividades exentas', valor: c.exento.total, rubro: c.exento, info: true },
    { label: 'Actividades no objeto del impuesto', valor: c.noObjeto.total, rubro: c.noObjeto, info: true },
    { label: 'IVA a cargo', signo: '+', valor: c.cargo.total, rubro: c.cargo, ajustable: 'cargo', ayuda: 'IVA trasladado de las ventas cobradas en el mes (PUE y cobros de PPD).' },
    { label: 'IVA de devoluciones, descuentos y bonificaciones de ventas', signo: '−', valor: c.devVentas.total, rubro: c.devVentas, ajustable: 'devVentas' },
    { label: 'IVA retenido', signo: '−', valor: c.retenido.total, rubro: c.retenido, ajustable: 'retenido', ayuda: 'IVA que los clientes le retuvieron (002).' },
    { label: 'IVA acreditable del periodo', signo: '−', valor: c.acreditable.total, rubro: c.acreditable, ajustable: 'acreditable', ayuda: 'IVA de los gastos pagados en el mes y clasificados como deducibles.' },
    { label: 'IVA de devoluciones, descuentos y bonificaciones de gastos', signo: '+', valor: c.devGastos.total, rubro: c.devGastos, ajustable: 'devGastos' },
    ...(c.saldoAplicado ? [{ label: 'Saldo a favor aplicado', signo: '−' as const, valor: c.saldoAplicado }] : []),
    { label: c.resultado < 0 ? 'IVA a favor' : 'IVA a cargo', signo: '=', valor: Math.abs(c.resultado), total: true },
  ]
}

/* ---------- Detalle de un rubro ---------- */

function DetalleRubro({ linea, ajustes, editable, onAgregar, onQuitar, onClose }: {
  linea: Linea
  ajustes: AjustePapel[]
  editable: boolean
  onAgregar: (monto: number, motivo: string) => void
  onQuitar: (id: string) => void
  onClose: () => void
}) {
  const { state } = useStore()
  const [signo, setSigno] = React.useState<1 | -1>(1)
  const [monto, setMonto] = React.useState('')
  const [motivo, setMotivo] = React.useState('')
  const r = linea.rubro!
  const valido = Number(monto) > 0 && motivo.trim().length > 2

  return (
    <Modal title={linea.label} sub={linea.ayuda} width={820} onClose={onClose}
      footer={<Btn variant="primary" onClick={onClose}>Cerrar</Btn>}>
      <div className="mini-stats !mt-0">
        <div className="stat"><span className="stat-k">De los CFDI</span><span className="stat-v !text-[20px]">{dinero(r.calculado)}</span><span className="stat-f">{r.filas.length} renglones</span></div>
        <div className="stat"><span className="stat-k">Ajustes manuales</span><span className="stat-v !text-[20px]">{dinero(r.ajuste)}</span><span className="stat-f">{ajustes.length} capturados</span></div>
        <div className="stat"><span className="stat-k">Total del rubro</span><span className="stat-v !text-[20px]">{pesosMx(r.total)}</span><span className="stat-f">en pesos enteros</span></div>
      </div>

      <div className="sec-head"><h3>CFDI que lo integran</h3></div>
      {r.filas.length === 0 ? <Empty icon="factura">Ningún CFDI del periodo cae en este rubro</Empty> : (
        <div className="mini tbl-scroll" style={{ maxHeight: 340, overflowY: 'auto' }}>
          <table className="tbl">
            <thead><tr><th>Fecha</th><th>UUID</th><th>Contraparte</th><th className="num">Importe</th></tr></thead>
            <tbody>
              {r.filas.map((f, i) => (
                <tr key={i}>
                  <td className="text-tx-2">{fechaCfdi(f.fecha)}</td>
                  <td className="mono">{f.uuid.slice(0, 8)}…</td>
                  <td>
                    <div className="truncate max-w-[300px]">{f.contraparte}</div>
                    {f.nota && <div className="text-[11.8px] text-warn">{f.nota}</div>}
                  </td>
                  <td className="num">{dinero(f.importe)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {linea.ajustable && <>
        <div className="sec-head"><h3>Ajustes manuales</h3>{!editable && <span className="sec-hint">el papel está guardado: elimínalo para ajustar</span>}</div>
        {ajustes.length > 0 && (
          <div className="mini mb-3">
            <table className="tbl">
              <tbody>
                {ajustes.map(a => (
                  <tr key={a.id}>
                    <td className="num k" style={{ width: 130 }}>{a.monto > 0 ? '+' : '−'} {dinero(Math.abs(a.monto))}</td>
                    <td className="!whitespace-normal">{a.motivo}<div className="text-[11.8px] text-tx-3">{a.autorId ? sel.miembroNombre(state, a.autorId) : '—'} · {fmtFecha(a.fecha)}</div></td>
                    <td className="right">{editable && <IconBtn icon="borrar" title="Quitar ajuste" onClick={() => onQuitar(a.id)} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {editable && (
          <div className="ajuste-form">
            <Select value={signo} onChange={e => setSigno(Number(e.target.value) as 1 | -1)}>
              <option value={1}>Aumentar</option>
              <option value={-1}>Disminuir</option>
            </Select>
            <Input type="number" min="0" step="0.01" placeholder="Monto" value={monto} onChange={e => setMonto(e.target.value)} />
            <Input placeholder="Motivo (queda en el papel de trabajo)" value={motivo} onChange={e => setMotivo(e.target.value)} />
            <Btn icon="mas" disabled={!valido} onClick={() => { onAgregar(signo * Number(monto), motivo.trim()); setMonto(''); setMotivo('') }}>Agregar</Btn>
          </div>
        )}
      </>}
    </Modal>
  )
}

/* ---------- Papel ---------- */

type Accion = 'borrar' | 'presentar' | 'saldos' | 'complementaria' | 'cancelarComp'

export function PapelTab({ exp, cliente, anio, mes, impuesto }: {
  exp: ExpedienteFiscal
  cliente: Cliente
  anio: number
  mes: number
  impuesto: ImpuestoPapel
}) {
  const { state, dispatch, registrar } = useStore()
  const periodo = clavePeriodo(anio, mes)
  const nombre = impuesto === 'isr' ? 'ISR' : 'IVA'
  const titulo = `${nombre} de ${MESES_LARGOS[mes - 1].toLowerCase()} ${anio}`

  // La declaración que corresponde (puede no existir todavía).
  const decl = declaracionDe(state.declaraciones, cliente.id, impuesto, periodo)
  const estado = estadoDecl(decl)
  const comp = compAbierta(decl)
  const antecedente = esAntecedente(decl) && !comp
  const guardado = exp.papeles[periodo]?.[impuesto]
  const historial = exp.papeles[periodo]?.historial?.[impuesto] ?? []
  const saldoApl = saldoAplicadoEn(decl)

  const vivo = React.useMemo(
    () => (guardado ? null : impuesto === 'isr' ? calcularIsr(exp, anio, mes, saldoApl) : calcularIva(exp, anio, mes, saldoApl)),
    [exp, anio, mes, impuesto, guardado, saldoApl],
  )
  const calculo = (guardado?.calculo ?? vivo)!
  const antesDeSaldo = calculo.resultado + calculo.saldoAplicado
  const ajustes = (exp.papeles[periodo]?.ajustes ?? []).filter(a => a.impuesto === impuesto)
  const presentado = !!guardado && estado === 'presentada'
  const editable = !guardado && !antecedente

  const [abierta, setAbierta] = React.useState<Linea | null>(null)
  const [tarifa, setTarifa] = React.useState(false)
  const [accion, setAccion] = React.useState<Accion | null>(null)
  const [revisor, setRevisor] = React.useState('')
  const [error, setError] = React.useState('')
  const cambiar = (fn: (e: ExpedienteFiscal) => ExpedienteFiscal) => actualizarExpediente(exp.clienteId, fn)
  const guardarDecl = (d: Declaracion) => dispatch({ type: 'GUARDAR_DECLARACION', declaracion: d })
  const declOCrear = () => decl ?? nuevaDeclaracion(uid('d'), cliente, impuesto, periodo)

  const opcionesSaldo = saldosParaAplicar(state.declaraciones, cliente.id, impuesto, periodo, decl)
  const avisos = [...calculo.avisos]
  if (editable && saldoApl > calculo.saldoAplicado)
    avisos.push(`Tienes ${pesosMx(saldoApl)} de saldo a favor aplicado, pero el impuesto del mes solo usa ${pesosMx(calculo.saldoAplicado)}. Ajusta la distribución para no inmovilizar saldo.`)

  /* ---- acciones ---- */
  const guardar = () => {
    setError('')
    const generado = Math.max(0, -antesDeSaldo)
    const usado = decl ? aplicadoDesde(state.declaraciones, decl.id) : 0
    if (usado > generado) {
      setError(`El saldo a favor de este mes ya se aplicó por ${pesosMx(usado)} en otros meses, y este cálculo solo genera ${pesosMx(generado)}. Quita primero esas aplicaciones.`)
      return
    }
    cambiar(e => guardarPapel(e, periodo, impuesto, calculo, state.usuario?.id, comp?.numero ?? 0))
    guardarDecl(conResultado(declOCrear(), {
      importe: calculo.resultado, antesDeSaldo, origen: 'papel', guardadoEn: new Date().toISOString(),
    }))
    registrar(`guardó el ${titulo}${comp ? ` (complementaria ${comp.numero})` : ''} de ${cliente.nombre}.`, 'declaracion')
  }
  const eliminarGuardado = () => {
    const bloqueo = bloqueoPorSaldo(state.declaraciones, decl)
    if (bloqueo && Math.max(0, -antesDeSaldo) > 0) { setError(`No se puede eliminar: ${bloqueo}`); return }
    cambiar(e => eliminarPapel(e, periodo, impuesto))
    if (decl) guardarDecl(conResultado(decl, undefined))
  }
  const presentar = (fecha: string, acuse: string) => {
    guardarDecl(registrarPresentacion(declOCrear(), fecha, acuse))
    registrar(`presentó el ${titulo}${comp ? ` (complementaria ${comp.numero})` : ''} de ${cliente.nombre}.`, 'declaracion')
  }
  const abrirComp = () => {
    if (!decl) return
    cambiar(e => archivarPapel(e, periodo, impuesto))
    guardarDecl(abrirComplementaria(decl))
  }
  const cancelarComp = () => {
    if (!decl) return
    cambiar(e => restaurarPapel(e, periodo, impuesto))
    guardarDecl(cancelarComplementaria(decl))
  }

  const abrir = (l: Linea) => {
    if (l.abrir) l.abrir()
    else if (l.rubro) setAbierta(l)
  }

  if (antecedente && decl) {
    const r = vigente(decl).resultado!
    return (
      <Card title={`${nombre} RESICO · ${MESES_LARGOS[mes - 1]} ${anio}`} right={<Badge tono="ok">Antecedente</Badge>}>
        <div className={'resultado ' + (r.importe > 0 ? 'cargo' : r.importe < 0 ? 'favor' : '')}>
          <span>{r.importe < 0 ? `${nombre} a favor` : `${nombre} a cargo`}</span>
          <b>{pesosMx(Math.abs(r.importe))}</b>
        </div>
        <p className="text-[13px] text-tx-1 mt-4">
          Este mes se registró como antecedente: se declaró antes de usar el sistema
          {decl.presentadaEl && <> y se presentó el {fmtFecha(decl.presentadaEl)}</>}
          {decl.acuse && <> con la operación {decl.acuse}</>}. No se calcula con los CFDI.
        </p>
        <p className="text-[12.5px] text-tx-3 mt-2">Para calcularlo con el sistema, elimina el antecedente en la pestaña Declaraciones.</p>
      </Card>
    )
  }

  const lineas = impuesto === 'isr' ? lineasIsr(calculo as Isr, () => setTarifa(true)) : lineasIva(calculo as Iva)
  // La línea abierta se reconstruye con el cálculo vigente, para que los
  // ajustes recién capturados se vean en el modal.
  const lineaAbierta = abierta && lineas.find(l => l.label === abierta.label || (l.ajustable && l.ajustable === abierta.ajustable))
  const vig = decl ? vigente(decl) : undefined
  const version = guardado?.version ?? comp?.numero ?? 0
  const badge = presentado ? { t: 'Presentada', tono: 'ok' as const }
    : guardado ? { t: 'Guardado · por presentar', tono: 'warn' as const }
      : { t: 'Borrador', tono: 'neutral' as const }

  return (
    <div className="papel-grid">
      <div>
        {cliente.regimen === 'moral' && (
          <div className="aviso aviso-warn"><Icon name="alerta" size={16} />
            {cliente.nombre} está registrado como persona moral: este papel calcula RESICO de personas físicas.
          </div>
        )}
        {!guardado && estado === 'presentada' && (
          <div className="aviso aviso-warn"><Icon name="alerta" size={16} />
            La declaración ya está marcada como presentada en Vencimientos. Guarda el papel para dejar el resultado,
            o ábrele una complementaria si hay que corregirla.
          </div>
        )}
        <Card pad={false}
          title={`${nombre} RESICO · ${MESES_LARGOS[mes - 1]} ${anio}${version ? ` · Complementaria ${version}` : ''}`}
          right={<Badge tono={badge.tono}>{badge.t}</Badge>}>
          <p className="text-[12.8px] text-tx-2 px-[22px] pb-3">
            {impuesto === 'isr'
              ? 'Personas físicas · art. 113-E LISR · flujo de efectivo'
              : 'Personas físicas · flujo de efectivo · cifras en pesos'}
            {guardado && ' · resultado congelado: no cambia aunque cambien los CFDI'}
          </p>
          <div className="hoja">
            {lineas.map(l => {
              const abrible = !!(l.rubro || l.abrir)
              return (
                <div key={l.label}
                  className={'hoja-row' + (l.total ? ' total' : '') + (l.info ? ' info' : '') + (abrible ? ' click' : '')}
                  role={abrible ? 'button' : undefined} tabIndex={abrible ? 0 : undefined}
                  onClick={() => abrir(l)}
                  onKeyDown={e => { if (e.key === 'Enter') abrir(l) }}>
                  <span className="hoja-signo">{l.signo}</span>
                  <span className="hoja-k">
                    {l.label}
                    {l.rubro && l.rubro.ajuste !== 0 && <span className="hoja-aj">ajustado {l.rubro.ajuste > 0 ? '+' : '−'}{dinero(Math.abs(l.rubro.ajuste))}</span>}
                  </span>
                  <b className="hoja-v">{l.formato === 'tasa' ? `${(l.valor * 100).toFixed(2)}%` : pesosMx(l.valor)}</b>
                  <span className="hoja-go">{abrible && <Icon name="chevron" size={15} className="-rotate-90" />}</span>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      <div className="flex flex-col gap-4">
        <Card title="Resultado">
          <div className={'resultado ' + (calculo.resultado > 0 ? 'cargo' : calculo.resultado < 0 ? 'favor' : '')}>
            <span>{calculo.resultado < 0 ? `${nombre} a favor` : calculo.resultado > 0 ? `${nombre} a cargo` : 'Sin impuesto a cargo'}</span>
            <b>{pesosMx(Math.abs(calculo.resultado))}</b>
          </div>
          {error && <div className="aviso aviso-danger mt-3 !mb-0"><Icon name="alerta" size={16} />{error}</div>}

          {/* Saldo a favor: solo se distribuye sobre el borrador. */}
          {editable && antesDeSaldo > 0 && (opcionesSaldo.length > 0 || saldoApl > 0) && (
            <div className="saldo-bar">
              <span>{saldoApl > 0
                ? <>Saldo a favor aplicado: <b>{pesosMx(saldoApl)}</b></>
                : <>Saldo a favor disponible: <b>{pesosMx(opcionesSaldo.reduce((a, o) => a + o.disponible, 0))}</b></>}</span>
              <div className="flex gap-1.5">
                <Btn className="!h-8" onClick={() => setAccion('saldos')}>{saldoApl > 0 ? 'Cambiar' : 'Aplicar'}</Btn>
                {saldoApl > 0 && decl && <Btn className="!h-8" onClick={() => guardarDecl({ ...decl, saldosAplicados: [] })}>Quitar</Btn>}
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-col gap-3">
            {guardado && (
              <div className="text-[13px] text-tx-1">
                Guardado por <b>{guardado.guardadoPor ? sel.miembroNombre(state, guardado.guardadoPor) : '—'}</b> el {fmtFecha(guardado.guardadoEn)}.
                {guardado.revisadoPor
                  ? <> Revisado por <b>{sel.miembroNombre(state, guardado.revisadoPor)}</b> el {fmtFecha(guardado.revisadoEn)}.</>
                  : <> Falta la revisión.</>}
              </div>
            )}
            {presentado && vig && (
              <div className="text-[13px] text-tx-1">
                Presentada el <b>{fmtFecha(vig.presentadaEl)}</b>{vig.acuse && <> · operación <span className="mono">{vig.acuse}</span></>}.
              </div>
            )}

            {guardado && !guardado.revisadoPor && (
              <div className="flex gap-2 items-end">
                <Field label="Revisado por">
                  <Select value={revisor} onChange={e => setRevisor(e.target.value)}>
                    <option value="">Elige…</option>
                    {sel.equipo(state).map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                  </Select>
                </Field>
                <Btn variant="soft" icon="check" disabled={!revisor}
                  onClick={() => cambiar(e => marcarRevisado(e, periodo, impuesto, revisor))}>Marcar revisado</Btn>
              </div>
            )}

            {!guardado && (
              <>
                <Btn variant="primary" icon="check" onClick={guardar}>
                  {comp ? `Guardar complementaria ${comp.numero}` : 'Guardar papel de trabajo'}
                </Btn>
                {comp && historial.length > 0 && <Btn onClick={() => setAccion('cancelarComp')}>Cancelar complementaria</Btn>}
                <p className="text-[12.3px] text-tx-3">Al guardarlo, el resultado y su detalle quedan congelados y pasan a Vencimientos.</p>
              </>
            )}
            {guardado && !presentado && <>
              <Btn variant="primary" icon="archivo" onClick={() => setAccion('presentar')}>Registrar presentación</Btn>
              <Btn variant="danger" icon="borrar" onClick={() => setAccion('borrar')}>Eliminar resultado guardado</Btn>
            </>}
            {presentado && <Btn icon="editar" onClick={() => setAccion('complementaria')}>Preparar complementaria</Btn>}
          </div>
        </Card>

        {avisos.length > 0 && !presentado && (
          <Card title="Revisa antes de presentar">
            <ul className="avisos">
              {avisos.map(a => <li key={a}><Icon name="alerta" size={15} />{a}</li>)}
            </ul>
          </Card>
        )}

        {historial.length > 0 && (
          <Card title="Versiones presentadas">
            {historial.map((h, i) => (
              <div key={i} className="metric">
                <span>{h.version ? `Complementaria ${h.version}` : 'Declaración original'} · {fmtFecha(h.guardadoEn)}</span>
                <b>{pesosMx(Math.abs(h.calculo.resultado))} {h.calculo.resultado < 0 ? 'a favor' : 'a cargo'}</b>
              </div>
            ))}
          </Card>
        )}
      </div>

      {lineaAbierta && lineaAbierta.rubro && (
        <DetalleRubro linea={lineaAbierta} editable={editable}
          ajustes={ajustes.filter(a => a.rubro === lineaAbierta.ajustable)}
          onAgregar={(monto, motivo) => cambiar(e => agregarAjuste(e, periodo, {
            id: uid('aj'), impuesto, rubro: lineaAbierta.ajustable as AjustePapel['rubro'], monto, motivo,
            autorId: state.usuario?.id, fecha: new Date().toISOString(),
          }))}
          onQuitar={id => cambiar(e => quitarAjuste(e, periodo, id))}
          onClose={() => setAbierta(null)} />
      )}
      {tarifa && (
        <Modal title="Tarifa mensual RESICO · art. 113-E LISR" width={460} onClose={() => setTarifa(false)}
          footer={<Btn variant="primary" onClick={() => setTarifa(false)}>Cerrar</Btn>}>
          <div className="mini">
            <table className="tbl">
              <thead><tr><th>Ingresos del mes hasta</th><th className="num">Tasa</th></tr></thead>
              <tbody>
                {TARIFA_RESICO_PF.map(t => (
                  <tr key={t.hasta} className={(calculo as Isr).tasa === t.tasa ? 'fila-actual' : ''}>
                    <td>{dinero(t.hasta)}</td><td className="num">{(t.tasa * 100).toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[12.3px] text-tx-3 mt-3">La tasa se aplica sobre el total de ingresos cobrados del mes, sin deducciones.</p>
        </Modal>
      )}
      {accion === 'borrar' && (
        <Confirm title="Eliminar resultado guardado"
          message={<>Se borrará el {titulo} guardado. El papel vuelve a borrador, se recalcula con los CFDI actuales y la declaración queda sin resultado.</>}
          onConfirm={eliminarGuardado}
          onClose={() => setAccion(null)} />
      )}
      {accion === 'complementaria' && (
        <Confirm title="Preparar complementaria" confirmLabel="Preparar"
          message={<>La versión presentada se conserva en el historial y el papel vuelve a borrador para corregirlo. Cuando guardes la complementaria, su resultado sustituye al anterior en Vencimientos.</>}
          onConfirm={abrirComp}
          onClose={() => setAccion(null)} />
      )}
      {accion === 'cancelarComp' && (
        <Confirm title="Cancelar complementaria" confirmLabel="Cancelar complementaria"
          message={<>Se descarta la complementaria sin presentar y regresa la versión presentada.</>}
          onConfirm={cancelarComp}
          onClose={() => setAccion(null)} />
      )}
      {accion === 'presentar' && (
        <PresentacionModal titulo={`Presentación del ${titulo}`} sub={comp ? `Complementaria ${comp.numero}` : cliente.nombre}
          onGuardar={presentar} onClose={() => setAccion(null)} />
      )}
      {accion === 'saldos' && (
        <SaldosModal opciones={opcionesSaldo} maximo={Math.max(0, antesDeSaldo)}
          onGuardar={apps => guardarDecl({ ...declOCrear(), saldosAplicados: apps })}
          onClose={() => setAccion(null)} />
      )}
    </div>
  )
}

/** Mensaje para cuando el periodo elegido no es un solo mes. */
export function SoloMensual() {
  return <Empty icon="calendario">Los papeles de trabajo son mensuales: elige un mes en «Periodo».</Empty>
}
