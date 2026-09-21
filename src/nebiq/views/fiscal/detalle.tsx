// ============================================================
//  DETALLE DEL CFDI — lo que dice la factura, en lenguaje de despacho.
//
//  Se arma con lo ya parseado; el XML original solo se lee de IndexedDB si
//  se pide verlo o descargarlo.
// ============================================================
import * as React from 'react'
import type { Cfdi, ExpedienteFiscal, ImpuestoCfdi } from '../../core/fiscal/types'
import {
  TIPO_CFDI_LABELS, TONO_CLASIF, clasificacion, clasificacionLabel, dineroCfdi, etiquetaCampo, fechaCfdi,
  impuestoLabel,
} from '../../core/fiscal/format'
import { eliminarCfdi } from '../../core/fiscal/store'
import { clasificable, moduloDe } from '../../core/fiscal/reglas'
import { nombreSat } from '../../core/fiscal/catalogo-sat'
import { leerXml } from '../../core/persist'
import { esAdmin, useStore } from '../../core/store'
import { Badge, Btn, Confirm, Modal } from '../../core/ui'
import { ClasificarModal } from './clasificar'

function KV({ k, v, mono }: { k: string; v?: React.ReactNode; mono?: boolean }) {
  if (v == null || v === '') return null
  return (
    <div className="min-w-0">
      <div className="kv-k">{k}</div>
      <div className={'kv-v kv-v-normal' + (mono ? ' font-mono text-[12.5px]' : '')}>{v}</div>
    </div>
  )
}

function TablaImpuestos({ lista, moneda }: { lista: ImpuestoCfdi[]; moneda: string }) {
  return (
    <div className="mini tbl-scroll">
      <table className="tbl">
        <thead><tr><th>Impuesto</th><th>Factor</th><th className="num">Tasa</th><th className="num">Base</th><th className="num">Importe</th></tr></thead>
        <tbody>
          {lista.map((t, i) => (
            <tr key={i}>
              <td className="k">{impuestoLabel(t.impuesto)}</td>
              <td>{t.tipoFactor ?? '—'}</td>
              <td className="num">{t.tasa != null ? `${(t.tasa * 100).toFixed(2)}%` : '—'}</td>
              <td className="num">{t.base != null ? dineroCfdi(t.base, moneda) : '—'}</td>
              <td className="num">{dineroCfdi(t.importe, moneda)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function CfdiDetalle({ cfdi, exp, onClose }: { cfdi: Cfdi; exp: ExpedienteFiscal; onClose: () => void }) {
  const { state } = useStore()
  const [xml, setXml] = React.useState<string | null | undefined>(undefined)
  const [verXml, setVerXml] = React.useState(false)
  const [borrar, setBorrar] = React.useState(false)
  const [clasificar, setClasificar] = React.useState(false)
  // La versión viva del expediente: si se clasifica desde aquí, se ve al momento.
  const c = exp.cfdi.find(x => x.id === cfdi.id) ?? cfdi
  const clienteId = exp.clienteId
  const regla = c.reglaId ? exp.reglas[moduloDe(c)].find(r => r.id === c.reglaId) : undefined
  const cuenta = c.cuentaId ? exp.cuentas.find(x => x.id === c.cuentaId) : undefined

  const cargarXml = async () => {
    if (xml !== undefined) return xml
    const x = await leerXml(clienteId, c.id)
    setXml(x)
    return x
  }
  const descargar = async () => {
    const x = await cargarXml()
    if (!x) return
    const url = URL.createObjectURL(new Blob([x], { type: 'application/xml' }))
    const a = document.createElement('a')
    a.href = url
    a.download = c.archivo.toLowerCase().endsWith('.xml') ? c.archivo : `${c.uuid}.xml`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const timbre = (k: string) =>
    Object.entries(c.campos).find(([ruta]) => ruta.endsWith(`TimbreFiscalDigital.@${k}`))?.[1]
  // Complementos distintos al timbre y a pagos: se muestran como datos crudos.
  const otrosComplementos = Object.entries(c.campos).filter(([k]) =>
    k.startsWith('Comprobante.Complemento.') && !k.includes('TimbreFiscalDigital') && !k.includes('.Pagos'))

  const clasif = clasificacion(c)

  return (
    <Modal width={900} onClose={onClose}
      title={`${TIPO_CFDI_LABELS[c.tipo]}${c.serie || c.folio ? ` · ${[c.serie, c.folio].filter(Boolean).join('-')}` : ''}`}
      sub={c.origen === 'emitido' ? `Emitido a ${c.nombreReceptor || c.rfcReceptor}` : `Recibido de ${c.nombreEmisor || c.rfcEmisor}`}
      footer={<>
        {esAdmin(state.usuario?.rol) && <Btn variant="danger" icon="borrar" className="mr-auto" onClick={() => setBorrar(true)}>Eliminar CFDI</Btn>}
        <Btn icon="descargar" onClick={() => void descargar()}>Descargar XML</Btn>
        <Btn variant="primary" onClick={onClose}>Cerrar</Btn>
      </>}>
      <div className="ficha-band">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <Badge tono={c.origen === 'emitido' ? 'ok' : 'neutral'}>{c.origen === 'emitido' ? 'Emitido' : 'Recibido'}</Badge>
          <span className="chip-mono">{c.uuid}</span>
        </div>
        {(c.tipo === 'I' || c.tipo === 'E') && <Badge tono={TONO_CLASIF[clasif]}>{clasificacionLabel(c)}</Badge>}
      </div>

      {clasificable(c) && <>
        <div className="sec-head">
          <h3>Clasificación</h3>
          <Btn icon="editar" className="!h-8" onClick={() => setClasificar(true)}>Clasificar</Btn>
        </div>
        <div className="kv-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <KV k={c.origen === 'emitido' ? 'Ingreso' : 'Gasto'} v={<Badge tono={TONO_CLASIF[clasif]}>{clasificacionLabel(c)}</Badge>} />
          <KV k="Origen" v={c.modoClasif === 'manual' ? 'A mano' : regla ? `Regla «${regla.nombre}»` : 'Ninguna regla coincide'} />
          {c.origen === 'recibido' && (
            <KV k="Cuenta contable" v={cuenta ? `${cuenta.numero} · ${cuenta.nombre} (SAT ${cuenta.codigoSat} ${nombreSat(cuenta.codigoSat)})` : 'Sin asignar'} />
          )}
        </div>
      </>}

      <div className="sec-head"><h3>Datos del comprobante</h3></div>
      <div className="kv-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <KV k="Fecha de emisión" v={fechaCfdi(c.fecha)} />
        <KV k="Versión" v={c.version} />
        <KV k="Lugar de expedición" v={c.lugarExpedicion} />
        <KV k="Método de pago" v={c.metodoPago} />
        <KV k="Forma de pago" v={c.formaPago} />
        <KV k="Moneda" v={c.moneda === 'XXX' ? 'No aplica (CFDI de pago)' : c.moneda === 'MXN' ? 'MXN' : `${c.moneda} · T.C. ${c.tipoCambio}`} />
        <KV k="Condiciones de pago" v={c.condicionesPago} />
        <KV k="Exportación" v={c.exportacion} />
        <KV k="Archivo" v={c.archivo} />
      </div>

      <div className="fiscal-grid mt-5 !mb-0">
        <div>
          <div className="sec-head !mt-0"><h3>Emisor</h3></div>
          <div className="kv-grid">
            <KV k="RFC" v={c.rfcEmisor} mono />
            <KV k="Régimen fiscal" v={c.regimenEmisor} />
            <div className="col-span-2"><KV k="Nombre o razón social" v={c.nombreEmisor || '—'} /></div>
          </div>
        </div>
        <div>
          <div className="sec-head !mt-0"><h3>Receptor</h3></div>
          <div className="kv-grid">
            <KV k="RFC" v={c.rfcReceptor} mono />
            <KV k="Uso CFDI" v={c.usoCfdi} />
            <KV k="Régimen fiscal" v={c.regimenReceptor} />
            <KV k="Domicilio fiscal" v={c.domicilioReceptor} />
            <div className="col-span-2"><KV k="Nombre o razón social" v={c.nombreReceptor || '—'} /></div>
          </div>
        </div>
      </div>

      {c.conceptos.length > 0 && <>
        <div className="sec-head"><h3>Conceptos</h3><span className="sec-hint">{c.conceptos.length}</span></div>
        <div className="mini tbl-scroll">
          <table className="tbl">
            <thead>
              <tr><th>Clave</th><th>Descripción</th><th className="num">Cant.</th><th>Unidad</th><th className="num">Valor unit.</th><th className="num">Importe</th><th className="num">Descuento</th></tr>
            </thead>
            <tbody>
              {c.conceptos.map((q, i) => (
                <tr key={i}>
                  <td className="mono">{q.ClaveProdServ}</td>
                  <td className="k !whitespace-normal" style={{ minWidth: 220 }}>{q.Descripcion}</td>
                  <td className="num">{q.Cantidad}</td>
                  <td>{[q.ClaveUnidad, q.Unidad].filter(Boolean).join(' · ')}</td>
                  <td className="num">{dineroCfdi(Number(q.ValorUnitario), c.moneda)}</td>
                  <td className="num">{dineroCfdi(Number(q.Importe), c.moneda)}</td>
                  <td className="num">{q.Descuento ? dineroCfdi(Number(q.Descuento), c.moneda) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}

      {(c.traslados.length > 0 || c.retenciones.length > 0) && <>
        <div className="sec-head"><h3>Impuestos</h3></div>
        {c.traslados.length > 0 && <><div className="kv-k mb-2">Trasladados</div><TablaImpuestos lista={c.traslados} moneda={c.moneda} /></>}
        {c.retenciones.length > 0 && <><div className="kv-k mb-2 mt-3">Retenidos</div><TablaImpuestos lista={c.retenciones} moneda={c.moneda} /></>}
      </>}

      {c.tipo !== 'P' && <>
        <div className="sec-head"><h3>Totales</h3></div>
        <div className="mini-stats !mt-0">
          <div className="stat"><span className="stat-k">Subtotal</span><span className="stat-v !text-[19px]">{dineroCfdi(c.subtotal, c.moneda)}</span>
            {c.descuento > 0 && <span className="stat-f">Descuento {dineroCfdi(c.descuento, c.moneda)}</span>}</div>
          <div className="stat"><span className="stat-k">Impuestos</span>
            <span className="stat-v !text-[19px]">{dineroCfdi(c.traslados.reduce((a, t) => a + t.importe, 0) - c.retenciones.reduce((a, t) => a + t.importe, 0), c.moneda)}</span>
            <span className="stat-f">trasladados menos retenidos</span></div>
          <div className="stat"><span className="stat-k">Total</span><span className="stat-v !text-[19px]">{dineroCfdi(c.total, c.moneda)}</span></div>
        </div>
      </>}

      {c.pagos && c.pagos.length > 0 && <>
        <div className="sec-head"><h3>Complemento de pagos</h3><span className="sec-hint">{c.pagos.length} {c.pagos.length === 1 ? 'pago' : 'pagos'}</span></div>
        {c.pagos.map((p, i) => (
          <div key={i} className="mb-3">
            <div className="text-[13px] mb-2">
              <b className="text-tx-0">Pago del {fechaCfdi(p.fecha)}</b> · {dineroCfdi(p.monto, p.moneda)}
              {p.formaPago && <> · forma {p.formaPago}</>}
              {p.moneda !== 'MXN' && <> · T.C. {p.tipoCambio}</>}
            </div>
            <div className="mini tbl-scroll">
              <table className="tbl">
                <thead><tr><th>Factura pagada</th><th className="num">Parc.</th><th className="num">Saldo anterior</th><th className="num">Pagado</th><th className="num">Saldo insoluto</th></tr></thead>
                <tbody>
                  {p.documentos.map((d, j) => (
                    <tr key={j}>
                      <td className="mono">{d.uuid}</td>
                      <td className="num">{d.parcialidad ?? '—'}</td>
                      <td className="num">{dineroCfdi(d.saldoAnterior, d.moneda ?? p.moneda)}</td>
                      <td className="num">{dineroCfdi(d.pagado, d.moneda ?? p.moneda)}</td>
                      <td className="num">{dineroCfdi(d.saldoInsoluto, d.moneda ?? p.moneda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </>}

      {otrosComplementos.length > 0 && <>
        <div className="sec-head"><h3>Otros complementos</h3></div>
        <div className="kv-grid">
          {otrosComplementos.map(([k, v]) => <KV key={k} k={etiquetaCampo(k.replace('Comprobante.Complemento.', ''))} v={v} />)}
        </div>
      </>}

      <div className="sec-head"><h3>Timbre fiscal digital</h3></div>
      <div className="kv-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <KV k="Fecha de timbrado" v={timbre('FechaTimbrado') && fechaCfdi(timbre('FechaTimbrado')!)} />
        <KV k="RFC del PAC" v={timbre('RfcProvCertif')} mono />
        <KV k="Versión" v={timbre('Version')} />
      </div>

      <div className="sec-head">
        <h3>XML original</h3>
        <span className="detalle-toggle" role="button" tabIndex={0}
          onClick={() => { setVerXml(v => !v); void cargarXml() }}
          onKeyDown={e => { if (e.key === 'Enter') { setVerXml(v => !v); void cargarXml() } }}>
          {verXml ? 'Ocultar' : 'Mostrar'}
        </span>
      </div>
      {verXml && (xml === undefined ? <p className="text-[13px] text-tx-3">Cargando…</p>
        : xml === null ? <p className="text-[13px] text-tx-3">El XML original no está guardado en este navegador.</p>
          : <pre className="xml-pre">{xml}</pre>)}

      {clasificar && <ClasificarModal exp={exp} cfdis={[c]} onClose={() => setClasificar(false)} />}
      {borrar && (
        <Confirm title="Eliminar CFDI"
          message={<>Se quitará el CFDI <b>{c.uuid}</b> del almacén del cliente, junto con su XML. Esto no se puede deshacer.</>}
          onConfirm={() => { eliminarCfdi(clienteId, c.id); onClose() }}
          onClose={() => setBorrar(false)} />
      )}
    </Modal>
  )
}
