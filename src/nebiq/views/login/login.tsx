// ============================================================
//  ACCESO — autenticación local contra los usuarios demo.
//  No estaba en el diseño; se armó con los mismos tokens del resto.
// ============================================================
import * as React from 'react'
import { Icon } from '../../core/icons'
import { BrandLogo } from '../../core/logo'
import { EMPRESA, emailPlaceholder } from '../../core/brand'
import { DEMO_PASSWORD } from '../../core/demo-data'
import { iniciarSesion, useStore } from '../../core/store'

/** Un acceso por rol, para recorrer los permisos de cada uno. */
const ACCESOS = [
  { label: 'Admin del despacho', email: 'ana@nebiq.mx' },
  { label: 'Colaborador', email: 'luis@nebiq.mx' },
  { label: 'Superadmin', email: 'super@nebiq.mx' },
]

export function LoginPage() {
  const { state, dispatch } = useStore()
  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [ver, setVer] = React.useState(false)
  const [error, setError] = React.useState('')

  const entrar = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      dispatch({ type: 'LOGIN', usuario: iniciarSesion(state.miembros, email, password) })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.')
    }
  }

  /** Rellena el formulario sin enviarlo, para poder ver con qué se entra. */
  const usarAcceso = (mail: string) => {
    setEmail(mail)
    setPassword(DEMO_PASSWORD)
    setError('')
  }

  return (
    <div className="login">
      <form className="login-card" onSubmit={entrar}>
        <div className="login-logo"><BrandLogo /></div>
        <div className="login-head">
          <h1>Iniciar sesión</h1>
          <p>{EMPRESA.nombre} · {EMPRESA.descripcion}</p>
        </div>

        {error && <div className="login-err"><Icon name="alerta" size={15} /><span>{error}</span></div>}

        <label className="field">
          <span className="field-k">Correo</span>
          <div className="login-in">
            <Icon name="correo" size={16} />
            <input type="email" value={email} autoFocus autoComplete="username"
              placeholder={emailPlaceholder('tucorreo')}
              onChange={e => { setEmail(e.target.value); setError('') }} />
          </div>
        </label>

        <label className="field">
          <span className="field-k">Contraseña</span>
          <div className="login-in">
            <Icon name="candado" size={16} />
            <input type={ver ? 'text' : 'password'} value={password} autoComplete="current-password"
              placeholder="••••••••"
              onChange={e => { setPassword(e.target.value); setError('') }} />
            <button type="button" className="login-eye" onClick={() => setVer(v => !v)} title={ver ? 'Ocultar' : 'Mostrar'}>
              <Icon name={ver ? 'ojoNo' : 'ojo'} size={16} />
            </button>
          </div>
        </label>

        <button type="submit" className="btn btn-primary login-btn">
          <Icon name="flecha" size={16} /> Entrar
        </button>

        <div className="login-demo">
          <p className="login-demo-k">
            <Icon name="escudo" size={14} /> Datos de demostración · contraseña <code>{DEMO_PASSWORD}</code>
          </p>
          <div className="login-chips">
            {ACCESOS.map(a => (
              <button key={a.email} type="button" className="login-chip" title={a.email}
                onClick={() => usarAcceso(a.email)}>{a.label}</button>
            ))}
          </div>
        </div>
      </form>
    </div>
  )
}

/** Pantalla mientras se lee IndexedDB, para no parpadear al login. */
export function Cargando() {
  return (
    <div className="login">
      <div className="login-logo" style={{ opacity: 0.55 }}><BrandLogo /></div>
    </div>
  )
}

