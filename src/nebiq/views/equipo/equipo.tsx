// ============================================================
//  EQUIPO — colaboradores del despacho y su carga de trabajo.
//  Los clientes asignados se cuentan de la cartera; la carga es un dato
//  capturado (ver `Miembro.carga` en types.ts). Al abrir una tarjeta se ve
//  la cartera completa de esa persona.
// ============================================================
import * as React from 'react'
import type { Miembro } from '../../core/types'
import {
  ESTATUS_CLIENTE_LABELS, REGIMEN_LABELS, ROL_LABELS,
  diasHasta, esAdmin, rolLabel, sel, textoVence, useStore,
} from '../../core/store'
import {
  Avatar, Badge, Btn, Card, Empty, Field, Input, Modal, PageHead, Progress, Select,
} from '../../core/ui'

/** Sobre 80% la barra avisa: es el umbral en el que conviene repartir cuentas. */
const CARGA_ALTA = 80

const TONO_ESTATUS = { activo: 'ok', prospecto: 'warn', inactivo: 'neutral' } as const

/* ---------- Ficha del colaborador ---------- */
function MiembroFicha({ miembro, onClose, onEditar }: {
  miembro: Miembro
  onClose: () => void
  onEditar: () => void
}) {
  const { state } = useStore()
  const admin = esAdmin(state.usuario?.rol)
  const m = sel.miembro(state, miembro.id) ?? miembro

  const cartera = sel.clientesDe(state, m.id)
  const activos = cartera.filter(c => c.estatus === 'activo').length
  const prospectos = cartera.filter(c => c.estatus === 'prospecto').length

  // Declaraciones a SU nombre: el responsable de una declaración puede no ser
  // el encargado de la cuenta, así que se cuentan aparte de la cartera.
  const pendientes = state.declaraciones.filter(d => d.responsableId === m.id && d.estatus === 'pendiente')
  const vencidas = pendientes.filter(d => (diasHasta(d.vence) ?? 0) < 0).length
  // Bajas de IMSS por procesar entre sus clientes.
  const bajas = state.imss.filter(x =>
    x.estatus === 'baja_pendiente' && cartera.some(c => c.id === x.clienteId)).length

  return (
    <Modal title={m.nombre} sub={m.puesto || rolLabel(m.rol)} onClose={onClose} width={680}
      footer={<>
        <Btn onClick={onClose}>Cerrar</Btn>
        {admin && <Btn variant="primary" icon="editar" onClick={onEditar}>Editar colaborador</Btn>}
      </>}>
      <div className="ficha-band">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar iniciales={m.iniciales} size={38} />
          <div className="min-w-0">
            <div className="ficha-owner-k truncate">{m.email}</div>
            <div className="ficha-owner-s">{ROL_LABELS[m.rol]}</div>
          </div>
        </div>
        <div className="min-w-[176px]">
          <div className="team-load !mt-0 !mb-1.5">
            <span>Carga de trabajo</span>
            <b>{m.carga}%</b>
          </div>
          <Progress value={m.carga} tono={m.carga >= CARGA_ALTA ? 'warn' : 'ok'} />
        </div>
      </div>

      <div className="mini-stats">
        <div className="stat">
          <span className="stat-k">Clientes asignados</span>
          <span className="stat-v">{cartera.length}</span>
          <span className="stat-f">{activos} activos · {prospectos} prospectos</span>
        </div>
        <div className="stat">
          <span className="stat-k">Declaraciones a su nombre</span>
          <span className="stat-v">{pendientes.length}</span>
          <span className="stat-f">
            {vencidas === 0 ? 'ninguna vencida' : `${vencidas} vencida${vencidas === 1 ? '' : 's'}`}
          </span>
        </div>
        <div className="stat">
          <span className="stat-k">Bajas IMSS por procesar</span>
          <span className="stat-v">{bajas}</span>
          <span className="stat-f">de sus clientes</span>
        </div>
      </div>

      <div className="sec-head">
        <h3>Cartera asignada</h3>
        <span className="sec-hint">
          {cartera.length === 0 ? 'sin clientes' : `${cartera.length} ${cartera.length === 1 ? 'cuenta' : 'cuentas'}`}
        </span>
      </div>
      {cartera.length === 0 ? <Empty icon="clientes">Todavía no tiene cuentas asignadas</Empty> : (
        <div className="mini">
          <table className="tbl">
            <thead>
              <tr><th>Cliente</th><th>Régimen</th><th>Estatus</th><th className="right">Próx. vencimiento</th></tr>
            </thead>
            <tbody>
              {cartera.map(c => {
                const prox = sel.proximaDe(state, c.id)
                const v = prox ? textoVence(prox.vence) : null
                return (
                  <tr key={c.id}>
                    <td className="k">{c.nombre}</td>
                    <td className="text-tx-2">{REGIMEN_LABELS[c.regimen]}</td>
                    <td><Badge tono={TONO_ESTATUS[c.estatus]}>{ESTATUS_CLIENTE_LABELS[c.estatus]}</Badge></td>
                    <td className="right">
                      {v ? <Badge tono={v.tono}>{v.texto}</Badge>
                        : c.estatus === 'activo' ? <Badge tono="ok">Al día</Badge>
                          : <span className="text-tx-3">—</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  )
}

/* ---------- Edición ---------- */
function MiembroForm({ miembro, onClose }: { miembro: Miembro; onClose: () => void }) {
  const { dispatch } = useStore()
  const [m, setM] = React.useState<Miembro>(miembro)
  const set = (k: keyof Miembro, v: unknown) => setM(s => ({ ...s, [k]: v }))

  return (
    <Modal title="Editar colaborador" sub={m.nombre} onClose={onClose} width={520}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" onClick={() => {
          dispatch({ type: 'GUARDAR_MIEMBRO', miembro: { ...m, nombre: m.nombre.trim() } })
          onClose()
        }}>Guardar</Btn>
      </>}>
      <div className="form-grid">
        <Field label="Nombre" span={2}>
          <Input value={m.nombre} onChange={e => set('nombre', e.target.value)} />
        </Field>
        <Field label="Puesto">
          <Input value={m.puesto} onChange={e => set('puesto', e.target.value)} placeholder="Contadora Senior" />
        </Field>
        <Field label="Rol del sistema">
          <Select value={m.rol} onChange={e => set('rol', e.target.value)}>
            {Object.entries(ROL_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Carga de trabajo (%)" span={2}>
          <Input type="number" min={0} max={100} value={m.carga}
            onChange={e => set('carga', Math.max(0, Math.min(100, Number(e.target.value) || 0)))} />
        </Field>
      </div>
    </Modal>
  )
}

/* ---------- Vista ---------- */
export function EquipoPage() {
  const { state } = useStore()
  const [ficha, setFicha] = React.useState<Miembro | null>(null)
  const [editar, setEditar] = React.useState<Miembro | null>(null)
  const admin = esAdmin(state.usuario?.rol)
  const equipo = sel.equipo(state)

  return (
    <div>
      <PageHead title="Equipo" sub="Colaboradores del despacho y carga de trabajo" />

      <div className="team-grid">
        {equipo.map(m => {
          const asignados = sel.clientesDe(state, m.id).length
          return (
            <Card key={m.id} onClick={() => setFicha(m)}>
              <div className="team-h">
                <Avatar iniciales={m.iniciales} size={42} />
                <div className="min-w-0 flex-1">
                  <div className="team-name truncate">{m.nombre}</div>
                  <div className="team-role truncate">{m.puesto || rolLabel(m.rol)}</div>
                </div>
                {/* El botón vive dentro de una tarjeta clicable: corta la propagación. */}
                {admin && (
                  <Btn icon="editar" className="!h-9 !px-2.5" title="Editar colaborador"
                    onClick={e => { e.stopPropagation(); setEditar(m) }} />
                )}
              </div>
              <p className="team-count">{asignados} {asignados === 1 ? 'cliente asignado' : 'clientes asignados'}</p>
              <div className="team-load">
                <span>Carga de trabajo</span>
                <b>{m.carga}%</b>
              </div>
              <Progress value={m.carga} tono={m.carga >= CARGA_ALTA ? 'warn' : 'ok'} />
              <p className="team-cta">Ver cartera asignada</p>
            </Card>
          )
        })}
      </div>

      {ficha && (
        <MiembroFicha miembro={ficha} onClose={() => setFicha(null)}
          onEditar={() => { setEditar(ficha); setFicha(null) }} />
      )}
      {editar && <MiembroForm miembro={editar} onClose={() => setEditar(null)} />}
    </div>
  )
}
