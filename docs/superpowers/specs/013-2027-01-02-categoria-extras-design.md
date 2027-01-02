# BigSchool-TFM — Categoría Extras

**Fecha**: 2027-01-02
**Estado**: Aprobada (2027-01-02)
**Relación**: primera pieza de la importación y exportación (`docs/06-import-export.md` §2). La necesitan
las specs 015 (exportación) y 016 (importación).
**Ejecutor**: Sonnet 5.6, sin acceso a la conversación de diseño. Todo lo necesario está aquí, en los
documentos citados y en el plan 027.

---

## 1. Contexto y alcance

Hay gastos puntuales (obras, muebles, notaría, impuestos por una compra…) que no forman parte del día a día.
Hoy obligan a elegir una categoría que no les corresponde y distorsionan lo que cuesta vivir cada mes.

Este incremental:

1. Añade la categoría de gasto **Extras** en backend y frontend.
2. Deja escrita en el dominio la regla de **qué categorías suman en el total mensual**.
3. Corrige un **fallo existente** al editar transacciones, que con Extras falsearía ese total (§5).

**Fuera de alcance**
- Mostrar el total mensual en pantalla. El Dashboard y Gastos/Ingresos siguen mostrando **todos** los gastos;
  el primer uso de la regla será la exportación (spec 015).
- Validar que el tipo y la categoría de una transacción sean coherentes: la API ya admite hoy un ingreso con
  categoría de gasto. No cambia.
- Recolocar transacciones antiguas en Extras: se editan a mano.
- El límite de la descripción: el formulario admite 500 caracteres y el backend, 255. Es un fallo menor ya
  existente (responde 400) y se trata aparte.

---

## 2. Reglas

| Concepto | Qué suma |
|---|---|
| **Total mensual** | `EssentialExpenses`, `Donations`, `Luxuries`, `Education` |
| **Total + Extras** | Todas las categorías de gasto |
| **Capacidad de ahorro** | Ingresos − todas las categorías de gasto |

- Quedan fuera del total mensual `Extras`, `Investment`, `Savings` y `Amortizations`. Las de ingreso, también.
- **Extras sí resta** en el balance y en la tasa de ahorro. No hay que tocar nada: `GET /transactions/summary`
  suma por `Type`, no por categoría, y `deriveSavingsRate` usa ese total.

---

## 3. Backend

| Fichero (en `src/backend/`) | Cambio |
|---|---|
| `src/BigSchool.Domain/Finance/Enums/MainCategory.cs` | `Extras = 8`, detrás de `Amortizations`, en el grupo `// Expense` |
| `src/BigSchool.Domain/Finance/Extensions/MainCategoryExtensions.cs` (crear) | `CountsInMonthlyTotal()` |

```csharp
using BigSchool.Domain.Finance.Enums;

namespace BigSchool.Domain.Finance.Extensions;

public static class MainCategoryExtensions
{
    /// <summary>Gasto del día a día. Extras, inversión, ahorro y amortizaciones quedan fuera,
    /// aunque sí restan en la capacidad de ahorro (docs/06-import-export.md §2).</summary>
    public static bool CountsInMonthlyTotal(this MainCategory category) => category is
        MainCategory.EssentialExpenses or MainCategory.Donations
        or MainCategory.Luxuries or MainCategory.Education;
}
```

**Por qué no hace falta nada más** (comprobado en el código)
- **Sin migración ni cambios en `init.sql`**: `IdMainCategory` es un `INT` y el enum no es una tabla.
- **Sin subcategorías predefinidas**: un gasto puntual no tiene nombres típicos, y añadirlas exigiría una
  migración. El usuario crea las suyas. La subcategoría es opcional.
- `GET /categories` recorre el enum: Extras aparece sola, entre Amortizaciones y Nómina, con la lista vacía.
- `by-category`, `monthly` y los validadores (`IsInEnum`) admiten el valor nuevo sin cambios.

---

## 4. Frontend

El frontend repite la lista de categorías en cuatro sitios. Hay que tocar **los cuatro**:

| Fichero (en `src/frontend-web/src/`) | Cambio | Si se olvida |
|---|---|---|
| `types/enums.ts` | `'Extras'` tras `'Amortizations'` en `MAIN_CATEGORIES` | Los formularios rechazan la categoría |
| `lib/transactions/labels.ts` | `Extras: 'Extras'` | No compila |
| `lib/finance/categoriesByType.ts` | `'Extras'` al final de `Expense` | **Sin error**: falta en filtros y gráficas |
| `services/transactionService.ts` | `8: 'Extras'` en `CATEGORY_MAP` | **Sin error**: se muestra como «Otros», que es de ingreso |

- Actualizar los comentarios que dicen `1-7` (`enums.ts`, `categoriesByType.ts`) a `1-8`, y `7 gasto`
  (`useMonthlySeries.ts`) a `8 gasto`.
- **Lo demás no cambia**: el formulario de transacciones filtra por `idMainCategory < 10` y oculta el campo
  Subcategoría si la categoría no tiene ninguna. En las gráficas los colores van por año, no por categoría.
- La pestaña de gráficas hará 8 peticiones `monthly` para gastos en lugar de 7. Es asumible.

---

## 5. Fallo existente: editar una transacción cambia su categoría

**Síntoma.** Al abrir una transacción y guardar sin tocar la categoría, pasa a la de por defecto de su tipo
(«Gastos esenciales» o «Nómina») y pierde la subcategoría. No avisa. Comprobado con un test el 2027-01-02.

**Por qué se arregla aquí.** Corregir el importe de un gasto de Extras lo movería a Gastos esenciales, y de
ahí al total mensual.

**Causa.** En `components/transactions/transaction-sheet.tsx`, un `useEffect` que depende de `selectedType`
pone la categoría por defecto al cambiar de tipo. Un efecto también se ejecuta **al montar**, así que pisa
los valores que acaba de cargar el formulario.

**Arreglo.** Borrar ese `useEffect` y hacer el cambio en el `onValueChange` del selector Tipo, como ya hace el
de Categoría con la subcategoría. Así solo ocurre cuando el usuario cambia el tipo:

```tsx
onValueChange={(v) => {
  field.onChange(v)
  setValue('idMainCategory', v === 'Income' ? 'Salary' : 'EssentialExpenses')
  setValue('idSubCategory', null)
}}
```

Arreglo probado en una copia aislada con los tres tests de la Task 1 (§7). Las transacciones ya
cambiadas por este fallo no se pueden recuperar automáticamente: no queda registro de su categoría anterior.

---

## 6. Documentación que cambia con el código

Cada cambio va **en el PR de su tarea**, para que los documentos nunca se adelanten al código.

| Documento | Tarea | Cambio exacto |
|---|---|---|
| `docs/02-backend-design.md`, enum `MainCategory` | 2 | La línea de `Extras` pasa a `Extras = 8,   // gastos puntuales (spec 013)` |
| `docs/02-backend-design.md`, «Total mensual» | 2 | «La regla vive en el dominio, en un único sitio.» → «La regla vive en `MainCategoryExtensions.CountsInMonthlyTotal()`.» |
| `docs/02-backend-design.md`, subcategorías predefinidas | 2 | Añadir tras Educación: `- Extras → ninguna: las crea el usuario` |
| `docs/06-import-export.md` §2 | 2 | «El valor 8 está libre (1–7 gasto, 10–13 ingreso).» → «Gasto: 1–8; ingreso: 10–13.» |
| `docs/swagger/bigschool-api.http`, petición 05 | 2 | En el comentario de `IdMainCategory`, añadir `8=Extras` tras `7=Amortizations` |
| `docs/00-vision.md`, línea de **Extras** | 3 | Quitar *(en diseño)* |
| `docs/06-import-export.md` §12, fila 013 | 3 | Añadir «✅ Plan 027» al contenido |
| `docs/diario.md` | 1, 2 y 3 | **Una entrada por tarea**, al final del fichero |
| Plan 027 | 1, 2 y 3 | Marcar sus casillas |

**Formato del diario** (copiar el de la última entrada): título `## AAAA-MM-DD — Módulo: Task N — … (Plan 027)`
y los apartados Fase, Módulo, Contexto, Actividades realizadas, Decisiones / Problemas encontrados,
Resultado / Estado (con el número real de tests) y Siguiente paso. Las desviaciones del plan se anotan ahí.

No cambian: `docs/01-arquitectura.md`, `docs/03-frontend-design.md`, `docs/05-frontend-arquitectura.md`,
`init.sql` ni los `AGENTS.md`.

---

## 7. Testing y entrega

TDD: cada test se escribe antes y se ve fallar. Tres tareas, tres ramas `feature/027-extras-taskN` desde
`develop`, tres PRs con revisión humana.

**Task 1 — Fallo al editar** (frontend). Nuevo `tests/unit/transactionSheet.test.tsx`:
- Editar y guardar sin tocar nada conserva categoría y subcategoría.
- Cambiar de Gasto a Ingreso pone Nómina y quita la subcategoría.
- Una transacción nueva empieza en Gastos esenciales.

**Task 2 — Extras en el backend**
- `Domain.Tests/Extensions/Finance/MainCategoryExtensionsTests.cs`: las 4 categorías que suman y las 8 que no. Otro
  test recorre el enum y falla si aparece una categoría sin clasificar.
- `Integration.Tests/Finance/`, en los ficheros que ya existen, salvo el primero:
  - `GetCategoriesTests.cs` (crear; el endpoint no tiene fichero propio): 12 categorías, Extras con id 8 entre
    Amortizations y Salary, sin subcategorías, y `401` sin token.
  - `PostTransactionTests.cs`: crear un gasto de Extras sin subcategoría; responde `"Extras"` y guarda un 8.
  - `SubCategoriesCrudTests.cs`: crear una subcategoría en Extras.
  - `GetByCategoryTests.cs`: devuelve Extras con su total.
  - `GetTransactionSummaryTests.cs`: Extras suma en `TotalExpense` y resta en `Balance`.

**Task 3 — Extras en el frontend**
- `transactionService.test.ts`: un `idMainCategory: 8` se convierte en `'Extras'`.
- `categoriesByType.test.ts` (crear): cada valor de `MAIN_CATEGORIES` está en un tipo y solo en uno. Evita el
  olvido silencioso de §4 en categorías futuras.
- `useMonthlySeries.test.tsx`: pasa de 7 a 8 llamadas y comprueba la de Extras.
- `transactionSchema.test.ts`: acepta `'Extras'`.

**Antes de cada PR**: backend, `dotnet test` completo (los de integración necesitan el MySQL de Docker
Compose); frontend, `npm run typecheck`, `npm run test` y, en las tareas 1 y 3, `npm run test:e2e`. El PR dice
qué se ejecutó y su resultado.

**Despliegue**: las tareas 2 y 3 se publican juntas. Con solo el backend, la app ofrecería Extras en el
formulario y luego la rechazaría.

### Comprobación manual (al terminar la Task 3)
1. Nueva transacción → Gasto → Extras: no aparece el campo Subcategoría y se guarda.
2. En el listado se ve «Extras», no «Otros».
3. Editar solo su importe: sigue en Extras.
4. Dashboard: el gasto suma en «Gastos (mes)» y baja la tasa de ahorro.
5. Subcategorías → Gastos → Extras: crear una y usarla en una transacción.
6. Gráficas de gastos: Extras aparece en las dos.

---

## 8. Decisiones aprobadas

| Decisión | Motivo | Alternativa descartada |
|---|---|---|
| El total mensual no se muestra aún en la app | La spec queda pequeña y el Dashboard no cambia de significado | Añadirlo como dato secundario bajo «Gastos (mes)» |
| Extras nace sin subcategorías | Evita una migración; son gastos sin nombre típico | Sembrar, por ejemplo, Muebles y Obras |
| El fallo de edición se arregla aquí | Corrompe datos y afecta de lleno a Extras | Un `fix` aparte, antes de esta spec |
