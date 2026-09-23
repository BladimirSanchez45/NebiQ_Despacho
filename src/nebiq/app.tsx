// ============================================================
//  SHELL — barra lateral y ruteo.
//
//  Sin barra superior: como en el diseño, cada vista trae su propio
//  encabezado y la única navegación es el menú lateral.
// ============================================================
import * as React from 'react'
import { Icon, type IconName } from './core/icons'
import { BrandLogo } from './core/logo'
import { Avatar } from './core/ui'
import { StoreProvider, cerrarSesion, esAdmin, rolLabel, useStore } from './core/store'
import { Cargando, LoginPage } from './views/login/login'
import { DashboardPage } from './views/dashboard/dashboard'
import { ClientesPage } from './views/clientes/clientes'
import { VencimientosPage } from './views/vencimientos/vencimientos'
import { ImssPage } from './views/imss/imss'
import { EquipoPage } from './views/equipo/equipo'
import { RepsePage } from './views/repse/repse'
import { NavCtx, type DestinoFiscal, type Ruta } from './core/nav'
// Vistas en pausa (ver MÓDULOS EN PAUSA, abajo):
// import { PipelinePage } from './views/pipeline/pipeline'
// import { FiscalPage } from './views/fiscal/fiscal'

/* ============================================================
   MÓDULOS EN PAUSA — Pipeline y Análisis fiscal quedaron fuera del menú a
   petición del despacho. Su código NO se borró: para volver a activarlos hay
   que descomentar, en los cuatro lugares marcados con «en pausa»:
     1. su import, aquí arriba;
     2. su entrada en NAV;
     3. su caso en el switch de `Shell`;
     4. el botón «Abrir papel de trabajo» de Vencimientos (solo el fiscal).
   Mientras tanto, los prospectos no se muestran en Clientes, porque el
   tablero donde viven es el Pipeline.
   ============================================================ */

/** `soloAdmin` esconde la entrada para el rol `user`. */
const NAV: { id: Ruta; label: string; icon: IconName; soloAdmin?: boolean }[] = [
  { id: 'panel', label: 'Dashboard', icon: 'panel' },
  { id: 'clientes', label: 'Clientes', icon: 'clientes' },
  // { id: 'pipeline', label: 'Pipeline', icon: 'pipeline' },          // en pausa
  { id: 'vencimientos', label: 'Vencimientos', icon: 'calendario' },
  // { id: 'fiscal', label: 'Análisis fiscal', icon: 'factura' },      // en pausa
  { id: 'imss', label: 'Módulo IMSS', icon: 'imss' },
  { id: 'repse', label: 'REPSE', icon: 'escudo' },
  { id: 'equipo', label: 'Equipo', icon: 'clientes' },
]

function Sidebar({ ruta, setRuta }: { ruta: Ruta; setRuta: (r: Ruta) => void }) {
  const { state, dispatch } = useStore()
  const yo = state.usuario
  const nav = NAV.filter(n => !n.soloAdmin || esAdmin(yo?.rol))

  return (
    <aside className="sidebar">
      <div className="side-brand"><BrandLogo /></div>

      <nav className="nav">
        {nav.map(n => (
          <div key={n.id} className={'nav-item' + (ruta === n.id ? ' active' : '')}
            onClick={() => setRuta(n.id)} title={n.label}>
            <Icon name={n.icon} size={19} />
            <span className="nav-label">{n.label}</span>
          </div>
        ))}
      </nav>

      <div className="side-foot">
        <Avatar iniciales={yo?.iniciales ?? '··'} size={36} />
        <div className="min-w-0 flex-1 side-foot-text">
          <div className="side-foot-name truncate">{yo?.nombre ?? 'Invitado'}</div>
          <div className="side-foot-rol truncate">{rolLabel(yo?.rol)}</div>
        </div>
        <button type="button" className="icon-btn side-foot-text" title="Cerrar sesión"
          onClick={() => { cerrarSesion(); dispatch({ type: 'LOGOUT' }) }}>
          <Icon name="salir" size={16} />
        </button>
      </div>
    </aside>
  )
}

function Shell() {
  const [ruta, setRuta] = React.useState<Ruta>('panel')
  const [destino, setDestino] = React.useState<DestinoFiscal>()
  const nav = React.useMemo(() => ({
    ruta,
    destino,
    ir: (r: Ruta, d?: DestinoFiscal) => { setDestino(d); setRuta(r) },
  }), [ruta, destino])

  const vista = () => {
    switch (ruta) {
      case 'panel': return <DashboardPage />
      case 'clientes': return <ClientesPage />
      // case 'pipeline': return <PipelinePage />                      // en pausa
      case 'vencimientos': return <VencimientosPage />
      // case 'fiscal': return <FiscalPage />                          // en pausa
      case 'imss': return <ImssPage />
      case 'repse': return <RepsePage />
      case 'equipo': return <EquipoPage />
      default: return null
    }
  }

  return (
    <NavCtx.Provider value={nav}>
      <div className="app">
        <Sidebar ruta={ruta} setRuta={r => nav.ir(r)} />
        <main className="content">
          {/* La key remonta la vista al cambiar de ruta (o de destino): filtros
              y scroll se reinician y la vista lee su destino al montarse. */}
          <div className="content-inner" key={ruta + (destino ? JSON.stringify(destino) : '')}>{vista()}</div>
        </main>
      </div>
    </NavCtx.Provider>
  )
}

function Root() {
  const { state } = useStore()
  if (state.cargando) return <Cargando />
  return state.usuario ? <Shell /> : <LoginPage />
}

export default function App() {
  return <StoreProvider><Root /></StoreProvider>
}
