// ============================================================
//  COMPONENTES DE UI — genéricos, sin nada del dominio.
//  Las clases viven en styles.css; aquí solo va el comportamiento.
// ============================================================
import * as React from 'react'
import { Icon, type IconName } from './icons'
import type { Tono } from './store'

/* ---- Encabezado de página ---- */
export function PageHead({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div className="min-w-0">
        <h1>{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {right && <div className="flex items-center gap-2.5 shrink-0">{right}</div>}
    </div>
  )
}

/* ---- Tarjeta ----
   Con `onClick` la tarjeta entera se vuelve un botón, también con teclado.
   Los controles que viva dentro deben cortar la propagación del clic. */
export function Card({ title, right, children, className = '', pad = true, onClick }: {
  title?: React.ReactNode
  right?: React.ReactNode
  children: React.ReactNode
  className?: string
  pad?: boolean
  onClick?: () => void
}) {
  const activable = !!onClick
  return (
    <section
      className={'card ' + (activable ? 'card-click ' : '') + className}
      {...(activable && {
        role: 'button',
        tabIndex: 0,
        onClick,
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() }
        },
      })}
    >
      {(title || right) && (
        <header className="card-h">
          {title && <h2>{title}</h2>}
          {right}
        </header>
      )}
      <div className={pad ? 'card-b' : ''}>{children}</div>
    </section>
  )
}

/* ---- Botones ---- */
export function Btn({ variant = 'ghost', icon, children, ...props }: {
  variant?: 'primary' | 'ghost' | 'soft' | 'danger'
  icon?: IconName
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...props} className={`btn btn-${variant} ${props.className ?? ''}`}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  )
}

/** Botón de solo icono, para acciones de fila. */
export function IconBtn({ icon, variant = 'ghost', ...props }: {
  icon: IconName
  variant?: 'ghost' | 'primary'
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...props} className={`icon-btn icon-btn-${variant} ${props.className ?? ''}`}>
      <Icon name={icon} size={16} />
    </button>
  )
}

/* ---- Insignias ---- */
export function Badge({ tono = 'neutral', children }: { tono?: Tono; children: React.ReactNode }) {
  return <span className={'badge badge-' + tono}>{children}</span>
}

/** Punto de color, para las listas del panel y el historial de IMSS. */
export function Dot({ tono = 'neutral' }: { tono?: Tono }) {
  return <span className={'dot dot-' + tono} />
}

/* ---- Avatar ---- */
export function Avatar({ iniciales, size = 32 }: { iniciales: string; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>
      {iniciales}
    </span>
  )
}

/* ---- Controles de formulario y filtros ---- */
export function Field({ label, children, span }: { label?: React.ReactNode; children: React.ReactNode; span?: number }) {
  return (
    <label className="field" style={span ? { gridColumn: `span ${span}` } : undefined}>
      {label && <span className="field-k">{label}</span>}
      {children}
    </label>
  )
}
export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={'input ' + (props.className ?? '')} />
}
export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={'input textarea ' + (props.className ?? '')} />
}
export function Select({ children, className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={'select-wrap ' + (className ?? '')}>
      <select {...props} className="select">{children}</select>
      <Icon name="chevron" size={15} className="select-chevron" />
    </div>
  )
}

/** Buscador con lupa. */
export function Search({ value, onChange, placeholder }: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <div className="search">
      <Icon name="buscar" size={16} />
      <input value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
      {value && <button type="button" className="search-clear" onClick={() => onChange('')} title="Limpiar"><Icon name="cerrar" size={14} /></button>}
    </div>
  )
}

/** Interruptor de dos posiciones (Lista / Calendario). */
export function Seg<T extends string>({ value, onChange, options }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <div className="seg">
      {options.map(o => (
        <button key={o.value} type="button"
          className={'seg-item' + (value === o.value ? ' active' : '')}
          onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

/* ---- Tarjeta de indicador ---- */
export function KPI({ label, value, icon, foot }: {
  label: string
  value: React.ReactNode
  icon: IconName
  foot?: string
}) {
  return (
    <div className="kpi">
      <div className="kpi-top">
        <span className="kpi-k">{label}</span>
        <Icon name={icon} size={18} className="kpi-icon" />
      </div>
      <div className="kpi-v">{value}</div>
      {foot && <div className="kpi-foot">{foot}</div>}
    </div>
  )
}

/* ---- Dona de dos series ---- */
export function Donut({ series, size = 116, thickness = 0 }: {
  series: { label: string; value: number; color: string }[]
  size?: number
  thickness?: number
}) {
  const total = series.reduce((a, s) => a + s.value, 0)
  const r = size / 2
  if (total === 0) return <div className="donut-empty" style={{ width: size, height: size }} />
  // Sectores con stroke sobre un círculo: el dash marca la porción.
  const c = 2 * Math.PI * (r / 2)
  let acc = 0
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="donut">
      {series.map(s => {
        const frac = s.value / total
        const el = (
          <circle key={s.label}
            cx={r} cy={r} r={r / 2} fill="none"
            stroke={s.color} strokeWidth={thickness || r}
            strokeDasharray={`${frac * c} ${c}`}
            strokeDashoffset={-acc * c}
            transform={`rotate(-90 ${r} ${r})`}
          />
        )
        acc += frac
        return el
      })}
    </svg>
  )
}

/* ---- Barra de progreso ---- */
export function Progress({ value, tono = 'ok' }: { value: number; tono?: Tono }) {
  return (
    <div className="progress">
      <span className={'progress-fill progress-' + tono} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

/* ---- Vacío ---- */
export function Empty({ children, icon = 'archivo' }: { children: React.ReactNode; icon?: IconName }) {
  return (
    <div className="empty">
      <Icon name={icon} size={22} />
      <span>{children}</span>
    </div>
  )
}

/* ---- Modal ---- */
/** Modales abiertos, del más viejo al más nuevo: Escape solo cierra el de
 *  arriba cuando hay uno encima de otro (una confirmación sobre una ficha). */
const pilaModales: symbol[] = []

export function Modal({ title, sub, onClose, children, footer, width = 620 }: {
  title: React.ReactNode
  sub?: React.ReactNode
  onClose: () => void
  children: React.ReactNode
  footer?: React.ReactNode
  width?: number
}) {
  const [yo] = React.useState(() => Symbol('modal'))
  React.useEffect(() => {
    pilaModales.push(yo)
    return () => { pilaModales.splice(pilaModales.indexOf(yo), 1) }
  }, [yo])

  // Escape cierra, y el scroll del fondo se bloquea mientras está abierto.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pilaModales[pilaModales.length - 1] === yo) onClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose, yo])

  return (
    <div className="modal-back" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal" style={{ width }} role="dialog" aria-modal="true">
        <header className="modal-h">
          <div className="min-w-0">
            <h2>{title}</h2>
            {sub && <p className="modal-sub">{sub}</p>}
          </div>
          <IconBtn icon="cerrar" onClick={onClose} title="Cerrar" />
        </header>
        <div className="modal-b">{children}</div>
        {footer && <footer className="modal-f">{footer}</footer>}
      </div>
    </div>
  )
}

/** Confirmación de una acción destructiva. */
export function Confirm({ title, message, confirmLabel = 'Eliminar', onConfirm, onClose }: {
  title: string
  message: React.ReactNode
  confirmLabel?: string
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Modal title={title} onClose={onClose} width={420}
      footer={<>
        <Btn onClick={onClose}>Cancelar</Btn>
        <Btn variant="danger" onClick={() => { onConfirm(); onClose() }}>{confirmLabel}</Btn>
      </>}>
      <p className="text-[13.5px] text-tx-1 leading-relaxed">{message}</p>
    </Modal>
  )
}
