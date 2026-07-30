// ============================================================
//  REPSE — control del registro ante la STPS de los clientes que prestan
//  servicios especializados.
//
//  Lleva los tres relojes que explica `core/repse.ts`:
//    · el registro, con vigencia de 3 años y ventana de renovación
//    · el expediente de documentos, con las opiniones de cumplimiento
//      caducando cada mes
//    · las informativas cuatrimestrales ICSOE (IMSS) y SISUB (INFONAVIT)
// ============================================================
import * as React from 'react'
import type { ObligacionRepse, RegistroRepse } from '../../core/types'
import {
  DOC_LABELS, ESTATUS_REGISTRO_LABELS, TONO_DOC, TONO_REGISTRO,
  esAdmin, estatusDoc, estatusRegistro, fmtFecha, fmtPeso,
  sel, textoVence, uid, useStore,
} from '../../core/store'
import {
  DOC_POR_CLAVE, DOCS_REPSE, OBLIGACIONES, VIGENCIA_ANIOS,
  etiquetaPeriodo, limitePeriodo, periodoDe, periodoSiguiente,
  vencimientoDoc, vencimientoRegistro,
} from '../../core/repse'
import { borrarArchivo, guardarArchivo, leerArchivo } from '../../core/persist'
import {
  Badge, Btn, Card, Confirm, Empty, Field, IconBtn, Input, KPI, Modal,
  PageHead, Search, Select, TextArea,
} from '../../core/ui'
import { Icon } from '../../core/icons'

/** Formatos que se aceptan en el expediente. */
const FORMATOS = '.pdf,.jpg,.jpeg,.png,.xml,.zip'

/** Guarda un archivo en el expediente, reemplazando el documento previo del
 *  mismo tipo si ya había uno. Lo comparten la zona de carga y cada fila. */
function useSubirDoc() {
  const { state, dispatch, registrar } = useStore()
  return React.useCallback(async (clienteId: string, clave: string, archivo: File) => {
    const previo = state.repseDocs.find(d => d.clienteId === clienteId && d.tipo === clave)
    const id = previo?.id ?? uid('rd')
    const cargadoEl = new Date().toISOString()
    const vence = vencimientoDoc(clave, cargadoEl)
    // El binario va al almacén de archivos; el estado solo guarda la ficha.
    const guardado = await guardarArchivo(id, archivo)
    dispatch({
      type: 'GUARDAR_REPSE_DOC',
      documento: {
        id, clienteId, tipo: clave, archivo: archivo.name,
        tamano: archivo.size, cargadoEl, guardado,
        ...(vence ? { vence } : {}),
      },
    })
    registrar(
      `cargó ${DOC_POR_CLAVE[clave]?.label ?? clave} de ${sel.clienteNombre(state, clienteId)} al expediente REPSE.`,
      'repse',
    )
  }, [state, dispatch, registrar])
}

/** Adivina a qué documento del catálogo corresponde un archivo por su nombre.
 *  Devuelve null si no hay pista clara; entonces se pregunta. */
function adivinarTipo(nombre: string): string | null {
  const n = nombre.toLowerCase()
  // Primero la clave exacta del catálogo (así se nombran los archivos demo).
  for (const t of DOCS_REPSE) if (n.includes(t.clave)) return t.clave
  // Después, cómo los nombra la gente en la práctica.
  const pistas: [RegExp, string][] = [
    [/32.?d|opinion.*sat|sat.*opinion/, 'opinion_sat'],
    [/opinion.*imss|imss.*opinion/, 'opinion_imss'],
    [/opinion.*infonavit|infonavit.*opinion/, 'opinion_infonavit'],
    [/csf|situacion.*fiscal/, 'csf'],
    [/acta/, 'acta_constitutiva'],
    [/poder/, 'poder_legal'],
    [/patronal/, 'registro_patronal'],
    [/domicilio|recibo|cfe|predial/, 'domicilio'],
    [/contrato/, 'contrato'],
    [/repse|constancia/, 'constancia_repse'],
  ]
  for (const [re, clave] of pistas) if (re.test(n)) return clave
  return null
}

/* ---------- Zona de carga ----------
   Botón grande que además acepta arrastrar y varios archivos de golpe. Lo que
   se reconoce por el nombre entra directo a su casilla; lo demás se queda
   esperando a que se le diga qué documento es. */
function ZonaCarga({ clienteId }: { clienteId: string }) {
  const subirDoc = useSubirDoc()
  const entrada = React.useRef<HTMLInputElement>(null)
  const [sobre, setSobre] = React.useState(false)
  const [pendientes, setPendientes] = React.useState<{ id: string; archivo: File; clave: string }[]>([])
  const [aviso, setAviso] = React.useState('')

  const recibir = async (lista: FileList | null) => {
    if (!lista?.length) return
    const archivos = Array.from(lista)
    const sinReconocer: { id: string; archivo: File; clave: string }[] = []
    let reconocidos = 0
    for (const archivo of archivos) {
      const clave = adivinarTipo(archivo.name)
      if (clave) {
        await subirDoc(clienteId, clave, archivo)
        reconocidos++
      } else {
        sinReconocer.push({ id: uid('pend'), archivo, clave: '' })
      }
    }
    setPendientes(p => [...p, ...sinReconocer])
    setAviso(
      reconocidos > 0
        ? `${reconocidos} ${reconocidos === 1 ? 'archivo reconocido y guardado' : 'archivos reconocidos y guardados'}` +
          (sinReconocer.length ? `; ${sinReconocer.length} por identificar` : '')
        : '',
    )
  }

  const asignar = async (p: { id: string; archivo: File; clave: string }) => {
    await subirDoc(clienteId, p.clave, p.archivo)
    setPendientes(xs => xs.filter(x => x.id !== p.id))
  }

  return (
    <>
      <div
        className={'dropzone' + (sobre ? ' over' : '')}
        role="button" tabIndex={0}
        onClick={() => entrada.current?.click()}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); entrada.current?.click() } }}
        onDragOver={e => { e.preventDefault(); setSobre(true) }}
        onDragLeave={() => setSobre(false)}
        onDrop={e => { e.preventDefault(); setSobre(false); void recibir(e.dataTransfer.files) }}
      >
        <span className="dz-icon"><Icon name="subir" size={20} /></span>
        <span className="min-w-0">
          <span className="dz-k">Subir archivos al expediente</span>
          <span className="dz-s">
            Arrástralos aquí o haz clic para elegirlos · varios a la vez · PDF, imagen, XML o ZIP
          </span>
        </span>
        <input ref={entrada} type="file" className="hidden" multiple accept={FORMATOS}
          onChange={e => { void recibir(e.target.files); e.target.value = '' }} />
      </div>

      {aviso && <p className="dz-aviso"><Icon name="check" size={13} /> {aviso}</p>}

      {pendientes.length > 0 && (
        <div className="asignar">
          <p className="asignar-k">No reconocí estos archivos. ¿Qué documento son?</p>
          {pendientes.map(p => (
            <div key={p.id} className="asignar-row">
              <Icon name="archivo" size={16} className="text-tx-3 shrink-0" />
              <span className="flex-1 min-w-0 truncate text-[13px]">
                {p.archivo.name} <span className="text-tx-3">· {fmtPeso(p.archivo.size)}</span>
              </span>
              <Select value={p.clave} className="!w-[210px]"
                onChange={e => setPendientes(xs => xs.map(x => x.id === p.id ? { ...x, clave: e.target.value } : x))}>
                <option value="">Elige el documento…</option>
                {DOCS_REPSE.map(t => <option key={t.clave} value={t.clave}>{t.label}</option>)}
              </Select>
              <Btn variant="primary" icon="check" className="!h-9 !px-3" disabled={!p.clave}
                onClick={() => void asignar(p)}>Guardar</Btn>
              <IconBtn icon="cerrar" title="Descartar"
                onClick={() => setPendientes(xs => xs.filter(x => x.id !== p.id))} />
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/* ---------- Expediente: una fila por documento del catálogo ---------- */
function FilaDoc({ clienteId, tipo }: { clienteId: string; tipo: typeof DOCS_REPSE[number] }) {
  const { state, dispatch } = useStore()
  const subirDoc = useSubirDoc()
  const doc = sel.docDe(state, clienteId, tipo.clave)
  const est = estatusDoc(doc)
  const entrada = React.useRef<HTMLInputElement>(null)
  const [ocupado, setOcupado] = React.useState(false)

  const subir = async (archivo: File) => {
    setOcupado(true)
    await subirDoc(clienteId, tipo.clave, archivo)
    setOcupado(false)
  }

  const descargar = async () => {
    if (!doc) return
    const blob = await leerArchivo(doc.id)
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = doc.archivo
    a.click()
    URL.revokeObjectURL(url)
  }

  const quitar = () => {
    if (!doc) return
    void borrarArchivo(doc.id)
    dispatch({ type: 'ELIMINAR_REPSE_DOC', id: doc.id })
  }

  return (
    <div className="doc-row">
      <div className="min-w-0 flex-1">
        <div className="doc-k">{tipo.label}</div>
        <div className="doc-s">
          {doc
            ? <>
              {doc.archivo} · {fmtPeso(doc.tamano)} · cargado {fmtFecha(doc.cargadoEl)}
              {doc.vence && <> · vence {fmtFecha(doc.vence)}</>}
            </>
            : (tipo.nota ?? (tipo.vigenciaDias ? `Vigencia de ${tipo.vigenciaDias} días` : 'Sin vigencia'))}
        </div>
      </div>

      <Badge tono={TONO_DOC[est]}>{DOC_LABELS[est]}</Badge>

      <div className="flex items-center gap-1.5 shrink-0">
        {doc?.guardado && <IconBtn icon="descargar" title="Descargar archivo" onClick={descargar} />}
        <input ref={entrada} type="file" className="hidden" accept={FORMATOS}
          onChange={e => { const f = e.target.files?.[0]; if (f) void subir(f); e.target.value = '' }} />
        <Btn icon="subir" className="!h-9 !px-3" disabled={ocupado}
          onClick={() => entrada.current?.click()}>
          {doc ? 'Reemplazar' : 'Cargar'}
        </Btn>
        {doc && <IconBtn icon="borrar" title="Quitar del expediente" onClick={quitar} />}
      </div>
    </div>
  )
}

/* ---------- Ficha del cliente en REPSE ----------
   Va ligada al CLIENTE, no al registro: el expediente se puede armar antes de
   estar registrado ante la STPS (de hecho es lo normal, porque el trámite pide
   esos documentos). El bloque de registro e informativas solo aparece cuando ya
   hay folio. */
function RepseFicha({ clienteId, onClose, onEditar, onRegistrar }: {
  clienteId: string
  onClose: () => void
  onEditar: (r: RegistroRepse) => void
  onRegistrar: () => void
}) {
  const { state, dispatch, registrar } = useStore()
  const admin = esAdmin(state.usuario?.rol)
  const cliente = sel.cliente(state, clienteId)
  const r = sel.repseDe(state, clienteId)
  const avance = sel.avanceExpediente(state, clienteId)
  const obligaciones = sel.obligacionesDe(state, clienteId)
  const pendientes = obligaciones.filter(o => o.estatus === 'pendiente').length
  const [acuse, setAcuse] = React.useState<ObligacionRepse | null>(null)

  const presentar = (o: ObligacionRepse) => {
    dispatch({
      type: 'GUARDAR_REPSE_OBLIGACION',
      obligacion: { ...o, estatus: 'presentada', presentadaEl: new Date().toISOString() },
    })
    registrar(
      `presentó el ${OBLIGACIONES[o.tipo].label} ${etiquetaPeriodo(o.periodo)} de ${sel.clienteNombre(state, o.clienteId)}.`,
      'repse',
    )
  }

  /** Abre el ciclo siguiente para los dos trámites, si no existe ya. */
  const abrirSiguienteCiclo = () => {
    const periodo = periodoSiguiente(obligaciones[0]?.periodo ?? periodoDe())
    for (const tipo of ['icsoe', 'sisub'] as const) {
      if (state.repseObligaciones.some(o => o.clienteId === clienteId && o.tipo === tipo && o.periodo === periodo)) continue
      dispatch({
        type: 'GUARDAR_REPSE_OBLIGACION',
        obligacion: {
          id: uid('ro'), clienteId, tipo, periodo,
          limite: limitePeriodo(periodo), estatus: 'pendiente',
        },
      })
    }
    registrar(`abrió el ciclo ${etiquetaPeriodo(periodo)} de ${sel.clienteNombre(state, clienteId)}.`, 'repse')
  }

  const est = r ? estatusRegistro(r) : null
  const vig = r ? textoVence(r.vence) : null

  return (
    <Modal title={cliente?.nombre ?? 'Cliente'}
      sub={r ? `Registro REPSE · ${r.folio}` : 'Sin registro ante la STPS'}
      onClose={onClose} width={760}
      footer={<>
        <Btn onClick={onClose}>Cerrar</Btn>
        {admin && (r
          ? <Btn variant="primary" icon="editar" onClick={() => onEditar(r)}>Editar registro</Btn>
          : <Btn variant="primary" icon="mas" onClick={onRegistrar}>Registrar en REPSE</Btn>)}
      </>}>
      <div className="ficha-band">
        {r && est
          ? <>
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <Badge tono={TONO_REGISTRO[est]}>{ESTATUS_REGISTRO_LABELS[est]}</Badge>
              <span className="chip-mono">{r.folio}</span>
            </div>
            <div className="text-right">
              <div className="ficha-owner-k">{fmtFecha(r.vence)}</div>
              <div className="ficha-owner-s">
                {est === 'cancelado' ? 'registro cancelado'
                  : est === 'vencido' ? vig!.texto
                    : `vigencia · ${vig!.texto.toLowerCase()}`}
              </div>
            </div>
          </>
          : <>
            <div className="flex items-center gap-2.5 min-w-0">
              <Badge tono="neutral">Sin registro</Badge>
              <span className="text-[13px] text-tx-2">No está inscrito ante la STPS</span>
            </div>
            <div className="ficha-owner-s">El expediente se puede armar de una vez: el trámite pide estos documentos</div>
          </>}
      </div>

      <div className="mini-stats">
        <div className="stat">
          <span className="stat-k">Expediente</span>
          <span className="stat-v">{avance.ok}/{avance.total}</span>
          <span className="stat-f">documentos vigentes</span>
        </div>
        <div className="stat">
          <span className="stat-k">Informativas pendientes</span>
          <span className="stat-v">{pendientes}</span>
          <span className="stat-f">{r ? 'ICSOE y SISUB' : 'aplican al registrarse'}</span>
        </div>
        <div className="stat">
          <span className="stat-k">Vigencia del registro</span>
          <span className="stat-v">{r ? `${VIGENCIA_ANIOS} años` : '—'}</span>
          <span className="stat-f">{r ? `desde ${fmtFecha(r.registradoEl)}` : 'sin folio todavía'}</span>
        </div>
      </div>

      {r && (
        <>
          <div className="sec-head"><h3>Actividades registradas</h3></div>
          <p className="text-[13.5px] text-tx-1 leading-relaxed">{r.actividades || '—'}</p>
          {r.notas && <p className="text-[12.8px] text-tx-2 mt-2 leading-relaxed">{r.notas}</p>}
        </>
      )}

      <div className="sec-head">
        <h3>Expediente de documentos</h3>
        <span className="sec-hint">
          {avance.ok}/{avance.total} · {avance.ok === avance.total ? 'completo' : `faltan ${avance.total - avance.ok}`}
        </span>
      </div>
      <ZonaCarga clienteId={clienteId} />
      <div className="doc-list mt-3">
        {DOCS_REPSE.map(t => <FilaDoc key={t.clave} clienteId={clienteId} tipo={t} />)}
      </div>

      <div className="sec-head">
        <h3>Informativas cuatrimestrales</h3>
        {r && <Btn icon="mas" className="!h-8 !px-2.5" onClick={abrirSiguienteCiclo}>Abrir siguiente ciclo</Btn>}
      </div>
      {obligaciones.length === 0 ? (
        <Empty icon="calendario">
          {r ? 'Sin ciclos registrados' : 'ICSOE y SISUB aplican una vez que el cliente esté registrado'}
        </Empty>
      ) : (
        <div className="mini">
          <table className="tbl">
            <thead>
              <tr><th>Trámite</th><th>Periodo</th><th>Límite</th><th>Estatus</th><th className="right">Acción</th></tr>
            </thead>
            <tbody>
              {obligaciones.map(o => {
                const v = o.estatus === 'pendiente' ? textoVence(o.limite) : null
                return (
                  <tr key={o.id}>
                    <td className="k" title={OBLIGACIONES[o.tipo].descripcion}>
                      {OBLIGACIONES[o.tipo].label}
                      <span className="text-tx-3 font-normal"> · {OBLIGACIONES[o.tipo].ante}</span>
                    </td>
                    <td className="text-tx-2">{etiquetaPeriodo(o.periodo)}</td>
                    <td className="text-tx-2">{fmtFecha(o.limite)}</td>
                    <td>
                      {v ? <Badge tono={v.tono}>{v.texto}</Badge> : <Badge tono="ok">Presentada</Badge>}
                    </td>
                    <td className="right">
                      <div className="row-actions">
                        {o.estatus === 'pendiente'
                          ? <Btn variant="soft" icon="check" className="!h-8 !px-2.5" onClick={() => presentar(o)}>Presentada</Btn>
                          : <span className="text-[12.5px] text-tx-3">{o.acuse ?? 'sin acuse'}</span>}
                        <IconBtn icon="archivo" title="Capturar acuse" onClick={() => setAcuse(o)} />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {acuse && <AcuseModal obligacion={acuse} onClose={() => setAcuse(null)} />}
    </Modal>
  )
}

/* ---------- Acuse de una informativa ---------- */
function AcuseModal({ obligacion, onClose }: { obligacion: ObligacionRepse; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const [valor, setValor] = React.useState(obligacion.acuse ?? '')
  return (
    <Modal title={`Acuse ${OBLIGACIONES[obligacion.tipo].label}`} width={460}
      sub={`${sel.clienteNombre(state, obligacion.clienteId)} · ${etiquetaPeriodo(obligacion.periodo)}`}
      onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" onClick={() => {
          dispatch({ type: 'GUARDAR_REPSE_OBLIGACION', obligacion: { ...obligacion, acuse: valor.trim() || undefined } })
          onClose()
        }}>Guardar</Btn>
      </>}>
      <Field label="Folio del acuse">
        <Input value={valor} onChange={e => setValor(e.target.value)} autoFocus
          placeholder={obligacion.tipo === 'icsoe' ? 'ICSOE-2026-0441' : 'SISUB-2026-0198'} />
      </Field>
    </Modal>
  )
}

/* ---------- Alta / edición del registro ---------- */
function RepseForm({ registro, onClose }: { registro?: RegistroRepse; onClose: () => void }) {
  const { state, dispatch, registrar } = useStore()
  const nuevo = !registro
  // Solo clientes (no prospectos) y, si es alta, solo los que no tienen registro.
  const candidatos = state.clientes.filter(c =>
    c.estatus !== 'prospecto' && (!nuevo || !sel.repseDe(state, c.id)))
  const [r, setR] = React.useState<RegistroRepse>(() => registro ?? {
    id: '', clienteId: candidatos[0]?.id ?? '', folio: '', actividades: '',
    registradoEl: new Date().toISOString().slice(0, 10),
    vence: vencimientoRegistro(new Date().toISOString().slice(0, 10)),
  })
  const set = (k: keyof RegistroRepse, v: unknown) => setR(s => ({ ...s, [k]: v }))
  const valido = !!r.clienteId && r.folio.trim().length > 3 && !!r.registradoEl

  /** Al cambiar el alta se recalcula el vencimiento: son 3 años exactos. */
  const setAlta = (f: string) => setR(s => ({ ...s, registradoEl: f, vence: vencimientoRegistro(f) }))

  const guardar = () => {
    const final: RegistroRepse = { ...r, id: r.id || uid('r'), folio: r.folio.trim(), actividades: r.actividades.trim() }
    dispatch({ type: 'GUARDAR_REPSE', registro: final })
    // Un alta nueva abre de una vez el ciclo cuatrimestral en curso: es la
    // obligación que nace junto con el registro.
    if (nuevo) {
      const periodo = periodoDe()
      for (const tipo of ['icsoe', 'sisub'] as const) {
        dispatch({
          type: 'GUARDAR_REPSE_OBLIGACION',
          obligacion: {
            id: uid('ro'), clienteId: final.clienteId, tipo, periodo,
            limite: limitePeriodo(periodo), estatus: 'pendiente',
          },
        })
      }
    }
    registrar(
      nuevo
        ? `dio de alta el registro REPSE de ${sel.clienteNombre(state, final.clienteId)}.`
        : `actualizó el registro REPSE de ${sel.clienteNombre(state, final.clienteId)}.`,
      'repse',
    )
    onClose()
  }

  return (
    <Modal title={nuevo ? 'Registrar cliente en REPSE' : 'Editar registro REPSE'}
      sub={nuevo ? `La vigencia se calcula a ${VIGENCIA_ANIOS} años desde el alta.` : sel.clienteNombre(state, r.clienteId)}
      onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="primary" icon="check" disabled={!valido} onClick={guardar}>Guardar</Btn>
      </>}>
      <div className="form-grid">
        <Field label="Cliente" span={2}>
          <Select value={r.clienteId} onChange={e => set('clienteId', e.target.value)} disabled={!nuevo}>
            {candidatos.length === 0 && <option value="">Todos los clientes ya tienen registro</option>}
            {candidatos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Select>
        </Field>
        <Field label="Folio del registro">
          <Input value={r.folio} onChange={e => set('folio', e.target.value)} placeholder="REPSE/2026/012345" />
        </Field>
        <Field label="Fecha de registro">
          <Input type="date" value={r.registradoEl} onChange={e => setAlta(e.target.value)} />
        </Field>
        <Field label="Vence" span={2}>
          <Input value={fmtFecha(r.vence)} readOnly className="!bg-surface-2 !text-tx-2" />
        </Field>
        <Field label="Actividades especializadas registradas" span={2}>
          <TextArea value={r.actividades} onChange={e => set('actividades', e.target.value)}
            placeholder="Mantenimiento industrial y montaje de equipo…" />
        </Field>
        <Field label="Notas" span={2}>
          <TextArea value={r.notas ?? ''} onChange={e => set('notas', e.target.value)} />
        </Field>
        {!nuevo && (
          <Field label="Registro cancelado por la STPS" span={2}>
            <Select value={r.cancelado ? '1' : '0'} onChange={e => set('cancelado', e.target.value === '1')}>
              <option value="0">No, sigue vigente</option>
              <option value="1">Sí, fue cancelado</option>
            </Select>
          </Field>
        )}
      </div>
    </Modal>
  )
}

/* ---------- Vista ---------- */
export function RepsePage() {
  const { state, dispatch, registrar } = useStore()
  const [q, setQ] = React.useState('')
  const [filtro, setFiltro] = React.useState('')
  const [ficha, setFicha] = React.useState<string | null>(null)
  const [form, setForm] = React.useState<RegistroRepse | 'nuevo' | null>(null)
  const [baja, setBaja] = React.useState<RegistroRepse | null>(null)
  const admin = esAdmin(state.usuario?.rol)

  // Una fila por CLIENTE, no por registro: el expediente se arma para cualquiera,
  // y el registro ante la STPS es un dato más de esa fila. Se excluyen los
  // prospectos, que todavía no son clientes del despacho.
  const cartera = state.clientes.filter(c => c.estatus !== 'prospecto')

  // Primero los que ya tienen registro (lo que vence antes arriba), luego el
  // resto en el orden de la cartera.
  const filas = cartera
    .map(c => ({ cliente: c, registro: sel.repseDe(state, c.id), avance: sel.avanceExpediente(state, c.id) }))
    .sort((a, b) => {
      if (!!a.registro !== !!b.registro) return a.registro ? -1 : 1
      if (a.registro && b.registro) return a.registro.vence.localeCompare(b.registro.vence)
      return 0
    })
    .filter(f => {
      if (filtro === 'sin_registro' && f.registro) return false
      if (filtro === 'incompleto' && f.avance.ok === f.avance.total) return false
      if (filtro && filtro !== 'sin_registro' && filtro !== 'incompleto') {
        if (!f.registro || estatusRegistro(f.registro) !== filtro) return false
      }
      if (q) {
        const t = q.toLowerCase()
        if (!f.cliente.nombre.toLowerCase().includes(t) && !(f.registro?.folio.toLowerCase().includes(t))) return false
      }
      return true
    })

  const completos = cartera.filter(c => {
    const a = sel.avanceExpediente(state, c.id)
    return a.ok === a.total
  }).length
  const docsPorVencer = sel.docsPorVencer(state).length
  const informativas = sel.obligacionesPendientes(state)

  return (
    <div>
      <PageHead title="REPSE"
        sub="Registro de Prestadoras de Servicios Especializados u Obras Especializadas · STPS"
        right={admin && <Btn variant="primary" icon="mas" onClick={() => setForm('nuevo')}>Registrar cliente</Btn>} />

      <div className="kpi-grid">
        <KPI label="Clientes con registro" value={state.repse.length} icon="escudo"
          foot={`de ${cartera.length} en cartera`} />
        <KPI label="Expedientes completos" value={`${completos}/${cartera.length}`} icon="archivo"
          foot={`${DOCS_REPSE.length} documentos cada uno`} />
        <KPI label="Documentos por vencer" value={docsPorVencer} icon="reloj" foot="o ya vencidos" />
        <KPI label="Informativas pendientes" value={informativas.length} icon="calendario" foot="ICSOE y SISUB" />
      </div>

      <div className="filters">
        <Search value={q} onChange={setQ} placeholder="Buscar por cliente o folio..." />
        <Select value={filtro} onChange={e => setFiltro(e.target.value)}>
          <option value="">Todos los clientes</option>
          {Object.entries(ESTATUS_REGISTRO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          <option value="sin_registro">Sin registro</option>
          <option value="incompleto">Expediente incompleto</option>
        </Select>
      </div>

      <Card pad={false}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Cliente</th><th>Folio</th><th>Vigencia</th><th>Estatus</th>
              <th>Expediente</th><th>Próx. informativa</th><th className="right">Acción</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ cliente, registro: r, avance }) => {
              const est = r ? estatusRegistro(r) : null
              const completo = avance.ok === avance.total
              const prox = sel.obligacionesDe(state, cliente.id).filter(o => o.estatus === 'pendiente')
                .sort((a, b) => a.limite.localeCompare(b.limite))[0]
              const v = prox ? textoVence(prox.limite) : null
              return (
                <tr key={cliente.id}>
                  <td className="k">{cliente.nombre}</td>
                  <td className="rfc">{r?.folio ?? <span className="text-tx-3">—</span>}</td>
                  <td className="text-tx-2">{r ? fmtFecha(r.vence) : '—'}</td>
                  <td>
                    {est ? <Badge tono={TONO_REGISTRO[est]}>{ESTATUS_REGISTRO_LABELS[est]}</Badge>
                      : <Badge tono="neutral">Sin registro</Badge>}
                  </td>
                  <td>
                    <div className="exp-cell">
                      <Badge tono={completo ? 'ok' : avance.ok === 0 ? 'danger' : 'warn'}>
                        {avance.ok}/{avance.total}
                      </Badge>
                      <span className="exp-bar">
                        <span className={'exp-fill exp-' + (completo ? 'ok' : avance.ok === 0 ? 'danger' : 'warn')}
                          style={{ width: `${(avance.ok / avance.total) * 100}%` }} />
                      </span>
                    </div>
                  </td>
                  <td>
                    {v ? <Badge tono={v.tono}>{OBLIGACIONES[prox!.tipo].label} · {v.texto}</Badge>
                      : r ? <Badge tono="ok">Al día</Badge>
                        : <span className="text-tx-3">—</span>}
                  </td>
                  <td className="right">
                    <div className="row-actions">
                      <Btn icon={avance.ok === 0 ? 'subir' : 'archivo'} className="!h-9 !px-3"
                        onClick={() => setFicha(cliente.id)}>
                        {avance.ok === 0 ? 'Subir archivos' : 'Ver expediente'}
                      </Btn>
                      {admin && r && <IconBtn icon="borrar" title="Dar de baja el registro" onClick={() => setBaja(r)} />}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {filas.length === 0 && <Empty icon="escudo">Ningún cliente coincide con los filtros</Empty>}
      </Card>

      {/* Cola de informativas de todo el despacho: lo que hay que presentar. */}
      <div className="mt-4">
        <Card title="Informativas cuatrimestrales pendientes">
          {informativas.length === 0 ? <Empty icon="check">Todo presentado</Empty> : informativas.map(o => {
            const v = textoVence(o.limite)
            return (
              <div key={o.id} className="list-row">
                <div className="flex-1 min-w-0">
                  <div className="list-k truncate">{sel.clienteNombre(state, o.clienteId)}</div>
                  <div className="list-sub">
                    {OBLIGACIONES[o.tipo].label} ante {OBLIGACIONES[o.tipo].ante} · {etiquetaPeriodo(o.periodo)}
                    {' · límite '}{fmtFecha(o.limite)}
                  </div>
                </div>
                <Badge tono={v.tono}>{v.texto}</Badge>
              </div>
            )
          })}
        </Card>
      </div>

      {/* <p className="nota-legal">
        <Icon name="alerta" size={14} />
        Los plazos (vigencia de {VIGENCIA_ANIOS} años, ventana de renovación e informativas al día 17 de
        enero, mayo y septiembre) están como constantes con nombre en <code>core/repse.ts</code>.
        Confírmalos contra el acuerdo vigente de STPS, IMSS e INFONAVIT antes de operar con ellos.
      </p> */}
    
      {ficha && (
        <RepseFicha clienteId={ficha}
          onClose={() => setFicha(null)}
          onEditar={r => { setForm(r); setFicha(null) }}
          onRegistrar={() => { setForm('nuevo'); setFicha(null) }} />
      )}
      {form && <RepseForm registro={form === 'nuevo' ? undefined : form} onClose={() => setForm(null)} />}
      {baja && (
        <Confirm title="Dar de baja el registro"
          confirmLabel="Dar de baja"
          message={<>Se eliminará el registro REPSE de <b>{sel.clienteNombre(state, baja.clienteId)}</b> junto con su expediente y sus informativas. Esto no se puede deshacer.</>}
          onConfirm={() => {
            sel.docsDe(state, baja.clienteId).forEach(d => void borrarArchivo(d.id))
            dispatch({ type: 'ELIMINAR_REPSE', id: baja.id })
            registrar(`dio de baja el registro REPSE de ${sel.clienteNombre(state, baja.clienteId)}.`, 'repse')
          }}
          onClose={() => setBaja(null)} />
      )}
    </div>
  )
}
