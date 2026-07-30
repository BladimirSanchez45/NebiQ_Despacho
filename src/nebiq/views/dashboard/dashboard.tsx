// ============================================================
//  PANEL — foto del despacho: indicadores, mezcla de régimen fiscal,
//  vencimientos próximos y actividad del equipo.
// ============================================================
import { EMPRESA } from '../../core/brand'
import {
  DIAS_POR_VENCER, REGIMEN_LABELS, TIPO_DECLARACION_LABELS,
  fmtFechaLarga, hace, sel, textoVence, useStore,
} from '../../core/store'
import { Avatar, Badge, Card, Donut, Dot, Empty, KPI, PageHead } from '../../core/ui'

/** Colores de la dona: la marca para morales, su versión tenue para físicas. */
const COLOR_MORAL = '#0f4a44'
const COLOR_FISICA = '#bcd6d0'

export function DashboardPage() {
  const { state } = useStore()

  const activos = sel.activos(state)
  const prospectos = sel.prospectos(state)
  const porVencer = sel.porVencer(state)
  const bajas = sel.bajasPendientes(state)

  const morales = sel.porRegimen(state, 'moral').length
  const fisicas = sel.porRegimen(state, 'fisica').length

  // La lista mezcla vencidas y próximas, lo urgente primero: es la cola de
  // trabajo real del despacho, no solo un aviso de lo que viene.
  const cola = sel.pendientes(state).slice(0, 6)

  return (
    <div>
      <PageHead title="Dashboard" sub={`${EMPRESA.descripcion} — ${fmtFechaLarga()}`} />

      <div className="kpi-grid">
        <KPI label="Clientes activos" value={activos.length} icon="usuario"
          foot={`de ${state.clientes.length} en cartera`} />
        <KPI label="Prospectos en pipeline" value={prospectos.length} icon="pipeline"
          foot="en distintas etapas" />
        <KPI label="Declaraciones por vencer" value={porVencer.length} icon="calendario"
          foot={`próximos ${DIAS_POR_VENCER} días`} />
        <KPI label="Altas/bajas IMSS pendientes" value={bajas.length} icon="imss"
          foot="por procesar" />
      </div>

      <div className="dash-grid">
        <Card title="Clientes por régimen fiscal">
          <div className="flex items-center gap-6">
            <Donut size={116} series={[
              { label: REGIMEN_LABELS.moral, value: morales, color: COLOR_MORAL },
              { label: REGIMEN_LABELS.fisica, value: fisicas, color: COLOR_FISICA },
            ]} />
            <div className="donut-legend">
              <div className="donut-row">
                <span className="donut-chip" style={{ background: COLOR_MORAL }} />
                <span className="flex-1">{REGIMEN_LABELS.moral}</span>
                <b className="font-extrabold text-tx-0">{morales}</b>
              </div>
              <div className="donut-row">
                <span className="donut-chip" style={{ background: COLOR_FISICA }} />
                <span className="flex-1">{REGIMEN_LABELS.fisica}</span>
                <b className="font-extrabold text-tx-0">{fisicas}</b>
              </div>
              <p className="text-[12.8px] text-tx-3 mt-1.5">
                {state.clientes.length} clientes y prospectos totales
              </p>
            </div>
          </div>
        </Card>

        <Card title="Próximos vencimientos">
          {cola.length === 0 ? <Empty icon="check">Sin declaraciones pendientes</Empty> : cola.map(d => {
            const v = textoVence(d.vence)
            return (
              <div key={d.id} className="list-row">
                <Dot tono={v.tono} />
                <div className="flex-1 min-w-0">
                  <div className="list-k truncate">{sel.clienteNombre(state, d.clienteId)}</div>
                  <div className="list-sub">{TIPO_DECLARACION_LABELS[d.tipo]}</div>
                </div>
                <Badge tono={v.tono}>{v.texto}</Badge>
              </div>
            )
          })}
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Actividad reciente del equipo">
          {state.actividad.length === 0 ? <Empty>Todavía no hay movimientos</Empty> : sel.actividadReciente(state).map(a => {
            const quien = sel.miembro(state, a.actorId)
            return (
              <div key={a.id} className="act-row">
                <Avatar iniciales={quien?.iniciales ?? '··'} size={32} />
                <div className="flex-1 min-w-0">
                  <p className="act-tx"><strong>{quien?.nombre ?? 'Alguien'}</strong> {a.texto}</p>
                  <p className="act-t">{hace(a.t)}</p>
                </div>
              </div>
            )
          })}
        </Card>
      </div>
    </div>
  )
}
