// ============================================================
//  CÓDIGO AGRUPADOR DEL SAT — grupo 600 (gastos).
//
//  Solo el rango de gastos: es donde se clasifican los CFDI recibidos. Los
//  grupos 601 (generales), 602 (de venta) y 603 (de administración) comparten
//  la numeración de subcuentas; 602 no tiene honorarios, arrendamientos ni
//  regalías (.31–.47 y .65–.71), y 603 no tiene regalías (.65–.71).
//
//  Confírmalo contra el Anexo 24 vigente antes de enviar contabilidad
//  electrónica: el SAT lo ha ajustado varias veces.
// ============================================================

const SUBCUENTAS: Record<number, string> = {
  1: 'Sueldos y salarios', 2: 'Compensaciones', 3: 'Tiempos extras', 4: 'Premios de asistencia',
  5: 'Premios de puntualidad', 6: 'Vacaciones', 7: 'Prima vacacional', 8: 'Prima dominical',
  9: 'Días festivos', 10: 'Gratificaciones', 11: 'Primas de antigüedad', 12: 'Aguinaldo',
  13: 'Indemnizaciones', 14: 'Destajo', 15: 'Despensa', 16: 'Transporte', 17: 'Servicio médico',
  18: 'Ayuda en gastos funerarios', 19: 'Fondo de ahorro', 20: 'Cuotas sindicales', 21: 'PTU',
  22: 'Estímulo al personal', 23: 'Previsión social', 24: 'Aportaciones para el plan de jubilación',
  25: 'Otras prestaciones al personal', 26: 'Cuotas al IMSS', 27: 'Aportaciones al INFONAVIT',
  28: 'Aportaciones al SAR', 29: 'Impuesto estatal sobre nóminas', 30: 'Otras aportaciones',
  31: 'Asimilados a salarios', 32: 'Servicios administrativos', 33: 'Servicios administrativos partes relacionadas',
  34: 'Honorarios a personas físicas residentes nacionales',
  35: 'Honorarios a personas físicas residentes nacionales partes relacionadas',
  36: 'Honorarios a personas físicas residentes del extranjero',
  37: 'Honorarios a personas físicas residentes del extranjero partes relacionadas',
  38: 'Honorarios a personas morales residentes nacionales',
  39: 'Honorarios a personas morales residentes nacionales partes relacionadas',
  40: 'Honorarios a personas morales residentes del extranjero',
  41: 'Honorarios a personas morales residentes del extranjero partes relacionadas',
  42: 'Honorarios aduanales personas físicas', 43: 'Honorarios aduanales personas morales',
  44: 'Honorarios al consejo de administración',
  45: 'Arrendamiento a personas físicas residentes nacionales',
  46: 'Arrendamiento a personas morales residentes nacionales', 47: 'Arrendamiento a residentes del extranjero',
  48: 'Combustibles y lubricantes', 49: 'Viáticos y gastos de viaje', 50: 'Teléfono, internet', 51: 'Agua',
  52: 'Energía eléctrica', 53: 'Vigilancia y seguridad', 54: 'Limpieza', 55: 'Papelería y artículos de oficina',
  56: 'Mantenimiento y conservación', 57: 'Seguros y fianzas', 58: 'Otros impuestos y derechos',
  59: 'Recargos fiscales', 60: 'Cuotas y suscripciones', 61: 'Propaganda y publicidad',
  62: 'Capacitación al personal', 63: 'Donativos y ayudas', 64: 'Asistencia técnica',
  65: 'Regalías sujetas a otros porcentajes', 66: 'Regalías sujetas al 5%', 67: 'Regalías sujetas al 10%',
  68: 'Regalías sujetas al 15%', 69: 'Regalías sujetas al 25%', 70: 'Regalías sujetas al 30%',
  71: 'Regalías sin retención', 72: 'Fletes y acarreos', 73: 'Gastos de importación',
  74: 'Comisiones sobre ventas', 75: 'Comisiones por tarjetas de crédito', 76: 'Patentes y marcas',
  77: 'Uniformes', 78: 'Prediales', 81: 'Fletes del extranjero',
  82: 'Recolección de bienes del sector agropecuario y/o ganadero',
  83: 'Gastos no deducibles (sin requisitos fiscales)',
}

const GRUPOS = [
  { codigo: '601', nombre: 'Gastos generales', sufijo: 'generales', excluye: [] as number[] },
  { codigo: '602', nombre: 'Gastos de venta', sufijo: 'de venta', excluye: rango(31, 47).concat(rango(65, 71)) },
  { codigo: '603', nombre: 'Gastos de administración', sufijo: 'de administración', excluye: rango(65, 71) },
]

function rango(a: number, b: number) {
  return Array.from({ length: b - a + 1 }, (_, i) => a + i)
}

export interface CodigoSat { codigo: string; nombre: string; nivel: 1 | 2 }

export const CATALOGO_SAT: CodigoSat[] = [
  { codigo: '600', nombre: 'Gastos', nivel: 1 },
  ...GRUPOS.flatMap(g => [
    { codigo: g.codigo, nombre: g.nombre, nivel: 1 as const },
    ...rango(1, 84).filter(n => !g.excluye.includes(n)).map(n => ({
      codigo: `${g.codigo}.${String(n).padStart(2, '0')}`,
      // Las tres últimas cambian de nombre según el grupo.
      nombre: n === 79 ? `Gastos ${g.sufijo} de urbanización`
        : n === 80 ? `Gastos ${g.sufijo} de construcción`
          : n === 84 ? `Otros gastos ${g.sufijo}`
            : SUBCUENTAS[n],
      nivel: 2 as const,
    })),
  ]),
]

const porCodigo = new Map(CATALOGO_SAT.map(c => [c.codigo, c]))
export const nombreSat = (codigo: string) => porCodigo.get(codigo)?.nombre ?? ''
