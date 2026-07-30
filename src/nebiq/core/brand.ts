// ============================================================
//  Datos del despacho. ÚNICO archivo a editar para otra implementación.
//  La marca visual (imágenes del logo) vive en `core/logo.tsx`.
// ============================================================

export const EMPRESA = {
  /** Nombre del producto / despacho. */
  nombre: 'NebiQ',
  /** Bajada de marca. */
  tagline: 'ERP inteligente y adaptable',
  /** Se muestra bajo el título del panel. */
  descripcion: 'Resumen general del despacho',
  /** Dominio de correo; placeholder en los formularios de usuario. */
  dominioCorreo: 'nebiq.mx',
} as const

export const emailPlaceholder = (local = 'correo') => `${local}@${EMPRESA.dominioCorreo}`
