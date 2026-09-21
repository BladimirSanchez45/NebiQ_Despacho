// ============================================================
//  CLASIFICACIÓN MANUAL — de uno o de varios CFDI del mismo módulo.
//
//  Lo manual manda sobre las reglas hasta que se «devuelve a automático».
// ============================================================
import * as React from 'react'
import type { Cfdi, ClasifGasto, ClasifIngreso, Cuenta, ExpedienteFiscal } from '../../core/fiscal/types'
import { TONO_CLASIF, clasificacion, contraparte } from '../../core/fiscal/format'
import { clasificarManual, moduloDe, quitarManual } from '../../core/fiscal/reglas'
import { actualizarExpediente } from '../../core/fiscal/store'
import { Badge, Btn, Field, IconBtn, Modal } from '../../core/ui'
import { CuentaForm, CuentaSelect } from './cuentas'
import { RESULTADOS, ReglaForm, reglaDesdeCfdi } from './reglas'

export function ClasificarModal({ exp, cfdis, onClose }: { exp: ExpedienteFiscal; cfdis: Cfdi[]; onClose: () => void }) {
  const modulo = moduloDe(cfdis[0])
  const uno = cfdis.length === 1 ? cfdis[0] : null
  const actual = uno ? clasificacion(uno) : null
  const [cuentaId, setCuentaId] = React.useState(uno?.cuentaId ?? '')
  const [crearCuenta, setCrearCuenta] = React.useState(false)
  const [regla, setRegla] = React.useState(false)
  const ids = cfdis.map(c => c.id)
  const manuales = cfdis.filter(c => c.modoClasif === 'manual').length

  const aplicar = (valor: ClasifIngreso | ClasifGasto) => {
    actualizarExpediente(exp.clienteId, e => clasificarManual(e, ids, valor, modulo === 'gastos' ? cuentaId || undefined : undefined))
    onClose()
  }

  if (regla && uno) return <ReglaForm exp={exp} modulo={modulo} regla={reglaDesdeCfdi(uno)} onClose={onClose} />

  return (
    <Modal width={560} onClose={onClose}
      title={uno ? 'Clasificar CFDI' : `Clasificar ${cfdis.length} CFDI`}
      sub={uno
        ? `${contraparte(uno).nombre || contraparte(uno).rfc} · ${uno.uuid}`
        : `${modulo === 'ingresos' ? 'Ingresos' : 'Gastos'} seleccionados; la clasificación queda como manual`}
      footer={<>
        {manuales > 0 && (
          <Btn className="mr-auto" title="Vuelve a clasificarlos con las reglas"
            onClick={() => { actualizarExpediente(exp.clienteId, e => quitarManual(e, ids)); onClose() }}>
            Devolver a automático{cfdis.length > 1 ? ` (${manuales})` : ''}
          </Btn>
        )}
        {uno && <Btn icon="mas" onClick={() => setRegla(true)}>Crear regla</Btn>}
        <Btn onClick={onClose}>Cancelar</Btn>
      </>}>
      {modulo === 'gastos' && (
        <div className="mb-4">
          <Field label="Cuenta contable">
            <div className="flex gap-2">
              <div className="flex-1 min-w-0"><CuentaSelect cuentas={exp.cuentas} value={cuentaId} onChange={setCuentaId} /></div>
              <IconBtn icon="mas" title="Crear cuenta" onClick={() => setCrearCuenta(true)} />
            </div>
          </Field>
          <p className="text-[12.3px] text-tx-3 mt-1.5">Elige la cuenta primero; se asigna junto con la clasificación.</p>
        </div>
      )}

      <div className="clasif-opts">
        {Object.entries(RESULTADOS[modulo]).map(([k, label]) => {
          const v = k as ClasifIngreso | ClasifGasto
          return (
            <button key={k} type="button" className={'clasif-opt' + (actual === v ? ' active' : '')} onClick={() => aplicar(v)}>
              {label}
              <Badge tono={TONO_CLASIF[v]}>{actual === v ? 'Actual' : v === 'pendiente' ? 'Sin decidir' : 'Elegir'}</Badge>
            </button>
          )
        })}
      </div>

      {uno && (
        <p className="text-[12.5px] text-tx-3 mt-3.5">
          {uno.modoClasif === 'manual'
            ? 'Este CFDI está clasificado a mano: las reglas no lo cambian.'
            : uno.reglaId
              ? `Hoy lo clasifica la regla «${exp.reglas[modulo].find(r => r.id === uno.reglaId)?.nombre ?? '—'}».`
              : 'Ninguna regla lo clasifica todavía.'}
        </p>
      )}

      {crearCuenta && <CuentaForm exp={exp} onClose={() => setCrearCuenta(false)} onGuardada={(c: Cuenta) => setCuentaId(c.id)} />}
    </Modal>
  )
}
