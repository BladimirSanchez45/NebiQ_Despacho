// ============================================================
//  LOGO DE MARCA — NebiQ
//
//  Dos archivos, uno por tinta. El CSS (`.brand-logo-*` en styles.css) decide
//  cuál se ve: hoy siempre el negro, porque el diseño es de tema claro; si se
//  agrega tema oscuro, `body.dark` cambia al blanco sin tocar este archivo.
//
//  El nombre de la clase dice el COLOR DE LA TINTA, no el del fondo, y el
//  mapeo vive aquí adentro (no se pasa por props) para que no pueda cruzarse:
//  si se invirtiera, el logo quedaría invisible.
//
//  Los archivos salieron de `public/logo_negro.png` y `public/Logo_blanco.png`,
//  recortados al límite del lockup con la misma caja en las dos variantes.
//  Para cambiar el logo, reemplaza estos dos PNG ya recortados.
// ============================================================
import { EMPRESA } from './brand'
import logoNegro from '../../assets/logos/nebiq_logo.png'
import logoBlanco from '../../assets/logos/nebiq_logo_blanco.png'

/** El logo completo (monograma + wordmark + tagline), en la tinta del tema. */
export function BrandLogo() {
  return (
    <>
      <img src={logoNegro} alt={EMPRESA.nombre} className="brand-logo-negro" />
      <img src={logoBlanco} alt={EMPRESA.nombre} className="brand-logo-blanco" />
    </>
  )
}
