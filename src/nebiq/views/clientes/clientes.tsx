// ============================================================
//  CLIENTES — la cartera, con ficha, alta y edición.
//
//  Mientras el Pipeline está en pausa (ver `app.tsx`) la vista muestra solo
//  clientes: los prospectos siguen guardados, pero no aparecen aquí porque su
//  lugar es el tablero. Para volver a mostrarlos, cambia `sel.cartera` por
//  `state.clientes` y devuelve la opción «Prospecto» al filtro y al formulario.
//
//  La PRIORIDAD (Alta, Media, Baja) ordena la lista: primero lo que más pesa.
// ============================================================
import * as React from 'react'
import type { Cliente, EtapaPipeline, Prioridad, Regimen } from '../../core/types'
import {
  ESTATUS_CLIENTE_LABELS, ESTATUS_IMSS_LABELS, PRIORIDADES, PRIORIDAD_DEFAULT, PRIORIDAD_LABELS, REGIMEN_LABELS,
  TIPO_DECLARACION_LABELS, TONO_PRIORIDAD, ESTATUS_DECLARACION_LABELS, esAdmin, fmtFecha, fmtFechaCorta,
  prioridadDe, prioridadLabel, sel, textoVence, uid, useStore,
} from '../../core/store'
import {
  Avatar, Badge, Btn, Card, Confirm, Empty, Field, IconBtn, Input, Modal, PageHead, Search, Select, TextArea,
} from '../../core/ui'
import { borrarExpediente } from '../../core/fiscal/store'

/** Tono de la insignia de estatus. */
const TONO_ESTATUS = { activo: 'ok', prospecto: 'warn', inactivo: 'neutral' } as const

const vacio = (): Cliente => ({
  id: '', nombre: '', rfc: '', regimen: 'moral', estatus: 'activo',
  encargadoId: '', prioridad: PRIORIDAD_DEFAULT, contacto: '', telefono: '', email: '', notas: '',
})

/** Estatus que se pueden elegir: sin «Prospecto» mientras el Pipeline está en pausa. */
const ESTATUS_ELEGIBLES = Object.entries(ESTATUS_CLIENTE_LABELS).filter(([k]) => k !== 'prospecto')

/* ---------- Ficha ---------- */
function Ficha({ cliente, onClose, onEditar }: { cliente: Cliente; onClose: () => void; onEditar: () => void }) {
  const { state } = useStore()
  const c = sel.cliente(state, cliente.id) ?? cliente
  const declaraciones = sel.declaracionesDe(state, c.id)
  const movimientos = sel.imssDe(state, c.id)
  const encargado = sel.miembro(state, c.encargadoId)

  const pendientes = declaraciones.filter(d => d.estatus === 'pendiente').length
  const bajasPend = movimientos.filter(m => m.estatus === 'baja_pendiente').length

  return (
    <Modal title={c.nombre} sub={REGIMEN_LABELS[c.regimen]} onClose={onClose} width={660}
      footer={<>
        <Btn onClick={onClose}>Cerrar</Btn>
        <Btn variant="primary" icon="editar" onClick={onEditar}>Editar datos</Btn>
      </>}>
      {/* Identidad de un vistazo: estatus, RFC y de quién es la cuenta. */}
      <div className="ficha-band">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <Badge tono={TONO_ESTATUS[c.estatus]}>{ESTATUS_CLIENTE_LABELS[c.estatus]}</Badge>
          <Badge tono={TONO_PRIORIDAD[prioridadDe(c)]}>Prioridad {prioridadLabel(c)}</Badge>
          <span className="chip-mono">{c.rfc}</span>
        </div>
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar iniciales={encargado?.iniciales ?? '··'} size={32} />
          <div className="min-w-0">
            <div className="ficha-owner-k truncate">{encargado?.nombre ?? 'Sin asignar'}</div>
            <div className="ficha-owner-s">Encargado de la cuenta</div>
          </div>
        </div>
      </div>

      <div className="sec-head">
        <h3>Datos generales</h3>
      </div>
      <div className="kv-grid">
        <div>
          <div className="kv-k">Contacto</div>
          <div className="kv-v">{c.contacto || '—'}</div>
        </div>
        <div>
          <div className="kv-k">Teléfono</div>
          <div className="kv-v">{c.telefono || '—'}</div>
        </div>
        <div>
          <div className="kv-k">Correo</div>
          <div className="kv-v">{c.email || '—'}</div>
        </div>
        <div>
          <div className="kv-k">{c.estatus === 'prospecto' ? 'En pipeline desde' : 'Cliente desde'}</div>
          <div className="kv-v">{fmtFecha(c.estatus === 'prospecto' ? c.etapaDesde : c.desde)}</div>
        </div>
        {c.notas && (
          <div className="col-span-2">
            <div className="kv-k">Notas</div>
            <div className="kv-v kv-v-normal">{c.notas}</div>
          </div>
        )}
      </div>

      <div className="sec-head">
        <h3>Declaraciones</h3>
        <span className="sec-hint">
          {declaraciones.length === 0 ? 'ninguna registrada'
            : `${declaraciones.length} en total · ${pendientes === 0 ? 'al día' : `${pendientes} pendiente${pendientes === 1 ? '' : 's'}`}`}
        </span>
      </div>
      {declaraciones.length === 0 ? <Empty icon="calendario">Sin declaraciones registradas</Empty> : (
        <div className="mini">
          <table className="tbl">
            <thead><tr><th>Tipo</th><th>Vence</th><th className="right">Estatus</th></tr></thead>
            <tbody>
              {declaraciones.map(d => {
                const v = d.estatus === 'pendiente' ? textoVence(d.vence) : null
                return (
                  <tr key={d.id}>
                    <td className="k">{TIPO_DECLARACION_LABELS[d.tipo]}</td>
                    <td className="text-tx-2">{fmtFecha(d.vence)}</td>
                    <td className="right">
                      {v ? <Badge tono={v.tono}>{v.texto}</Badge>
                        : <Badge tono="ok">{ESTATUS_DECLARACION_LABELS[d.estatus]}</Badge>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="sec-head">
        <h3>Personal en IMSS</h3>
        <span className="sec-hint">
          {movimientos.length === 0 ? 'sin movimientos'
            : `${movimientos.length} ${movimientos.length === 1 ? 'registro' : 'registros'} · ${bajasPend === 0 ? 'sin bajas pendientes' : `${bajasPend} baja${bajasPend === 1 ? '' : 's'} por procesar`}`}
        </span>
      </div>
      {movimientos.length === 0 ? <Empty icon="imss">Sin movimientos registrados</Empty> : (
        <div className="mini">
          <table className="tbl">
            <thead><tr><th>Empleado</th><th>Fecha</th><th className="right">Estatus</th></tr></thead>
            <tbody>
              {movimientos.map(m => (
                <tr key={m.id}>
                  <td className="k">{m.empleado}</td>
                  <td className="text-tx-2">{fmtFechaCorta(m.fecha)}</td>
                  <td className="right">
                    <Badge tono={m.estatus === 'activo' ? 'ok' : m.estatus === 'baja_pendiente' ? 'warn' : 'neutral'}>
                      {ESTATUS_IMSS_LABELS[m.estatus]}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  )
}

/* ---------- Alta / edición ---------- */
export function ClienteForm({ cliente, onClose }: { cliente?: Cliente; onClose: () => void }) {
  const { state, dispatch, registrar } = useStore()
  const nuevo = !cliente
  const [c, setC] = React.useState<Cliente>(() => cliente ?? { ...vacio(), encargadoId: sel.equipo(state)[0]?.id ?? '' })
  const set = (k: keyof Cliente, v: unknown) => setC(s => ({ ...s, [k]: v }))

  const valido = c.nombre.trim().length > 1 && c.rfc.trim().length >= 12 && !!c.encargadoId

  const guardar = () => {
    const final: Cliente = {
      ...c,
      id: c.id || uid('c'),
      nombre: c.nombre.trim(),
      rfc: c.rfc.trim().toUpperCase(),
      // En el pipeline solo viven los prospectos y los ya convertidos: un
      // cliente convertido conserva su etapa para no caerse de la columna
      // «Convertido» cada vez que se le editan datos.
      etapa: c.estatus === 'prospecto' ? (c.etapa ?? 'contactado')
        : c.etapa === 'convertido' ? 'convertido' : undefined,
      etapaDesde: c.estatus === 'prospecto' || c.etapa === 'convertido'
        ? (c.etapaDesde ?? new Date().toISOString()) : undefined,
      desde: c.estatus === 'activo' ? (c.desde ?? new Date().toISOString().slice(0, 10)) : c.desde,
    }
    dispatch({ type: 'GUARDAR_CLIENTE', cliente: final })
    registrar(
      nuevo
        ? `dio de alta a ${final.nombre} como ${final.estatus === 'prospecto' ? 'prospecto' : 'cliente'}.`
        : `actualizó los datos de ${final.nombre}.`,
      final.estatus === 'prospecto' ? 'prospecto' : 'cliente',
    )
    onClose()
  }

  return (
    <Modal title={nuevo ? 'Nuevo cliente' : 'Editar cliente'}
      sub={nuevo ? 'Se puede dar de alta como prospecto y convertirlo después.' : c.nombre}
      onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" disabled={!valido} onClick={guardar}>Guardar</Btn>
      </>}>
      <div className="form-grid">
        <Field label="Nombre o razón social" span={2}>
          <Input value={c.nombre} onChange={e => set('nombre', e.target.value)} placeholder="Empresa ABC S.A. de C.V." />
        </Field>
        <Field label="RFC">
          <Input value={c.rfc} onChange={e => set('rfc', e.target.value.toUpperCase())} placeholder="ABC120345K7A" maxLength={13} />
        </Field>
        <Field label="Régimen fiscal">
          <Select value={c.regimen} onChange={e => set('regimen', e.target.value as Regimen)}>
            {Object.entries(REGIMEN_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Estatus">
          <Select value={c.estatus} onChange={e => set('estatus', e.target.value)}>
            {ESTATUS_ELEGIBLES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Prioridad">
          <Select value={prioridadDe(c)} onChange={e => set('prioridad', Number(e.target.value) as Prioridad)}>
            {PRIORIDADES.map(n => <option key={n} value={n}>{PRIORIDAD_LABELS[n]}</option>)}
          </Select>
        </Field>
        <Field label="Encargado">
          <Select value={c.encargadoId} onChange={e => set('encargadoId', e.target.value)}>
            {sel.equipo(state).map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </Select>
        </Field>
        {c.estatus === 'prospecto' && (
          <Field label="Etapa del pipeline" span={2}>
            <Select value={c.etapa ?? 'contactado'} onChange={e => set('etapa', e.target.value as EtapaPipeline)}>
              <option value="contactado">Contactado</option>
              <option value="propuesta">Propuesta enviada</option>
              <option value="negociacion">Negociación</option>
            </Select>
          </Field>
        )}
        <Field label="Contacto">
          <Input value={c.contacto ?? ''} onChange={e => set('contacto', e.target.value)} placeholder="Nombre de quien atiende" />
        </Field>
        <Field label="Teléfono">
          <Input value={c.telefono ?? ''} onChange={e => set('telefono', e.target.value)} placeholder="55 1234 5678" />
        </Field>
        <Field label="Correo" span={2}>
          <Input type="email" value={c.email ?? ''} onChange={e => set('email', e.target.value)} placeholder="contacto@empresa.mx" />
        </Field>
        <Field label="Notas" span={2}>
          <TextArea value={c.notas ?? ''} onChange={e => set('notas', e.target.value)} placeholder="Contexto de la cuenta…" />
        </Field>
      </div>
    </Modal>
  )
}

/* ---------- Vista ---------- */
export function ClientesPage() {
  const { state, dispatch, registrar } = useStore()
  const [q, setQ] = React.useState('')
  const [estatus, setEstatus] = React.useState('')
  const [regimen, setRegimen] = React.useState('')
  const [prioridad, setPrioridad] = React.useState('')
  const [encargado, setEncargado] = React.useState('')
  const [ficha, setFicha] = React.useState<Cliente | null>(null)
  const [form, setForm] = React.useState<Cliente | 'nuevo' | null>(null)
  const [borrar, setBorrar] = React.useState<Cliente | null>(null)
  const admin = esAdmin(state.usuario?.rol)

  // `sel.cartera` deja fuera a los prospectos y ordena por prioridad.
  const filtrados = sel.cartera(state).filter(c => {
    if (estatus && c.estatus !== estatus) return false
    if (regimen && c.regimen !== regimen) return false
    if (prioridad && prioridadDe(c) !== Number(prioridad)) return false
    if (encargado && c.encargadoId !== encargado) return false
    if (q) {
      const t = q.toLowerCase()
      if (!c.nombre.toLowerCase().includes(t) && !c.rfc.toLowerCase().includes(t)) return false
    }
    return true
  })

  return (
    <div>
      <PageHead title="Clientes" sub={`${filtrados.length} resultados · ordenados por prioridad`}
        right={<Btn variant="primary" icon="mas" onClick={() => setForm('nuevo')}>Nuevo cliente</Btn>} />

      <div className="filters">
        <Search value={q} onChange={setQ} placeholder="Buscar por nombre o RFC..." />
        <Select value={estatus} onChange={e => setEstatus(e.target.value)}>
          <option value="">Todos los estatus</option>
          {ESTATUS_ELEGIBLES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select value={prioridad} onChange={e => setPrioridad(e.target.value)}>
          <option value="">Todas las prioridades</option>
          {PRIORIDADES.map(n => <option key={n} value={n}>Prioridad {PRIORIDAD_LABELS[n]}</option>)}
        </Select>
        <Select value={regimen} onChange={e => setRegimen(e.target.value)}>
          <option value="">Todos los regímenes</option>
          {Object.entries(REGIMEN_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select value={encargado} onChange={e => setEncargado(e.target.value)}>
          <option value="">Todos los encargados</option>
          {sel.equipo(state).map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
        </Select>
      </div>

      <Card pad={false}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Cliente</th><th>RFC</th><th>Régimen</th><th>Prioridad</th><th>Estatus</th>
              <th>Encargado</th><th>Próx. vencimiento</th><th className="right">Acción</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map(c => {
              const prox = sel.proximaDe(state, c.id)
              const v = prox ? textoVence(prox.vence) : null
              return (
                <tr key={c.id}>
                  <td className="k">{c.nombre}</td>
                  <td className="rfc">{c.rfc}</td>
                  <td>{REGIMEN_LABELS[c.regimen]}</td>
                  <td><Badge tono={TONO_PRIORIDAD[prioridadDe(c)]}>{prioridadLabel(c)}</Badge></td>
                  <td><Badge tono={TONO_ESTATUS[c.estatus]}>{ESTATUS_CLIENTE_LABELS[c.estatus]}</Badge></td>
                  <td>{sel.miembroNombre(state, c.encargadoId)}</td>
                  <td>
                    {v ? <Badge tono={v.tono}>{v.texto}</Badge>
                      : c.estatus === 'activo' ? <Badge tono="ok">Al día</Badge>
                        : <Badge tono="neutral">—</Badge>}
                  </td>
                  <td className="right">
                    <div className="row-actions">
                      <button type="button" className="text-brand font-bold text-[13.2px] cursor-pointer bg-transparent border-0 whitespace-nowrap"
                        onClick={() => setFicha(c)}>Ver ficha</button>
                      {admin && <IconBtn icon="borrar" title="Eliminar cliente" onClick={() => setBorrar(c)} />}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {filtrados.length === 0 && <Empty icon="clientes">Ningún cliente coincide con los filtros</Empty>}
      </Card>

      {ficha && <Ficha cliente={ficha} onClose={() => setFicha(null)}
        onEditar={() => { setForm(ficha); setFicha(null) }} />}
      {form && <ClienteForm cliente={form === 'nuevo' ? undefined : form} onClose={() => setForm(null)} />}
      {borrar && (
        <Confirm title="Eliminar cliente"
          message={<>Se eliminará <b>{borrar.nombre}</b> junto con sus declaraciones, sus movimientos de IMSS y sus CFDI. Esto no se puede deshacer.</>}
          onConfirm={() => {
            dispatch({ type: 'ELIMINAR_CLIENTE', id: borrar.id })
            // El expediente fiscal vive fuera del snapshot: se borra aparte.
            void borrarExpediente(borrar.id)
            registrar(`eliminó a ${borrar.nombre} de la cartera.`, 'cliente')
          }}
          onClose={() => setBorrar(null)} />
      )}
    </div>
  )
}
