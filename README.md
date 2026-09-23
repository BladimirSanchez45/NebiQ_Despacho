# NebiQ — ERP para despacho contable

Control de la cartera de clientes, del pipeline comercial, de las obligaciones
fiscales (IVA, ISR, DIOT, anuales) y de los movimientos de IMSS del personal de
cada cliente.

React 19 + Vite + Tailwind v4 + TypeScript. Sin dependencias de UI: el sistema
de diseño es propio y vive en `src/nebiq/styles.css`.

## Arrancar

```
npm install
npm run dev
```

No hay nada que configurar: los datos viven en IndexedDB del navegador y la
primera vez se siembran solos con el juego de demostración.

En el acceso hay un atajo por rol; la contraseña de todos es `demo1234`:

| Rol | Correo |
|---|---|
| Admin del despacho | `ana@nebiq.mx` |
| Colaborador | `luis@nebiq.mx` · `maria@nebiq.mx` |
| Superadministrador | `super@nebiq.mx` |

La autenticación es simulada (las contraseñas viven en el código): sirve para
recorrer la app, no para producción.

## Vistas

Cada vista vive en su propia carpeta bajo `src/nebiq/views/`, para que lo que
crezca alrededor de una (formularios, modales, utilidades propias) se quede
junto a ella y no se mezcle con el resto:

**Módulos en pausa:** Pipeline y Análisis fiscal quedaron fuera del menú a
petición del despacho. Su código está completo; para reactivarlos hay que
descomentar los cuatro puntos marcados con «en pausa» que explica el
encabezado de `app.tsx`. Mientras tanto, Clientes no muestra prospectos,
porque el tablero donde viven es el Pipeline.

| Vista | Carpeta | Qué hace |
|---|---|---|
| Dashboard | `views/dashboard/` | 4 indicadores, mezcla por régimen fiscal, cola de vencimientos y feed del equipo |
| Clientes | `views/clientes/` | Tabla con búsqueda y 4 filtros, prioridad de atención, ficha del cliente, alta y edición |
| Pipeline *(en pausa)* | `views/pipeline/` | Tablero de 4 etapas; se arrastran las tarjetas y al soltar en «Convertido» el prospecto pasa a cliente |
| Vencimientos | `views/vencimientos/` | Lista y calendario mensual, periodo y resultado de cada declaración, acuse (fecha y número de operación), acceso al papel de trabajo |
| Análisis fiscal *(en pausa)* | `views/fiscal/` | Carga de XML de CFDI por cliente, resumen, almacén con filtros y CSV, clasificación de ingresos y gastos, reglas automáticas, catálogo de cuentas, papeles de trabajo de ISR e IVA RESICO y control de declaraciones del cliente |
| Módulo IMSS | `views/imss/` | Padrón de personal, altas y bajas, semáforo de días sin procesar, historial |
| REPSE | `views/repse/` | Registros ante la STPS, expediente con carga de archivos e informativas cuatrimestrales |
| Equipo | `views/equipo/` | Colaboradores, clientes asignados y carga de trabajo |
| Acceso | `views/login/` | No venía en el diseño; se armó con los mismos tokens |

El menú y las rutas se definen arriba de `src/nebiq/app.tsx` (`NAV`).

## Modelo de datos

Cinco entidades en `core/types.ts`: `Miembro`, `Cliente` (los prospectos son
clientes con estatus `prospecto`), `Declaracion`, `MovimientoImss` y
`Actividad`. Todo lo demás se deriva con los selectores de `core/store.tsx`
(`sel.*`), que es también donde viven las etiquetas y el formato de fechas.

Reglas de negocio que conviene conocer, todas con su constante a la vista:

| Regla | Dónde |
|---|---|
| «Por vencer» = pendientes dentro de 7 días (las vencidas se cuentan aparte) | `DIAS_POR_VENCER` |
| Prioridad del cliente: 1 Alta, 2 Media, 3 Baja. Sin capturar se atiende como Media | `PRIORIDAD_LABELS`, `PRIORIDAD_DEFAULT` |
| La lista de Clientes ordena activos primero y, dentro de cada grupo, por prioridad | `sel.cartera` |
| Una baja de IMSS sin capturar ≥15 días se marca urgente | `DIAS_IMSS_URGENTE` |
| Carga de trabajo ≥80% pinta la barra en ámbar | `CARGA_ALTA` en `views/equipo.tsx` |
| Al llegar a «Convertido», el prospecto pasa a cliente activo | reducer `MOVER_ETAPA` |
| Eliminar un cliente borra sus declaraciones y sus movimientos | reducer `ELIMINAR_CLIENTE` |

La carga de trabajo es un dato **capturado**, no calculado: no todos los
clientes pesan igual, así que se edita a mano desde Equipo.

## REPSE

El módulo vigila el Registro de Prestadoras de Servicios Especializados u Obras
Especializadas de los clientes que prestan ese tipo de servicios. Son **tres
relojes distintos**, y conviene no confundirlos:

| Reloj | Periodicidad | Dónde |
|---|---|---|
| El registro ante la STPS | vigencia de 3 años, aviso 90 días antes | `VIGENCIA_ANIOS`, `DIAS_AVISO_RENOVACION` |
| Informativas ICSOE (IMSS) y SISUB (INFONAVIT) | cuatrimestrales, día 17 de enero, mayo y septiembre | `CUATRIMESTRES`, `DIA_LIMITE` |
| Expediente de documentos | las opiniones de cumplimiento caducan a los 30 días | `DOCS_REPSE[].vigenciaDias` |

Todo vive en `core/repse.ts`. Los estatus **no se guardan**: se derivan de las
fechas con `estatusRegistro()` y `estatusDoc()` en `core/store.tsx`, así que un
registro pasa solo de vigente a por renovar a vencido con el paso del tiempo.

Los plazos son constantes con nombre a propósito: las reglas se han ajustado
varias veces desde 2021, así que confírmalas contra el acuerdo vigente de STPS,
IMSS e INFONAVIT antes de operar con ellas.

**Carga de archivos:** funciona de verdad. Hay una zona de carga que acepta
clic, arrastrar y varios archivos a la vez, y que adivina a qué documento del
catálogo corresponde cada uno por su nombre (lo que no reconoce, lo pregunta).
El binario se guarda en un almacén aparte de IndexedDB (`guardarArchivo` /
`leerArchivo` en `core/persist.ts`) y se puede volver a descargar; el estado
solo lleva la ficha del documento. Va separado del snapshot a propósito: si
viviera dentro, cada cambio de estado reescribiría todos los archivos.

Los 40 documentos del juego demo son **solo fichas**: traen nombre, peso y
fechas para que la vista se vea poblada, pero no hay binario detrás, así que
no ofrecen descarga (`guardado` queda en falso). El botón de descarga aparece
en cuanto subes un archivo real.

## Análisis fiscal

Integra el antiguo *CFDI Analyzer* (HTML suelto) al ERP. Todo el módulo gira
alrededor de **un cliente y un periodo** que se eligen arriba y comparten todas
las pestañas.

| Qué | Dónde |
|---|---|
| Modelo (`Cfdi`, `PagoCfdi`, `ExpedienteFiscal`) | `core/fiscal/types.ts` |
| Parser de XML (CFDI 3.3/4.0, Pagos 1.0/2.0) | `core/fiscal/parser.ts` |
| Estado por cliente, importación, guardado | `core/fiscal/store.ts` |
| Etiquetas, formato de montos y periodos | `core/fiscal/format.ts` |
| Reglas, clasificación manual y cuentas (funciones puras) | `core/fiscal/reglas.ts` |
| Código agrupador del SAT (grupo 600) | `core/fiscal/catalogo-sat.ts` |
| Cálculo de ISR e IVA RESICO y operaciones de los papeles | `core/fiscal/calculo.ts` |
| Ciclo de las declaraciones, complementarias y saldos a favor | `core/fiscal/declaraciones.ts` |
| Navegación entre vistas con destino (Vencimientos → papel) | `core/nav.tsx` |

**Por qué no vive en el snapshot general:** un cliente puede traer miles de
CFDI, y el snapshot se reescribe completo en cada cambio de la app. Cada
cliente tiene su propio `ExpedienteFiscal` en el almacén `fiscal` de
IndexedDB, y el XML original de cada comprobante va en el almacén `xml`, que
solo se lee al abrir el detalle o descargarlo. Eliminar un cliente borra
también ambos.

El XML se **parsea una sola vez**, al importar: el complemento de pagos, los
impuestos y los conceptos quedan estructurados y los cálculos no vuelven a
abrir el XML. Los importes se guardan en la moneda del CFDI junto con su tipo
de cambio; las cifras del resumen se convierten a pesos (`aMxn`).

### Clasificación y reglas

Solo se clasifican las facturas (I) y notas de crédito (E): las emitidas como
ingreso (acumulable / no acumulable) y las recibidas como gasto (deducible /
no deducible / erogación personal), estas con su cuenta contable.

| Regla | Dónde |
|---|---|
| Lo clasificado a mano no lo toca ninguna regla, hasta «Devolver a automático» | `clasificarUno` |
| Entre reglas gana la primera de la lista que coincide; el orden es la prioridad | `aplicarReglas` |
| Las condiciones de una regla se cumplen todas (AND) | `cumpleRegla` |
| En campos con varios valores (conceptos) basta con uno; en «no contiene» / «no es igual a», ninguno | `cumpleCondicion` |
| Comparaciones de texto sin mayúsculas ni acentos; importes en pesos | `norm`, `CAMPOS_REGLA` |
| Los XML nuevos entran ya clasificados con las reglas vigentes | `importarXmls` |
| Una cuenta con subcuentas es agrupadora: no recibe CFDI ni reglas | `guardarCuenta`, `CuentaSelect` |

El catálogo SAT solo trae el grupo 600 (gastos), que es donde se asignan los
CFDI recibidos. Confírmalo contra el Anexo 24 vigente antes de enviar
contabilidad electrónica.

### Papeles de trabajo de ISR e IVA

Mensuales, de RESICO personas físicas y en **flujo de efectivo**: cuenta lo
cobrado y pagado en el mes. Las fuentes son las facturas PUE del mes, los
complementos de pago del mes (cada documento pagado es un cobro de una
factura PPD) y las notas de crédito del mes.

| Regla | Dónde |
|---|---|
| Tarifa mensual del art. 113-E LISR | `TARIFA_RESICO_PF` |
| Un cobro usa los impuestos del documento (Pagos 2.0); si no los trae, prorratea con la factura y lo avisa | `desgloseCobro` |
| Retenciones de un cobro: las del documento **o** las del pago, nunca las dos | `retencionesDePago` |
| Moneda extranjera: equivalencia del documento × tipo de cambio del pago | `factorCobro` |
| ISR: los ingresos «no acumulables» no entran; los pendientes sí, con aviso | `calcularIsr` |
| IVA: se causa por todas las ventas cobradas; solo se acredita el IVA de gastos deducibles | `calcularIva` |
| Cifras del formulario en pesos enteros; se redondea por rubro, no por factura | `pesos` |

Cada rubro abre su detalle (qué CFDI lo integran) y admite **ajustes
manuales** con motivo y autor. Al **guardar**, el cálculo completo (cifras y
detalle) queda congelado en `papeles["YYYY-MM"]` y ya no cambia aunque se
carguen o reclasifiquen CFDI; para rehacerlo se elimina el guardado. Queda
registro de quién guardó y quién revisó.

Confirma la tarifa y los criterios contra la LISR y la LIVA vigentes antes de
presentar: son constantes con nombre para poder ajustarlos.

### Declaraciones: papeles + Vencimientos

La `Declaracion` del estado general es la **única fuente** de la presentación:
estatus, acuse, resultado, complementarias y saldos aplicados. Por eso
Vencimientos, el Dashboard y la ficha del cliente la ven sin saber nada de
CFDI. El papel de trabajo (expediente) guarda el cálculo; al **guardarlo**
escribe su resultado en la declaración del mismo cliente, impuesto y periodo,
y la crea si no existía (vence el día 17 del mes siguiente, o el siguiente
día hábil: `DIA_LIMITE_MENSUAL`).

```
sin resultado → por presentar → presentada → complementaria → presentada …
   (papel)        (guardado)       (acuse)      (borrador)       (acuse)
```

| Regla | Dónde |
|---|---|
| El resultado vigente es el de la última complementaria con resultado, o el original | `vigente` |
| Presentada, el papel queda bloqueado: para corregir se prepara una complementaria | `PapelTab` |
| La versión presentada se archiva en el historial; cancelar la complementaria la restaura | `archivarPapel`, `restaurarPapel` |
| Los saldos a favor no se guardan: se derivan (generado − aplicado en otros meses) | `saldoGenerado`, `saldoDisponible` |
| Solo se aplican saldos de meses anteriores, del mismo impuesto, y sin rebasar el impuesto a cargo | `saldosParaAplicar`, `SaldosModal` |
| No se puede quitar un resultado cuyo saldo a favor ya se usó en otro mes | `bloqueoPorSaldo` |
| Con resultado, la declaración ya no cambia de cliente, tipo ni periodo | `DeclaracionForm` |

**Antecedentes:** los meses declarados antes de usar el sistema se registran
en la pestaña Declaraciones (resultado, acuse y saldo aplicado). No se
calculan con los CFDI, pero sus saldos a favor se pueden aplicar después.

Las declaraciones guardadas antes de esta versión no traían periodo: la
migración v4 lo infiere del vencimiento (`inferirPeriodo`).

## Persistencia

`core/persist.ts` es el único archivo que sabe dónde viven los datos. Expone
`leer`, `guardar` y `suscribir` sobre IndexedDB, guardando un snapshot completo
en cada cambio (los volúmenes de un despacho lo permiten). Los cambios se
sincronizan entre pestañas del mismo navegador con `BroadcastChannel`.

Para conectar un backend real (Postgres/Supabase o una API propia) se
reimplementan esas tres funciones y no se toca nada más. No se incluyó ninguno
todavía porque no hay esquema definido para este dominio.

Para volver al estado original: borra el sitio del navegador, o llama a
`reiniciarDatos()` de `core/store.tsx`.

## Marca

| Qué | Dónde |
|---|---|
| Nombre, tagline, dominio de correo | `core/brand.ts` |
| Componente del logo | `core/logo.tsx` |
| Imágenes del logo | `src/assets/logos/` |
| Favicon | `public/favicon.png`, `public/apple-touch-icon.png` |
| Tokens de color, tipografía y formas | `:root` en `src/nebiq/styles.css` |

Tema claro únicamente, como el diseño. `body.dark` queda reservado: hoy solo
cambia la variante del logo (`nebiq_logo_blanco.png`), que ya está lista.

## Comandos

```
npm run dev       # servidor de desarrollo
npm run build     # compilación de producción
npm run lint      # oxlint
```
