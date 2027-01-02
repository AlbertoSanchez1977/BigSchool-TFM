# BigSchool-TFM — Importación y exportación de transacciones

**Fecha**: 2026-12-31
**Estado**: Fundamentos aprobados (previo a las specs 013–017)
**Relación**: ADR-009, ADR-010 y ADR-011 (`docs/01-arquitectura.md`), modelo de datos (`docs/02-backend-design.md`), pantallas (`docs/03-frontend-design.md` §7), transporte de ficheros (`docs/05-frontend-arquitectura.md` §2.1).

Este documento fija **qué** hace la funcionalidad y **qué reglas** cumple. El detalle de clases, DTOs y
tests va en cada spec.

---

## 1. Objetivo y alcance

- **Importar** transacciones desde un libro de Excel (`.xlsx`) o un `.csv`, con un wizard que deja elegir
  años, meses y subcategorías, y enseña el resultado antes de guardar nada.
- **Exportar** las transacciones a `.xlsx` (con fórmulas y gráficas) o `.csv` (datos sin más), y poder
  volver a descargar lo exportado.
- **Lo que importa es el valor de cada subcategoría en cada mes**, no el rastro de cada movimiento. Los dos
  formatos llevan lo mismo, un total por subcategoría y mes, e importarlos da el mismo resultado.
- **Ida y vuelta segura**: exportar y volver a importar sin cambios deja la base de datos igual.

**Fuera de alcance**: inversiones (carteras, holdings, valoraciones), formatos `.xls`, `.xlsm` y `.ods`, un
listado detallado de movimientos (fecha, descripción y moneda original), importaciones programadas y el
servicio de escucha (§10 deja el código preparado).

### Vocabulario

| Término | Significado |
|---|---|
| **Sección** | Gastos o Ingresos. Equivale a `TransactionType` |
| **Fila** | Un concepto del fichero. Por defecto equivale a una subcategoría |
| **Bloque** | Grupo de filas seguidas que termina en su fila de total |
| **Celda** | **Una subcategoría en un mes.** Es la unidad que se compara y se importa (§7): Luz de enero es una celda y Gas de enero, otra |
| **Conflicto** | Un importe que difiere entre la app y el fichero y que no se puede sustituir sin preguntar (§7). Un nombre sin subcategoría clara **no** es un conflicto: está «por decidir» (§6) |

---

## 2. Categoría nueva: Extras

Gastos puntuales que no forman parte del día a día: obras, muebles, notaría, impuestos por una compra…

- `MainCategory.Extras = 8`, de tipo gasto. El valor 8 está libre (1–7 gasto, 10–13 ingreso).
- **No** suma en el total mensual, pero **sí** resta en la capacidad de ahorro.

| Concepto | Qué suma |
|---|---|
| **Total** (mensual) | Gastos esenciales, Donaciones, Ocio y lujo, Educación |
| **Total + Extras** | Todas las categorías de gasto |
| **Capacidad de ahorro** | Total de ingresos − (Total + Extras) |

Quedan fuera del total mensual **Extras, Inversión, Amortizaciones y Ahorro**. La tasa de ahorro del
Dashboard ya resta todos los gastos, así que coincide con esta definición y no cambia.

La cuota de la hipoteca es un gasto esencial. **Amortizaciones** se reserva para devolver capital por
adelantado, sea una parte o todo.

---

## 3. Formato estándar (`.xlsx` exportado)

Una hoja por año, llamada `GASTOS {año}`, y una hoja final `Gráficas`.

| | A | B … M | N |
|---|---|---|---|
| Cabecera | `GASTOS` | `ENERO 2025` … `DICIEMBRE 2025` | `2025` |
| Filas del bloque | `Supermercado` | `=12.5+8.3` | `=SUM(B2:M2)` |
| | `Farmacia` | `24.9` | `=SUM(B3:M3)` |
| Total del bloque | `GASTOS ESENCIALES` | `=SUM(B2:B3)` | `=SUM(N2:N3)` |
| … un bloque por categoría de gasto | | | |
| Total mensual | `TOTAL` | suma de los bloques del total mensual | |
| Total con extras | `TOTAL + EXTRAS` | suma de todos los bloques de gasto | |
| Sección | `INGRESOS` | | |
| … un bloque por categoría de ingreso | | | |
| Total de ingresos | `TOTAL INGRESOS` | suma de los bloques de ingreso | |
| Resultado | `CAPACIDAD DE AHORRO` | `TOTAL INGRESOS` − `TOTAL + EXTRAS` | |

**Reglas**
1. La sección la decide `Type`; el bloque, `IdMainCategory`; la fila, `IdSubCategory`. Las categorías van
   en el orden del enum y las subcategorías, por nombre.
2. **Todas las hojas tienen las mismas filas**: la unión de las subcategorías con movimientos en los años
   exportados. Así cada fila está en la misma posición en todos los años y las gráficas pueden compararlos.
3. Con varias transacciones en una celda se escribe la suma desglosada (`=12.5+8.3`); con una, el número.
   Excel admite 8.192 caracteres por fórmula; si no cabe, se escribe el total.
4. Los importes van en la **moneda base** del usuario (`BaseAmount`).
5. Las transacciones sin subcategoría van a la fila `Sin subcategoría` de su bloque. Una categoría sin
   movimientos conserva su bloque con esa única fila vacía, para que totales y gráficas no se descoloquen.
6. Los nombres de categoría son los de la interfaz (`labels.ts`), en mayúsculas. Hoy solo existen en el
   frontend: el backend tendrá su propia tabla, y un test comprobará que cubre todo el enum.
7. No se exportan filas de porcentaje sobre ingresos: se reconstruyen fácilmente a partir de los totales.

**Periodo**: años completos. En el año en curso, hasta el mes actual incluido.

### Hoja de gráficas

Nueve gráficas de columnas agrupadas, con una serie por año y los meses en el eje: Total, Gastos
esenciales, Inversión, Capacidad de ahorro, Donaciones, Ocio y lujo, Educación, Amortizaciones y resumen
anual por categoría.

- El eje usa los nombres de mes **sin año** (`Ene`…`Dic`), guardados en una columna auxiliar de la propia
  hoja. Si se apunta a la cabecera de una hoja anual, todas las series aparecen con el año de la primera.
- Las etiquetas del eje van **abajo del todo**, para que no tapen las barras negativas.
- Se muestran como máximo los **5 últimos años** exportados.
- Colores de la paleta de la app (`docs/03-frontend-design.md` §3).

---

## 4. Lectura del `.xlsx`

El lector no está hecho a la medida de ningún libro. Exige tres reglas; el resto lo detecta, lo propone y el
usuario lo corrige en el wizard. El formato estándar es un caso más, en el que se detecta todo.

### Reglas mínimas

1. Cada hoja es de **un solo año**.
2. Hay **una columna de conceptos** y **una columna por mes**.
3. Un número, o una fórmula solo con números (`=12+5`), es un **dato**. Una fórmula que apunta a otras celdas
   es un **cálculo**.

No se admiten tablas giradas (los meses en filas) ni varios años en una misma hoja.

### Lo que se detecta y se puede corregir

| Qué | Propuesta de la app | Corrección del usuario |
|---|---|---|
| Hojas | Marcadas las que tienen año y meses reconocibles | Marcar o desmarcar cualquiera |
| Año | El del nombre de la hoja o el de la cabecera | Escribirlo |
| Columnas de mes | Por la cabecera: nombre o abreviatura del mes, con o sin año, o una fecha | Indicar la columna de cada mes |
| Columna de conceptos | La primera con texto, a la izquierda de los meses | Elegir otra |
| Sección | Ingresos desde una fila `INGRESOS`, o si la hoja se llama así; en otro caso, Gastos | No hace falta: el tipo lo fija la categoría que se elija |
| Bloques | Los cierra y les da nombre una fila con `=SUM(rango)` | No hace falta: solo sirven para agrupar en pantalla |
| Filas de cálculo (todos sus importes son cálculos) | Descartadas | Recuperarlas |
| Filas informativas (entre un `TOTAL` calculado y la sección siguiente) | Descartadas | Recuperarlas |

- **Recuperar una fila de cálculo importa su resultado.** Sirve para los libros donde un concepto viene de otra
  hoja (`=Detalle!B4`). La pantalla avisa de que recuperar un total de verdad duplica importes.
- Si una fila de datos tiene algún mes calculado, esos meses no se importan, se avisa de cuántos son y se
  pueden incluir. Nada se omite en silencio.
- Dos filas con la misma sección, el mismo bloque y el mismo nombre cuentan como una.

### Importes

- Se ignoran celdas vacías y ceros. Las negativas se avisan y no se importan: el dominio exige un importe
  mayor que cero.
- Se redondean a 2 decimales con el mismo criterio que `Money`.

**Validación (2026-12-30)**: con un libro real de 8 hojas anuales y EPPlus 8.7.4 en .NET 8, un lector de
prueba obtuvo 2.770 celdas en 0,6 s y sus sumas coincidieron con los totales de la hoja en todos los meses,
salvo en dos en los que era la fórmula del libro la que dejaba una fila sin sumar. Aquella prueba usaba
posiciones fijas: la detección de columnas y las correcciones se validan en la spec 016.

---

## 5. Formato `.csv`

Una fila por celda, con la misma información que el `.xlsx`. Sin totales, fórmulas ni gráficas.

```csv
Año;Mes;Tipo;Categoria;Subcategoria;Importe;Desglose
2025;3;Gasto;Gastos esenciales;Supermercado;20,80;12,50 + 8,30
```

- UTF-8 con BOM, separador `;` y coma decimal, para que Excel en español lo abra bien.
- `Importe` es el total de la celda en la moneda base del usuario, ya sumado al exportar.
- `Desglose` equivale a la fórmula del `.xlsx`; va vacío si hay una sola transacción. Si no suma lo mismo que
  `Importe`, manda `Importe` y el desglose se descarta.
- `Categoria` hace de bloque al emparejar (§6). `Subcategoria` vacía = sin subcategoría.
- Las filas repetidas para la misma celda se suman.
- No se configura como un libro: necesita esta cabecera.
- **Seguridad**: un texto que empiece por `=`, `+`, `-` o `@` se escribe con un apóstrofo delante, porque
  Excel lo ejecutaría como fórmula. Al importar se quita.

---

## 6. Emparejar nombres

Los nombres se comparan sin distinguir mayúsculas, acentos ni espacios sobrantes, y dentro de su sección: un
mismo nombre puede existir como gasto y como ingreso. Si el libro no separa secciones, se buscan en las dos.

Para cada fila no descartada (§4) se aplica la primera regla que acierte:

| Orden | Regla | Estado |
|---|---|---|
| 1 | El bloque es una categoría de la app y la subcategoría existe en ella | Casada |
| 2 | El usuario ya emparejó ese nombre en una importación anterior | Casada |
| 3 | Hay una sola subcategoría con ese nombre en la sección | Casada |
| 4 | Hay varias | Por decidir |
| 5 | No hay ninguna, pero el bloque se llama como una categoría de la app: se propone esa | Nueva |
| 6 | No hay ninguna ni pista de categoría | Por decidir |

- La regla 1 va antes que la 2 porque un libro exportado puede tener la misma subcategoría en dos bloques
  (por ejemplo, `Hipoteca` en Gastos esenciales y en Amortizaciones).
- **Las casadas también se enseñan y se pueden cambiar.** La fila `Hipoteca` de un libro propio (la cuota)
  casaría por la regla 3 con la `Hipoteca` predefinida de Amortizaciones, que es otra cosa.
- **Cada fila va a su propia subcategoría.** Una fila nueva la crea con el nombre del Excel, salvo que el
  usuario elija una existente.
- La fila `Sin subcategoría` de un libro exportado casa con «sin subcategoría» en la categoría de su bloque;
  no crea una subcategoría con ese nombre.
- **Cualquier fila se puede descartar** («No importar»).

**Asignar por bloque.** En la primera importación casi todo es nuevo: con el libro de prueba casaron 4 de
81 nombres. El wizard agrupa las filas por su bloque de origen y permite dar categoría al bloque entero;
después solo se retocan las excepciones.

**Qué se recuerda.** `ImportMappings` es la memoria del usuario: sirve para proponer, nunca para ejecutar.

- Solo guarda lo que el usuario decidió, corrigió o asignó por bloque. Lo que casó solo volverá a casar solo.
- Se escribe **al procesar**, en la misma transacción de BD que las subcategorías: hasta entonces, las nuevas
  no tienen `IdSubCategory`. Si el nombre ya estaba, se actualiza su destino.
- Si en una importación el mismo nombre va a dos destinos distintos, no se recuerda: la próxima vez se pregunta.
- Un emparejamiento cuya subcategoría se haya borrado se ignora.

---

## 7. Comparar antes de guardar

Al exportar, varias transacciones se funden en una celda. Por eso no se comparan transacciones sino
**totales de celda**: categoría + subcategoría + mes, en moneda base. Es igual para `.xlsx` y `.csv`.

| En la app | Respecto al Excel | Resultado |
|---|---|---|
| Nada | Hay importe | **Crear** una transacción |
| Mismo total | Igual | **Sin cambios** |
| Otro total, todo importado y sin editar | Distinto | **Sustituir** lo importado |
| Otro total, con algo creado o editado a mano | Distinto | **Conflicto** |
| Hay importe | Vacía o cero | **Nada**: que falte un dato no lo borra |

- En un **conflicto** manda la app, salvo que el usuario elija «usar el Excel» en esa celda. Elegirlo da de
  baja los movimientos de la celda, también los manuales, y la pantalla lo dice antes.
- **Una celda = una transacción importada**: día 1 del mes, moneda base del usuario y el desglose
  (`12,50 + 8,30`) como descripción si cabe en 255 caracteres; si no, sin descripción. Así, saber si lo
  importado se modificó es mirar una sola transacción.
- Si el usuario envía **a propósito** dos filas a la misma subcategoría («Súper» y «Mercado» a Supermercado),
  son la misma celda: se suman en una transacción con la descripción `Súper 40,00 + Mercado 25,00`.
- **Importar no aplana lo que no cambia.** Con el mismo total no se toca nada y los movimientos conservan su
  fecha y su descripción. Solo se pasa de varias transacciones a una al sustituir o al usar el Excel.
- «Importada y sin editar» = tiene `IdImport` y no tiene `UpdatedAt`.
- **Una decisión solo vale para lo que el usuario vio.** «Usar el Excel» se guarda con el importe que la app
  tenía en ese momento (`appAmount`). Si al procesar ya no coincide, la decisión se anula y manda la app: así
  no se borra un movimiento que el usuario no llegó a ver.

**Límite aceptado**: no se pueden añadir compras sueltas a un mes que ya tiene movimientos manuales. El total
del fichero no coincide con el de la app y sale como conflicto.

---

## 8. Proceso y estados

```
Importar:  Subir ──► Analizar ──► Configurar ──► Vista previa ──► Procesar ──► Resultado
Exportar:  Elegir años y formato ──► Procesar ──► Descargar
```

| Estado | Importación | Exportación |
|---|---|---|
| `Draft` | Fichero subido, configuración en curso | — |
| `Pending` | Lista para procesar | Solicitada |
| `Processing` | En curso | En curso |
| `Completed` | Transacciones guardadas | Fichero disponible |
| `Failed` | No se guardó nada; se puede reintentar | Se puede reintentar |

- El fichero viaja **una sola vez**. El resto de pasos son JSON contra el `IdImport`.
- **Todo o nada**: subcategorías, transacciones y emparejamientos se guardan en una única transacción de BD.
- La vista previa se recalcula al procesar. Si los datos cambiaron entre medias y aparece un conflicto
  nuevo, se aplica la regla por defecto: manda la app.

### La configuración de una importación

`Imports.Configuration` (JSON) es **lo que el usuario confirmó en esa importación**, y lo único que lee el
proceso además del fichero. Nunca consulta `ImportMappings`: si otra importación cambia la memoria, esta
ejecuta lo que se vio en pantalla. Es la misma idea que copiar el tipo de cambio en cada transacción.

```json
{
  "sheets": [
    {
      "name": "GASTOS 2025", "year": 2025, "conceptColumn": "A",
      "months": [{ "month": 1, "column": "B" }, { "month": 2, "column": "C" }]
    }
  ],
  "rows": [
    { "section": "Expense", "block": "DESPENSA", "name": "Súper",   "target": { "idMainCategory": 1, "idSubCategory": 12 } },
    { "section": "Expense", "block": "MI PISO",  "name": "Notaría", "target": { "idMainCategory": 8, "newSubCategory": "Notaría" } },
    { "section": "Expense", "block": "MI PISO",  "name": "Alarma",  "target": { "idMainCategory": 1, "idSubCategory": 31 }, "useCalculated": true },
    { "section": "Expense", "block": "MI PISO",  "name": "Notas",   "target": null }
  ],
  "conflicts": [
    { "idMainCategory": 1, "idSubCategory": 12, "month": "2025-03", "use": "Excel", "appAmount": 45.00 }
  ]
}
```

- **`sheets`** lleva solo las hojas y los meses elegidos, con la columna de cada uno. En un CSV no hay hojas ni
  columnas: queda una entrada por año, con `name`, `conceptColumn` y `column` a `null`.
- **`rows`** lleva todas las filas, también las que casaron solas. `target: null` = fila descartada, y un
  destino sin subcategoría = «sin subcategoría». `useCalculated` importa el resultado de sus cálculos (§4).
- `section` es la del fichero e identifica la fila. El tipo de la transacción lo da la categoría de destino.
- Una subcategoría nueva se guarda como intención y se crea al procesar. Crearla antes dejaría subcategorías
  huérfanas si se abandona el wizard.
- **`conflicts`** solo lleva los que se resuelven con el Excel. No se heredan: cada importación pregunta.
- Los importes del fichero **no** se copian aquí: se releen de él.
- Una importación nueva propone lo que se ajustó en la última completada: años, meses, columnas y filas
  descartadas o recuperadas. Un libro se configura una vez. Una hoja que no estaba usa lo que se detecte.

---

## 9. Un proceso, varios formatos

`.xlsx` y `.csv` llevan los mismos datos, así que comparten command, estados, emparejamiento, comparación y
guardado. Solo cambia leer y escribir, y cada paso es una **estrategia** (Strategy) con su propia interfaz:

| Paso | `.xlsx` | `.csv` | ¿Cambia? |
|---|---|---|---|
| Escribir (exportar) | hojas, fórmulas y gráficas | líneas | Sí → `ITransactionFileWriter` |
| Leer (importar) | hojas, columnas y bloques | líneas | Sí → `ITransactionFileReader` |
| Emparejar nombres | igual | igual | No |
| Comparar con la app | por celda | por celda | No |
| Guardar, estados y errores | igual | igual | No |

```csharp
public interface IFormatStrategy { FileFormat Format { get; } }

public interface ITransactionFileWriter : IFormatStrategy { Stream Write(ExportData data); }

// layout: hojas y columnas confirmadas por el usuario; null = detectarlas
public interface ITransactionFileReader : IFormatStrategy { ImportedFile Read(Stream content, FileLayout? layout); }
```

- Las interfaces están en Application; lectores y escritores, en Infrastructure, porque usan EPPlus.
- El comparador es una sola clase de Application, lógica sin librerías. Devuelve un `ImportPlan` (qué crear, qué
  dar de baja y qué conflictos hay) que el handler aplica sin saber de qué formato viene.
- **Elección**: el handler recibe `IEnumerable<T>` y toma la estrategia cuyo `Format` coincide, con un único
  método de extensión, `For(format)`. No se usa `IIndex<K,V>`: es un tipo de Autofac y `Application` no
  depende del contenedor.
- **Añadir un formato** es un valor en `FileFormat` y sus dos clases, sin tocar handlers ni `FinanceModule`,
  que ya registra por escaneo. Un test comprueba que cada `FileFormat` tiene exactamente una de cada.
- Otro test comprueba que exportar los mismos datos a los dos formatos e importarlos da el mismo resultado.
- **La vista previa y el proceso usan los mismos pasos** (leer, emparejar, comparar); solo el proceso guarda.

---

## 10. Preparado para ejecutarse en segundo plano

`ProcessImportCommand(IdUser, IdImport)` y `ProcessExportCommand(IdUser, IdExport)` leen todo lo demás de
la BD y del almacén. No reciben nada de la petición HTTP ni devuelven ficheros: responden con el
identificador y el estado.

- **Hoy**: el endpoint envía el command y responde con el estado final.
- **Mañana**: el endpoint deja la fila en `Pending` y un servicio de escucha envía el mismo command.
- El frontend ya consulta el estado mientras sea `Pending` o `Processing`, así que no cambia.
- El paso de `Pending` a `Processing` es una actualización condicionada: si dos procesos cogen la misma
  fila, solo uno sigue.
- El fallo se guarda **fuera** de la transacción que se deshace; si no, el error también se perdería.

---

## 11. Ficheros y privacidad

Los libros contienen datos económicos personales.

- `IFileStorage` (SharedKernel) sobre Azure Blob, con Azurite en local (ADR-009). Contenedor privado.
- La clave es `imports/{guid}` o `exports/{guid}`. El nombre original solo se guarda en BD.
- Los ficheros solo se sirven a través de la API. **El navegador nunca habla con Azure** ni ve sus credenciales:

  ```
  Navegador ── POST /exports + JWT ─────────► API ── guarda ──► Azure Blob
            ◄─ { idExport, status } ─────────
  Navegador ── GET /exports/{id}/file + JWT ► API ── ¿es suyo? ── lee ──► Azure Blob
            ◄─ bytes del fichero ────────────
  ```

- Pedir un fichero ajeno devuelve `404`, no `403`, igual que uno inexistente o sin completar.
- Borrar una importación o exportación elimina **el fichero físico**; la fila queda con borrado lógico y las
  transacciones importadas se conservan.
- Máximo **5 MB**. Se comprueba el contenido real, no solo la extensión, y se limita el tamaño
  descomprimido: un `.xlsx` es un zip y podría expandirse sin control.
- Ningún libro real entra en el repositorio, que es público: `docs/import_examples/` está en `.gitignore`.
  Los tests generan libros inventados con la misma estructura.

---

## 12. Desglose en specs

| Spec | Contenido | Depende de |
|---|---|---|
| **013** | Categoría Extras (backend y frontend) | — |
| **014** | Base común: almacén, estados del proceso y elección de la estrategia por formato (§9) | — |
| **015** | Exportación completa: CSV primero, después `.xlsx` con fórmulas y gráficas | 013, 014 |
| **016** | Importación, backend: detección y lectura, emparejamiento, comparación y proceso | 013, 014, 015 |
| **017** | Importación, frontend: wizard e historial | 016 |

La exportación va antes porque solo lee datos, estrena la base común y produce los ficheros con los que
se prueba la importación.

### Por decidir en su spec

| Tema | Spec | Propuesta |
|---|---|---|
| Quinto color de las gráficas (la paleta tiene 4) | 015 | Ampliar la paleta en `03-frontend-design` |
| Subcategoría borrada que aún tiene movimientos | 015 y 016 | Exportarla con su nombre y no recrearla al importar |
| Tiempo para dar por fallido un proceso colgado | 016 | 10 minutos |
