// ============================================================
//  NAVEGACIÓN — para que una vista abra otra en un punto concreto
//  (Vencimientos → el papel de trabajo de un cliente y un mes).
//
//  El shell (`app.tsx`) guarda la ruta y un `destino` opcional; la vista que
//  se abre lo lee al montarse. Cada vista define la forma de su destino.
// ============================================================
import * as React from 'react'

export type Ruta = 'panel' | 'clientes' | 'pipeline' | 'vencimientos' | 'fiscal' | 'imss' | 'repse' | 'equipo'

/** Destino de «Análisis fiscal»: cliente, mes y pestaña a abrir. */
export interface DestinoFiscal {
  clienteId: string
  anio: number
  mes: number
  pestana: 'isr' | 'iva' | 'declaraciones'
}

export interface Nav {
  ruta: Ruta
  destino?: DestinoFiscal
  ir: (ruta: Ruta, destino?: DestinoFiscal) => void
}

export const NavCtx = React.createContext<Nav>({ ruta: 'panel', ir: () => {} })
export const useNav = () => React.useContext(NavCtx)
