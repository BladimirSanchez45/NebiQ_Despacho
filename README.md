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

| Vista | Carpeta | Qué hace |
|---|---|---|
| Dashboard | `views/dashboard/` | 4 indicadores, mezcla por régimen fiscal, cola de vencimientos y feed del equipo |
| Clientes y Prospectos | `views/clientes/` | Tabla con búsqueda y 3 filtros, ficha del cliente, alta y edición |
| Pipeline | `views/pipeline/` | Tablero de 4 etapas; se arrastran las tarjetas y al soltar en «Convertido» el prospecto pasa a cliente |
| Vencimientos | `views/vencimientos/` | Lista y calendario mensual, marcar presentada, acuse, generar el siguiente periodo |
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
