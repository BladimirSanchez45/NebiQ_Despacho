// ============================================================
//  ANÁLISIS FISCAL — CFDI, clasificación y papeles de trabajo por cliente.
//
//  Todo el módulo gira alrededor de UN cliente y UN periodo, que se eligen
//  arriba y comparten todas las pestañas. Los datos de cada cliente viven en
//  su expediente (`core/fiscal/store.ts`), no en el estado general.
// ============================================================
import * as React from 'react'
import { esAdmin, useStore } from '../../core/store'
import { useExpediente, vaciarCfdi } from '../../core/fiscal/store'
import { aniosDisponibles, clasificacion, enPeriodo, periodoActual, type Periodo } from '../../core/fiscal/format'
import { ORIGEN_DE, clasificable } from '../../core/fiscal/reglas'
import { Btn, Confirm, Empty, Field, PageHead, Select } from '../../core/ui'
import { Icon } from '../../core/icons'
import { PeriodoPicker } from './periodo'
import { ZonaCargaXml } from './carga'
import { ResumenTab } from './resumen'
import { AlmacenTab } from './almacen'
import { ClasificacionTab } from './clasificacion'
import { ReglasTab } from './reglas'
import { CuentasTab } from './cuentas'
import { PapelTab, SoloMensual } from './papel'
import { DeclaracionesTab } from './declaraciones'
import { useNav } from '../../core/nav'

type Pestana = 'resumen' | 'almacen' | 'ingresos' | 'gastos' | 'reglas' | 'cuentas' | 'isr' | 'iva' | 'declaraciones'
const PESTANAS: { id: Pestana; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'almacen', label: 'Almacén de CFDI' },
  { id: 'ingresos', label: 'Ingresos' },
  { id: 'gastos', label: 'Gastos' },
  { id: 'reglas', label: 'Reglas' },
  { id: 'cuentas', label: 'Cuentas' },
  { id: 'isr', label: 'ISR' },
  { id: 'iva', label: 'IVA' },
  { id: 'declaraciones', label: 'Declaraciones' },
]

/** Último cliente abierto: comodidad de quien usa este navegador. */
const LS_CLIENTE = 'nebiq_fiscal_cliente'
const leerLs = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const escribirLs = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }

export function FiscalPage() {
  const { state, registrar } = useStore()
  const clientes = state.clientes
    .filter(c => c.estatus !== 'prospecto')
    .sort((a, b) => a.nombre.localeCompare(b.nombre))

  // Si se llegó desde otra vista (Vencimientos), abre ese cliente, mes y pestaña.
  const { destino } = useNav()
  const [clienteId, setClienteId] = React.useState(() => {
    const guardado = destino?.clienteId ?? leerLs(LS_CLIENTE)
    return clientes.find(c => c.id === guardado)?.id ?? clientes[0]?.id ?? ''
  })
  const [pestana, setPestana] = React.useState<Pestana>(destino?.pestana ?? 'resumen')
  const [periodo, setPeriodo] = React.useState<Periodo>(() => (destino ? { anio: destino.anio, mes: destino.mes } : periodoActual()))
  const [vaciar, setVaciar] = React.useState(false)

  const cliente = clientes.find(c => c.id === clienteId)
  const { exp, cargando, error } = useExpediente(cliente?.id)

  // Pendientes de clasificar del periodo, para el contador de cada pestaña.
  const pendientes = (m: 'ingresos' | 'gastos') => exp?.cfdi.filter(c =>
    c.origen === ORIGEN_DE[m] && clasificable(c) && clasificacion(c) === 'pendiente' && enPeriodo(c.fecha, periodo)).length ?? 0

  if (!clientes.length) {
    return (
      <div>
        <PageHead title="Análisis fiscal" sub="CFDI, clasificación y papeles de trabajo" />
        <Empty icon="clientes">Da de alta un cliente activo para empezar a cargar sus CFDI</Empty>
      </div>
    )
  }

  return (
    <div>
      <PageHead title="Análisis fiscal"
        sub={cliente ? `${cliente.rfc} · ${exp ? `${exp.cfdi.length} CFDI en el almacén` : 'cargando…'}` : undefined}
        right={esAdmin(state.usuario?.rol) && exp && exp.cfdi.length > 0 && (
          <Btn icon="borrar" onClick={() => setVaciar(true)}>Vaciar almacén</Btn>
        )} />

      <div className="fiscal-bar">
        <Field label="Cliente">
          <Select value={clienteId} className="min-w-[280px]"
            onChange={e => { setClienteId(e.target.value); escribirLs(LS_CLIENTE, e.target.value) }}>
            {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Select>
        </Field>
        <PeriodoPicker value={periodo} onChange={setPeriodo} anios={aniosDisponibles(exp?.cfdi ?? [])} />
      </div>

      {error && <div className="aviso aviso-danger"><Icon name="alerta" size={16} />{error}</div>}

      {cliente && <ZonaCargaXml key={cliente.id} cliente={cliente} />}

      <nav className="tabs">
        {PESTANAS.map(p => {
          const n = p.id === 'ingresos' || p.id === 'gastos' ? pendientes(p.id) : 0
          return (
            <button key={p.id} type="button" className={'tab' + (pestana === p.id ? ' active' : '')}
              onClick={() => setPestana(p.id)}>
              {p.label}{n > 0 && <span className="tab-n" title="Pendientes de clasificar en el periodo">{n}</span>}
            </button>
          )
        })}
      </nav>

      {cargando || !exp || !cliente ? <Empty icon="reloj">Cargando el expediente…</Empty>
        : pestana === 'resumen' ? <ResumenTab exp={exp} periodo={periodo} />
          : pestana === 'almacen' ? <AlmacenTab exp={exp} periodo={periodo} rfcCliente={cliente.rfc} />
            : pestana === 'ingresos' || pestana === 'gastos' ? <ClasificacionTab key={pestana} exp={exp} periodo={periodo} modulo={pestana} />
              : pestana === 'reglas' ? <ReglasTab exp={exp} />
                : pestana === 'cuentas' ? <CuentasTab exp={exp} />
                  : pestana === 'declaraciones' ? (
                    <DeclaracionesTab exp={exp} cliente={cliente}
                      anio={periodo.personalizado ? Number((periodo.desde ?? '').slice(0, 4)) || new Date().getFullYear() : periodo.anio}
                      onAbrir={(mes, imp) => { setPeriodo(p => ({ anio: p.personalizado ? new Date().getFullYear() : p.anio, mes })); setPestana(imp) }} />
                  )
                  : periodo.personalizado || periodo.mes === 0 ? <SoloMensual />
                    : <PapelTab key={pestana} exp={exp} cliente={cliente} anio={periodo.anio} mes={periodo.mes} impuesto={pestana} />}

      {vaciar && cliente && (
        <Confirm title="Vaciar almacén de CFDI" confirmLabel="Vaciar"
          message={<>Se eliminarán los <b>{exp?.cfdi.length}</b> CFDI de <b>{cliente.nombre}</b> y sus XML guardados. Esto no se puede deshacer.</>}
          onConfirm={() => {
            void vaciarCfdi(cliente.id)
            registrar(`vació el almacén de CFDI de ${cliente.nombre}.`, 'cliente')
          }}
          onClose={() => setVaciar(false)} />
      )}
    </div>
  )
}
