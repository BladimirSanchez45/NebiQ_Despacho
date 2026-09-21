// ============================================================
//  DECLARACIONES DEL CLIENTE — ISR e IVA de los 12 meses del ejercicio.
//
//  Es la vista por cliente de lo mismo que Vencimientos muestra para todo el
//  despacho: estado, resultado vigente y saldo a favor. Desde aquí también se
//  registran los ANTECEDENTES: meses que se declararon antes de usar el
//  sistema, para que sus saldos a favor se puedan aplicar después.
// ============================================================
import * as React from 'react'
import type { AplicacionSaldo, Cliente, Declaracion } from '../../core/types'
import type { ExpedienteFiscal, ImpuestoPapel } from '../../core/fiscal/types'
import {
  ESTADO_DECL_LABELS, TONO_ESTADO_DECL, aplicadoDesde, bloqueoPorSaldo, declaracionDe, esAntecedente, estadoDecl, nuevaDeclaracion,
  saldoAplicadoEn, saldoDisponible, saldoTotal, saldosParaAplicar, vigente,
} from '../../core/fiscal/declaraciones'
import { clavePeriodo } from '../../core/fiscal/calculo'
import { MESES_LARGOS, pesosMx } from '../../core/fiscal/format'
import { fmtFecha, uid, useStore } from '../../core/store'
import { Badge, Btn, Card, Confirm, Field, Input, KPI, Modal, Select, TextArea } from '../../core/ui'
import { Icon } from '../../core/icons'
import { SaldosModal } from './presentacion'

const NOMBRE: Record<ImpuestoPapel, string> = { isr: 'ISR', iva: 'IVA' }

/* ---------- Antecedente ---------- */

function AntecedenteModal({ cliente, impuesto, periodo, decl, onClose }: {
  cliente: Cliente
  impuesto: ImpuestoPapel
  periodo: string
  decl?: Declaracion
  onClose: () => void
}) {
  const { state, dispatch, registrar } = useStore()
  const previo = decl && esAntecedente(decl) ? vigente(decl).resultado : undefined
  const [tipo, setTipo] = React.useState<'cargo' | 'favor'>(previo && previo.antesDeSaldo < 0 ? 'favor' : 'cargo')
  const [importe, setImporte] = React.useState(previo ? String(Math.abs(previo.antesDeSaldo)) : '')
  const [fecha, setFecha] = React.useState(decl?.presentadaEl?.slice(0, 10) ?? '')
  const [acuse, setAcuse] = React.useState(decl?.acuse ?? '')
  const [notas, setNotas] = React.useState(previo?.notas ?? '')
  const [apps, setApps] = React.useState<AplicacionSaldo[]>(decl?.saldosAplicados ?? [])
  const [verSaldos, setVerSaldos] = React.useState(false)
  const [borrar, setBorrar] = React.useState(false)
  const [error, setError] = React.useState('')
  const [anio, mes] = periodo.split('-').map(Number)
  const titulo = `${NOMBRE[impuesto]} de ${MESES_LARGOS[mes - 1].toLowerCase()} ${anio}`

  const monto = Math.round(Number(importe) || 0)
  const aplicado = tipo === 'cargo' ? apps.reduce((a, x) => a + x.monto, 0) : 0
  const opciones = saldosParaAplicar(state.declaraciones, cliente.id, impuesto, periodo, decl && { ...decl, saldosAplicados: apps })

  const guardar = () => {
    if (aplicado > monto) { setError('El saldo aplicado no puede ser mayor que el impuesto a cargo.'); return }
    // Si baja un saldo a favor que otros meses ya usan, esas aplicaciones quedarían sin respaldo.
    const usado = decl ? aplicadoDesde(state.declaraciones, decl.id) : 0
    if (usado > (tipo === 'favor' ? monto : 0)) { setError(bloqueoPorSaldo(state.declaraciones, decl)!); return }
    const d = decl ?? nuevaDeclaracion(uid('d'), cliente, impuesto, periodo)
    const antes = tipo === 'favor' ? -monto : monto
    dispatch({
      type: 'GUARDAR_DECLARACION',
      declaracion: {
        ...d,
        resultado: { importe: antes - aplicado, antesDeSaldo: antes, origen: 'antecedente', guardadoEn: new Date().toISOString(), notas: notas.trim() || undefined },
        saldosAplicados: tipo === 'cargo' ? apps : [],
        complementarias: [],
        estatus: d.estatus === 'pagada' ? 'pagada' : 'presentada',
        presentadaEl: fecha || undefined,
        acuse: acuse.trim() || undefined,
      },
    })
    registrar(`registró el ${titulo} de ${cliente.nombre} como antecedente.`, 'declaracion')
    onClose()
  }

  const eliminar = () => {
    if (!decl) return
    const b = bloqueoPorSaldo(state.declaraciones, decl)
    if (b) { setError(b); return }
    dispatch({
      type: 'GUARDAR_DECLARACION',
      declaracion: { ...decl, resultado: undefined, saldosAplicados: [], estatus: 'pendiente', presentadaEl: undefined, acuse: undefined },
    })
    onClose()
  }

  return (
    <Modal title={previo ? `Antecedente · ${titulo}` : `Registrar antecedente · ${titulo}`} width={600} onClose={onClose}
      sub="Un mes que se declaró antes de usar el sistema: se captura el resultado tal como se presentó."
      footer={<>
        {previo && <Btn variant="danger" icon="borrar" className="mr-auto" onClick={() => setBorrar(true)}>Eliminar antecedente</Btn>}
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" disabled={monto <= 0} onClick={guardar}>Guardar</Btn>
      </>}>
      {error && <div className="aviso aviso-danger"><Icon name="alerta" size={16} />{error}</div>}
      <div className="form-grid">
        <Field label="Resultado">
          <Select value={tipo} onChange={e => setTipo(e.target.value as 'cargo' | 'favor')} className="w-full">
            <option value="cargo">A cargo</option>
            <option value="favor">A favor</option>
          </Select>
        </Field>
        <Field label={tipo === 'cargo' ? 'Impuesto a cargo (antes de saldos)' : 'Saldo a favor determinado'}>
          <Input type="number" min="0" step="1" value={importe} onChange={e => setImporte(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Fecha de presentación">
          <Input type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
        </Field>
        <Field label="Número de operación">
          <Input value={acuse} onChange={e => setAcuse(e.target.value)} placeholder="Opcional" />
        </Field>
        <Field label="Notas" span={2}>
          <TextArea value={notas} onChange={e => setNotas(e.target.value)} placeholder="De dónde sale la cifra (acuse, papel de trabajo anterior…)" />
        </Field>
      </div>
      {tipo === 'cargo' && (
        <div className="saldo-bar">
          <span>{aplicado > 0 ? <>Se cubrió con saldo a favor: <b>{pesosMx(aplicado)}</b> · pagado {pesosMx(Math.max(0, monto - aplicado))}</> : 'Si se cubrió con saldo a favor de meses anteriores, indícalo.'}</span>
          <Btn className="!h-8" disabled={monto <= 0 || (!opciones.length && !aplicado)} onClick={() => setVerSaldos(true)}>
            {aplicado > 0 ? 'Cambiar' : 'Aplicar saldo'}
          </Btn>
        </div>
      )}
      {verSaldos && <SaldosModal opciones={opciones} maximo={monto} onGuardar={setApps} onClose={() => setVerSaldos(false)} />}
      {borrar && (
        <Confirm title="Eliminar antecedente" message={<>El {titulo} vuelve a quedar sin resultado.</>}
          onConfirm={eliminar} onClose={() => setBorrar(false)} />
      )}
    </Modal>
  )
}

/* ---------- Celda ---------- */

function Celda({ decl, conPapel, pasado, onAbrir, onAntecedente }: {
  decl?: Declaracion
  conPapel: boolean
  /** El mes ya terminó: solo entonces tiene sentido un antecedente. */
  pasado: boolean
  onAbrir: () => void
  onAntecedente: () => void
}) {
  const { state } = useStore()
  const estado = estadoDecl(decl)
  const antecedente = esAntecedente(decl)
  const v = decl ? vigente(decl) : undefined
  const r = v?.resultado
  const disponible = decl ? saldoDisponible(state.declaraciones, decl) : 0
  const aplicado = saldoAplicadoEn(decl)

  return (
    <div className="decl-cel" role="button" tabIndex={0}
      onClick={antecedente ? onAntecedente : onAbrir}
      onKeyDown={e => { if (e.key === 'Enter') (antecedente ? onAntecedente : onAbrir)() }}
      title={antecedente ? 'Ver o editar el antecedente' : 'Abrir el papel de trabajo'}>
      <div className="flex flex-col items-start gap-1">
        <Badge tono={antecedente ? 'ok' : TONO_ESTADO_DECL[estado]}>
          {antecedente ? 'Antecedente' : estado === 'sin_resultado' && conPapel ? 'Borrador' : ESTADO_DECL_LABELS[estado]}
          {v && v.numero > 0 && ` · C${v.numero}`}
        </Badge>
        {estado === 'sin_resultado' && !conPapel && pasado && (
          <button type="button" className="text-[11.8px] font-bold text-brand bg-transparent border-0 p-0 cursor-pointer"
            onClick={e => { e.stopPropagation(); onAntecedente() }}>
            + Registrar antecedente
          </button>
        )}
      </div>
      <div className="decl-res">
        {r ? <>
          <b>{pesosMx(Math.abs(r.importe))}</b> {r.importe < 0 ? 'a favor' : 'a cargo'}
          {disponible > 0 && <div className="decl-sub">{pesosMx(disponible)} de saldo disponible</div>}
          {aplicado > 0 && <div className="decl-sub">{pesosMx(aplicado)} de saldo aplicado</div>}
          {v?.presentadaEl && <div className="decl-sub">presentada {fmtFecha(v.presentadaEl)}</div>}
        </> : <span className="text-tx-3">—</span>}
      </div>
    </div>
  )
}

/* ---------- Vista ---------- */

export function DeclaracionesTab({ exp, cliente, anio, onAbrir }: {
  exp: ExpedienteFiscal
  cliente: Cliente
  anio: number
  onAbrir: (mes: number, impuesto: ImpuestoPapel) => void
}) {
  const { state } = useStore()
  const [antecedente, setAntecedente] = React.useState<{ impuesto: ImpuestoPapel; periodo: string } | null>(null)
  const del = (imp: ImpuestoPapel, mes: number) => declaracionDe(state.declaraciones, cliente.id, imp, clavePeriodo(anio, mes))
  const hoy = new Date()
  const mesActual = clavePeriodo(hoy.getFullYear(), hoy.getMonth() + 1)
  const todas = MESES_LARGOS.flatMap((_, i) => (['isr', 'iva'] as const).map(imp => del(imp, i + 1))).filter((d): d is Declaracion => !!d)

  return (
    <div>
      <div className="kpi-grid">
        <KPI label="Saldo a favor de ISR" value={pesosMx(saldoTotal(state.declaraciones, cliente.id, 'isr'))} icon="check" foot="disponible para aplicar" />
        <KPI label="Saldo a favor de IVA" value={pesosMx(saldoTotal(state.declaraciones, cliente.id, 'iva'))} icon="check" foot="disponible para aplicar" />
        <KPI label="Presentadas" value={todas.filter(d => estadoDecl(d) === 'presentada').length} icon="archivo" foot={`de ${todas.length} declaraciones de ${anio}`} />
        <KPI label="Por presentar" value={todas.filter(d => ['por_presentar', 'complementaria'].includes(estadoDecl(d))).length} icon="reloj" foot="con resultado, sin acuse" />
      </div>

      <Card pad={false} title={`ISR e IVA mensual · ${anio}`}
        right={<span className="sec-hint">Haz clic en un mes para abrir su papel de trabajo</span>}>
        <div className="decl-grid mt-3">
          <div className="decl-h">Mes</div><div className="decl-h">ISR RESICO</div><div className="decl-h">IVA</div>
          {MESES_LARGOS.map((nombre, i) => {
            const mes = i + 1
            const periodo = clavePeriodo(anio, mes)
            return (
              <React.Fragment key={nombre}>
                <div className="decl-mes">{nombre}</div>
                {(['isr', 'iva'] as const).map(imp => (
                  <Celda key={imp} decl={del(imp, mes)} conPapel={!!exp.papeles[periodo]?.[imp]} pasado={periodo < mesActual}
                    onAbrir={() => onAbrir(mes, imp)}
                    onAntecedente={() => setAntecedente({ impuesto: imp, periodo })} />
                ))}
              </React.Fragment>
            )
          })}
        </div>
      </Card>

      {antecedente && (
        <AntecedenteModal cliente={cliente} impuesto={antecedente.impuesto} periodo={antecedente.periodo}
          decl={declaracionDe(state.declaraciones, cliente.id, antecedente.impuesto, antecedente.periodo)}
          onClose={() => setAntecedente(null)} />
      )}
    </div>
  )
}
