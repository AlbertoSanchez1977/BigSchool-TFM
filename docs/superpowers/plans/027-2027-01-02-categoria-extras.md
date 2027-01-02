# Categoría Extras — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:executing-plans` para ejecutar este plan
> tarea a tarea. Los pasos usan checkbox (`- [ ]`) para seguimiento. **Gate del repo**: 1 tarea = 1 rama
> `feature/027-extras-taskN` (desde `develop`) = 1 PR = revisión humana = merge → siguiente
> (skill `feature-branch-workflow`).

**Goal:** Añadir la categoría de gasto Extras y corregir el fallo que cambia la categoría al editar una
transacción.

**Architecture:** `MainCategory` es un enum persistido como `INT`, así que Extras no necesita migración. La regla
de qué suma en el total mensual vive en el dominio, en un método de extensión. El frontend repite la lista de
categorías en cuatro sitios y hay que tocar los cuatro.

**Tech Stack:** .NET 8, xUnit, FluentAssertions · Next.js, TypeScript strict, react-hook-form, Vitest.

**Spec de referencia:** `docs/superpowers/specs/013-2027-01-02-categoria-extras-design.md`. Léela antes de empezar.

---

## Decisiones cerradas con el usuario (no reabrir al ejecutar)

- **El total mensual no se muestra todavía en la app.** Solo se deja la regla en el dominio; la usará la spec 015.
  El Dashboard no cambia y «Gastos (mes)» sigue sumando todo, Extras incluido.
- **Extras nace sin subcategorías predefinidas.** No se crea migración ni se toca `init.sql`.
- **El fallo de edición se corrige aquí**, como primera tarea.
- **No se corrige** el límite de la descripción (500 en el formulario, 255 en el backend): va aparte.

## Convenciones

- Comandos del frontend con `cwd = src/frontend-web`; los del backend, con `cwd = src/backend`; los de `git`,
  desde la raíz.
- En los bloques `diff`, las líneas con `-` se quitan y las que llevan `+` se añaden.
- Los ficheros del repo usan finales de línea CRLF en Windows. No conviertas los existentes.
- `npm run lint` no se usa: el proyecto no tiene ESLint instalado.
- **Docker**: lo necesitan los tests de integración (MySQL en `localhost:3306`) y `npm run test:e2e`. Si fallan
  **todos** los de integración en menos de un segundo con `MySqlException`, no es el código: Docker no
  responde. Pide al usuario que lo reinicie; no lo hagas tú.
- El desarrollador es principiante en frontend: explica el porqué de cada paso (AGENTS.md del módulo).
- Commits en español, Conventional Commits. Commit, push y PR solo en los pasos que lo indican.
- **Si el código real no coincide con un `diff`**, para y avisa. No improvises.

## Qué se ha comprobado ya

El código de este plan se probó el 2027-01-02 en una copia aislada de `develop` (`20fee27`):

| Comprobación | Resultado |
|---|---|
| Cada test nuevo de las tareas 1 y 3 falla antes y pasa después | Sí, salvo los que se indican en su paso |
| `npm run typecheck` y `npm run test` | Limpio; 307 tests en verde (300 previos + 7) |
| Tests de Domain, Application y Architecture | 91, 119 y 10 en verde |
| Tests de integración | **Compilan, pero no se ejecutaron**: Docker no respondía |
| `npm run test:e2e` | **No se ejecutó**, por el mismo motivo |

## Estructura de ficheros

| Fichero | Tarea | Responsabilidad |
|---|---|---|
| `src/frontend-web/tests/unit/transactionSheet.test.tsx` (crear) | 1 | Alta y edición desde el formulario |
| `src/frontend-web/src/components/transactions/transaction-sheet.tsx` | 1 | Formulario de transacciones |
| `src/backend/src/BigSchool.Domain/Finance/Enums/MainCategory.cs` | 2 | `Extras = 8` |
| `src/backend/src/BigSchool.Domain/Finance/Enums/MainCategoryExtensions.cs` (crear) | 2 | Regla del total mensual |
| `src/backend/tests/BigSchool.Domain.Tests/Enums/Finance/MainCategoryExtensionsTests.cs` (crear) | 2 | Test de la regla |
| `src/backend/tests/BigSchool.Integration.Tests/Finance/GetCategoriesTests.cs` (crear) | 2 | `GET /categories` |
| Otros cuatro ficheros de la misma carpeta | 2 | Un test de Extras en cada uno |
| `types/enums.ts`, `lib/transactions/labels.ts`, `lib/finance/categoriesByType.ts`, `services/transactionService.ts` (en `src/frontend-web/src/`) | 3 | Las cuatro listas de categorías |
| `src/frontend-web/tests/unit/` (uno nuevo y tres modificados) | 3 | Tests de las listas |
| `docs/` | 1, 2 y 3 | Diario y documentos de arquitectura |

---

## Task 1: Editar una transacción no debe cambiar su categoría

**El fallo.** Al abrir una transacción y guardar sin tocar la categoría, pasa a «Gastos esenciales» (o
«Nómina») y pierde la subcategoría. Un `useEffect` que depende de `selectedType` pone la categoría por defecto,
y los efectos también se ejecutan **al montar** el componente. En términos de C#: es como enganchar lógica al
setter de una propiedad y que se dispare también al construir el objeto.

- [x] **Step 1: Crear la rama y comprobar que se parte de verde**

```bash
git checkout develop && git pull && git checkout -b feature/027-extras-task1
```

Run: `npm run typecheck` y `npm run test`
Expected: sin errores y 300 tests en verde.

- [x] **Step 2: Escribir el test**

Crear `src/frontend-web/tests/unit/transactionSheet.test.tsx`:

```tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import type { Transaction } from '@/types/transactions'

const mockCreate = vi.fn()
const mockUpdate = vi.fn()

vi.mock('@/hooks/useTransactionMutations', () => ({
  useCreateTransaction: () => ({ mutate: mockCreate, isPending: false }),
  useUpdateTransaction: () => ({ mutate: mockUpdate, isPending: false }),
  useDeleteTransaction: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock('@/hooks/useCategories', () => ({
  useCategories: () => ({
    data: [
      { idMainCategory: 1, name: 'EssentialExpenses', subCategories: [] },
      {
        idMainCategory: 5, name: 'Luxuries',
        subCategories: [{ idSubCategory: 11, name: 'Restaurantes', isDefault: true }],
      },
      { idMainCategory: 10, name: 'Salary', subCategories: [] },
    ],
  }),
}))

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { currency: 'EUR' } }) }))

import { TransactionSheet } from '@/components/transactions/transaction-sheet'

const dinner: Transaction = {
  idTransaction: 7,
  type: 'Expense',
  idMainCategory: 'Luxuries',
  idSubCategory: 11,
  description: 'Cena',
  transactionDate: '2026-06-01',
  originalAmount: 10,
  originalCurrency: 'EUR',
  exchangeRate: 1,
  baseAmount: 10,
  baseCurrency: 'EUR',
  rateDate: '2026-06-01',
}

describe('TransactionSheet', () => {
  beforeEach(() => vi.resetAllMocks())

  it('editar y guardar sin tocar nada conserva la categoría y la subcategoría', async () => {
    render(<TransactionSheet open onClose={() => {}} transaction={dinner} />)
    fireEvent.click(screen.getByTestId('btn-submit'))

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    expect(mockUpdate.mock.calls[0][0]).toMatchObject({
      id: 7,
      data: { type: 'Expense', idMainCategory: 'Luxuries', idSubCategory: 11 },
    })
  })

  it('cambiar el tipo pone la categoría por defecto del nuevo tipo y quita la subcategoría', async () => {
    const user = userEvent.setup()
    render(<TransactionSheet open onClose={() => {}} transaction={dinner} />)
    await user.click(screen.getByTestId('select-type'))
    await user.click(await screen.findByRole('option', { name: 'Ingreso' }))
    await user.click(screen.getByTestId('btn-submit'))

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    expect(mockUpdate.mock.calls[0][0].data).toMatchObject({
      type: 'Income', idMainCategory: 'Salary', idSubCategory: null,
    })
  })

  it('una transacción nueva empieza como gasto esencial', async () => {
    render(<TransactionSheet open onClose={() => {}} />)
    fireEvent.change(screen.getByTestId('input-amount'), { target: { value: '25' } })
    fireEvent.click(screen.getByTestId('btn-submit'))

    await waitFor(() => expect(mockCreate).toHaveBeenCalled())
    expect(mockCreate.mock.calls[0][0]).toMatchObject({
      type: 'Expense', idMainCategory: 'EssentialExpenses', idSubCategory: null, amount: 25,
    })
  })
})
```

- [x] **Step 3: Verificar que falla**

Run: `npm run test -- transactionSheet`
Expected: 1 FAIL y 2 PASS. Falla «editar y guardar sin tocar nada…», porque llega `EssentialExpenses` y `null`.
Los otros dos ya pasan: protegen el comportamiento que no debe romperse al quitar el efecto.

- [x] **Step 4: Corregir el formulario**

`src/frontend-web/src/components/transactions/transaction-sheet.tsx`:

```diff
@@ -106,4 +106,12 @@ export function TransactionSheet({ open, onClose, transaction, defaultDate }: Tr
   const selectedCategory = watch('idMainCategory')
 
+  // Al cambiar el tipo (Income ↔ Expense) la categoría anterior deja de valer. Se hace aquí, en
+  // respuesta al usuario, y no en un useEffect: un efecto también se ejecuta al montar y pisaría
+  // la categoría de la transacción que se está editando.
+  function resetCategoryFor(type: TransactionType) {
+    setValue('idMainCategory', type === 'Income' ? 'Salary' : 'EssentialExpenses')
+    setValue('idSubCategory', null)
+  }
+
   // Resetear formulario cada vez que se abre el modal o cambia la transacción a editar.
   useEffect(() => {
@@ -131,15 +139,4 @@ export function TransactionSheet({ open, onClose, transaction, defaultDate }: Tr
   }, [open, transaction, reset, defaultCurrency, defaultDate])
 
-  // Al cambiar el tipo (Income ↔ Expense), resetear la categoría a su valor por defecto
-  // para evitar que quede activa una categoría del tipo contrario.
-  useEffect(() => {
-    const defaults: Record<string, MainCategory> = {
-      Expense: 'EssentialExpenses',
-      Income:  'Salary',
-    }
-    setValue('idMainCategory', defaults[selectedType] as MainCategory)
-    setValue('idSubCategory', null)
-  }, [selectedType, setValue])
-
   // Categorías filtradas por tipo: Income → idMainCategory >= 10; Expense → < 10.
   const filteredCategories = categories.filter((c) =>
@@ -216,5 +213,12 @@ export function TransactionSheet({ open, onClose, transaction, defaultDate }: Tr
               name="type"
               render={({ field }) => (
-                <Select value={field.value} onValueChange={field.onChange} modal={false}>
+                <Select
+                  value={field.value}
+                  onValueChange={(v) => {
+                    field.onChange(v)
+                    resetCategoryFor(v as TransactionType)
+                  }}
+                  modal={false}
+                >
                   <SelectTrigger id="type" className="w-full" data-testid="select-type">
                     <SelectValue>
```

`useEffect` y `MainCategory` se siguen usando en el fichero: no quites sus imports.

- [x] **Step 5: Verificar que pasa y hacer commit**

Run: `npm run test -- transactionSheet`
Expected: PASS (3 tests).

```bash
git add src/frontend-web
git commit -m "fix: conservar la categoría al editar una transacción"
```

- [x] **Step 6: Añadir la entrada al final de `docs/diario.md`** (usa la fecha real y los números que obtengas)

```markdown

---

## AAAA-MM-DD — Frontend-Web: Task 1 — Conservar la categoría al editar (Plan 027)

### Fase: Implementación

**Módulo**: frontend-web (área privada)

**Contexto**: editar una transacción y guardar sin tocar la categoría la cambiaba a la de por defecto de su
tipo y borraba la subcategoría, sin avisar. Primera tarea del plan 027 (spec 013): con Extras, el fallo habría
metido gastos puntuales en el total mensual.

**Actividades realizadas:**
- Test nuevo `transactionSheet.test.tsx`, que reproduce el fallo.
- El cambio de categoría pasa de un `useEffect` al `onValueChange` del selector Tipo.

**Decisiones / Problemas encontrados:**
- Causa: un efecto también se ejecuta al montar, y pisaba los valores recién cargados.
- Las transacciones ya cambiadas por el fallo no se pueden recuperar: no queda registro de su categoría.

**Resultado / Estado:**
- `typecheck` limpio, 303 tests unitarios y 11 E2E en verde.

**Siguiente paso:**
- [ ] Task 2 — Extras en el backend (Plan 027).
```

- [x] **Step 7: Verificación completa**

Run: `npm run typecheck`, `npm run test` y `npm run test:e2e`
Expected: sin errores de tipos, 303 unitarios (300 + 3) y E2E en verde. Marca las casillas de esta tarea.

- [x] **Step 8: Commit, push y PR a `develop`**

```bash
git add docs
git commit -m "docs: registrar la corrección al editar transacciones"
git push -u origin feature/027-extras-task1
gh pr create --base develop --title "fix: conservar la categoría al editar una transacción (Plan 027, Task 1)"
```

El cuerpo del PR lleva Resumen, Verificación (qué se ejecutó y su resultado) y esta **comprobación manual**:
1. Editar el importe de un gasto de Ocio y lujo con subcategoría: conserva las dos.
2. Editar un ingreso de Dividendos: sigue en Dividendos.
3. En una transacción nueva, cambiar a Ingreso: la categoría pasa a Nómina.

**Parar aquí hasta que el PR esté revisado y mergeado.**

---

## Task 2: Extras en el backend

- [x] **Step 1: Crear la rama**

```bash
git checkout develop && git pull && git checkout -b feature/027-extras-task2
```

Run: `dotnet test`
Expected: todo en verde, con Docker en marcha.

### 2A. Dominio

- [x] **Step 2: Escribir el test de la regla**

Crear `src/backend/tests/BigSchool.Domain.Tests/Enums/Finance/MainCategoryExtensionsTests.cs`:

```csharp
using BigSchool.Domain.Finance.Enums;
using FluentAssertions;
using Xunit;

namespace BigSchool.Domain.Tests.Enums.Finance;

public class MainCategoryExtensionsTests
{
    private static readonly MainCategory[] InMonthlyTotal =
    {
        MainCategory.EssentialExpenses, MainCategory.Donations, MainCategory.Luxuries, MainCategory.Education
    };

    private static readonly MainCategory[] OutOfMonthlyTotal =
    {
        MainCategory.Investment, MainCategory.Savings, MainCategory.Amortizations, MainCategory.Extras,
        MainCategory.Salary, MainCategory.Rentals, MainCategory.Dividends, MainCategory.Other
    };

    [Fact]
    public void CountsInMonthlyTotal_DailyExpenses_ReturnsTrue()
        => InMonthlyTotal.Should().OnlyContain(c => c.CountsInMonthlyTotal());

    [Fact]
    public void CountsInMonthlyTotal_ExtrasAndTheRest_ReturnsFalse()
        => OutOfMonthlyTotal.Should().OnlyContain(c => !c.CountsInMonthlyTotal());

    // Si se añade una categoría al enum, este test obliga a decidir si suma en el total mensual.
    [Fact]
    public void EveryCategory_IsClassifiedInThisTest()
        => InMonthlyTotal.Concat(OutOfMonthlyTotal).Should().BeEquivalentTo(Enum.GetValues<MainCategory>());

    [Fact]
    public void Extras_IsPersistedAsEight()
        => ((int)MainCategory.Extras).Should().Be(8);
}
```

- [x] **Step 3: Verificar que falla**

Run: `dotnet test tests/BigSchool.Domain.Tests`
Expected: no compila, porque no existen `MainCategory.Extras` ni `CountsInMonthlyTotal`.

- [x] **Step 4: Añadir la categoría y la regla**

`src/backend/src/BigSchool.Domain/Finance/Enums/MainCategory.cs`:

```diff
@@ -11,4 +11,5 @@ public enum MainCategory
     Education = 6,
     Amortizations = 7,
+    Extras = 8,
 
     // Income
```

Crear `src/backend/src/BigSchool.Domain/Finance/Enums/MainCategoryExtensions.cs`:

```csharp
namespace BigSchool.Domain.Finance.Enums;

public static class MainCategoryExtensions
{
    /// <summary>Gasto del día a día. Extras, inversión, ahorro y amortizaciones quedan fuera,
    /// aunque sí restan en la capacidad de ahorro (docs/06-import-export.md §2).</summary>
    public static bool CountsInMonthlyTotal(this MainCategory category) => category is
        MainCategory.EssentialExpenses or MainCategory.Donations
        or MainCategory.Luxuries or MainCategory.Education;
}
```

`CountsInMonthlyTotal` aún no tiene quien la llame fuera de los tests. Es intencionado: la usará la spec 015.

- [x] **Step 5: Verificar que pasa y hacer commit**

Run: `dotnet test tests/BigSchool.Domain.Tests`
Expected: PASS (91 tests: 87 + 4).

```bash
git add src/backend
git commit -m "feat: añadir la categoría Extras al dominio"
```

### 2B. Tests de integración

Los endpoints no cambian: recorren el enum o agrupan por su valor. Estos tests lo demuestran, así que pasan desde
el principio. Si alguno falla, hay algo que la spec no previó: para y avisa.

- [x] **Step 6: Crear `src/backend/tests/BigSchool.Integration.Tests/Finance/GetCategoriesTests.cs`**

```csharp
using System.Net;
using System.Net.Http.Json;
using BigSchool.Domain.Finance.Enums;
using BigSchool.Integration.Tests.Fixtures;
using FluentAssertions;
using Xunit;

namespace BigSchool.Integration.Tests.Finance;

[Collection(IntegrationCollection.Name)]
public class GetCategoriesTests : TransactionEndpointTestBase
{
    public GetCategoriesTests(MySqlDatabaseFixture fixture) : base(fixture) { }

    [Fact]
    public async Task GetCategories_WithoutToken_Returns401()
        => (await Factory.CreateClient().GetAsync("/api/v1/categories"))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);

    [Fact]
    public async Task GetCategories_ReturnsEveryMainCategory_WithExtrasAfterAmortizations()
    {
        var (userId, email) = await SeedUserAsync();
        var client = AuthenticatedClient(userId, email);

        var response = await client.GetAsync("/api/v1/categories");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var categories = (await response.Content.ReadFromJsonAsync<ApiEnvelope<List<CategoryResponse>>>())!.Data!;
        categories.Select(c => c.IdMainCategory).Should().Equal(1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13);

        var extras = categories.Single(c => c.IdMainCategory == (int)MainCategory.Extras);
        extras.Name.Should().Be("Extras");
        extras.SubCategories.Should().BeEmpty();
    }

    private record SubCategoryItem(int IdSubCategory, string Name, bool IsDefault);
    private record CategoryResponse(int IdMainCategory, string Name, List<SubCategoryItem> SubCategories);
}
```

- [x] **Step 7: Añadir un test de Extras a los cuatro ficheros existentes** (misma carpeta)

`PostTransactionTests.cs`:

```diff
@@ -58,4 +58,27 @@ public class PostTransactionTests : TransactionEndpointTestBase
     }
 
+    [Fact]
+    public async Task Post_ExtrasWithoutSubCategory_ReturnsExtras_AndPersistsIt()
+    {
+        var (userId, email) = await SeedUserAsync(Currency.EUR);
+        var client = AuthenticatedClient(userId, email);
+
+        // El frontend envía los enums por nombre.
+        var response = await client.PostAsJsonAsync("/api/v1/transactions", new
+        {
+            type = "Expense",
+            idMainCategory = "Extras",
+            transactionDate = "2026-03-15",
+            amount = 900m
+        });
+
+        response.StatusCode.Should().Be(HttpStatusCode.OK);
+        var dto = (await response.Content.ReadFromJsonAsync<ApiEnvelope<TransactionResponse>>())!.Data!;
+        dto.IdMainCategory.Should().Be("Extras");
+        dto.IdSubCategory.Should().BeNull();
+        (await CountAsync($"SELECT COUNT(*) FROM Transactions WHERE IdTransaction={dto.IdTransaction} AND IdMainCategory=8"))
+            .Should().Be(1);
+    }
+
     [Fact]
     public async Task Post_IncomeUsd_UsesCachedRate_AndConsolidatesInBase()
```

`SubCategoriesCrudTests.cs`:

```diff
@@ -25,4 +25,16 @@ public class SubCategoriesCrudTests : TransactionEndpointTestBase
     }
 
+    [Fact]
+    public async Task PostSub_InExtras_CreatesIt()
+    {
+        var (userId, email) = await SeedUserAsync();
+        var client = AuthenticatedClient(userId, email);
+        var resp = await client.PostAsJsonAsync("/api/v1/categories/sub", new { mainCategory = "Extras", name = "Muebles" });
+        resp.StatusCode.Should().Be(HttpStatusCode.OK);
+
+        (await CountAsync($"SELECT COUNT(*) FROM SubCategories WHERE IdUser={userId} AND Name='Muebles' AND IdMainCategory=8"))
+            .Should().Be(1);
+    }
+
     [Fact]
     public async Task PostSub_DuplicateOfGlobal_Returns409()
```

`GetByCategoryTests.cs`:

```diff
@@ -41,4 +41,16 @@ public class GetByCategoryTests : TransactionEndpointTestBase
     }
 
+    [Fact]
+    public async Task ByCategory_IncludesExtras_ByName()
+    {
+        var (userId, email) = await SeedUserAsync();
+        var client = AuthenticatedClient(userId, email);
+        await CreateTransactionViaApiAsync(client, new { type = (int)TransactionType.Expense, idMainCategory = (int)MainCategory.Extras, transactionDate = "2026-03-01", amount = 300m });
+
+        var env = await (await client.GetAsync("/api/v1/transactions/by-category?type=Expense"))
+            .Content.ReadFromJsonAsync<ApiEnvelope<List<CategoryTotalResponse>>>();
+        env!.Data!.Should().ContainSingle().Which.Should().Be(new CategoryTotalResponse(8, "Extras", 300m));
+    }
+
     [Fact]
     public async Task ByCategory_FilterByFromTo_ExcludesOutOfRangeTransactions()
```

`GetTransactionSummaryTests.cs`:

```diff
@@ -32,4 +32,20 @@ public class GetTransactionSummaryTests : TransactionEndpointTestBase
     }
 
+    // Extras no suma en el total mensual, pero sí resta en la capacidad de ahorro (spec 013 §2).
+    [Fact]
+    public async Task Summary_ExtrasCountAsExpense_AndReduceTheBalance()
+    {
+        var (userId, email) = await SeedUserAsync(Currency.EUR);
+        var client = AuthenticatedClient(userId, email);
+        await CreateTransactionViaApiAsync(client, new { type = (int)TransactionType.Income, idMainCategory = (int)MainCategory.Salary, transactionDate = "2026-03-01", amount = 1500m });
+        await CreateTransactionViaApiAsync(client, new { type = (int)TransactionType.Expense, idMainCategory = (int)MainCategory.EssentialExpenses, transactionDate = "2026-03-05", amount = 200m });
+        await CreateTransactionViaApiAsync(client, new { type = (int)TransactionType.Expense, idMainCategory = (int)MainCategory.Extras, transactionDate = "2026-03-06", amount = 300m });
+
+        var dto = (await (await client.GetAsync("/api/v1/transactions/summary"))
+            .Content.ReadFromJsonAsync<ApiEnvelope<SummaryPayload>>())!.Data!;
+        dto.TotalExpense.Should().Be(500m);
+        dto.Balance.Should().Be(1000m);
+    }
+
     [Fact]
     public async Task Summary_WithoutToken_Returns401()
```

- [x] **Step 8: Verificar y hacer commit**

Run: `dotnet test tests/BigSchool.Integration.Tests --filter "FullyQualifiedName~Integration.Tests.Finance"`
Expected: PASS. Es la primera vez que se ejecutan estos 6 tests.

```bash
git add src/backend
git commit -m "test: cubrir la categoría Extras en los endpoints de Finance"
```

### 2C. Documentación y cierre

- [x] **Step 9: Actualizar los documentos de arquitectura**

`docs/02-backend-design.md` (tres cambios):

```diff
@@ -180,5 +180,5 @@ public enum MainCategory
     EssentialExpenses = 1, Investment = 2, Savings = 3, Donations = 4,
     Luxuries = 5, Education = 6, Amortizations = 7,
-    Extras = 8,   // en diseño (spec 013): gastos puntuales
+    Extras = 8,   // gastos puntuales (spec 013)
     // Income
     Salary = 10, Rentals = 11, Dividends = 12, Other = 13
@@ -186,5 +186,5 @@ public enum MainCategory
 ```
 
-**Total mensual** (spec 013): suman `EssentialExpenses`, `Donations`, `Luxuries` y `Education`. Quedan fuera `Extras`, `Investment`, `Amortizations` y `Savings`, que sí restan en la capacidad de ahorro. La regla vive en el dominio, en un único sitio. Detalle en `docs/06-import-export.md` §2.
+**Total mensual** (spec 013): suman `EssentialExpenses`, `Donations`, `Luxuries` y `Education`. Quedan fuera `Extras`, `Investment`, `Amortizations` y `Savings`, que sí restan en la capacidad de ahorro. La regla vive en `MainCategoryExtensions.CountsInMonthlyTotal()`. Detalle en `docs/06-import-export.md` §2.
 
 **ProcessStatus** (SMALLINT en BD — en diseño, spec 014). Estado del **proceso** de una importación o exportación; es independiente de `EntityStatus`, que sigue indicando el borrado lógico:
@@ -247,4 +247,5 @@ Subcategorías predefinidas (ejemplos):
 - Lujos → Restaurantes, Ocio, Viajes, Ropa, Tecnología
 - Educación → Cursos, Libros, Máster
+- Extras → ninguna: las crea el usuario
 - Nómina → Empresa principal
 - Alquileres → Vivienda, Local, Garaje
```

`docs/06-import-export.md` §2:

```diff
@@ -40,5 +40,5 @@ servicio de escucha (§10 deja el código preparado).
 Gastos puntuales que no forman parte del día a día: obras, muebles, notaría, impuestos por una compra…
 
-- `MainCategory.Extras = 8`, de tipo gasto. El valor 8 está libre (1–7 gasto, 10–13 ingreso).
+- `MainCategory.Extras = 8`, de tipo gasto. Gasto: 1–8; ingreso: 10–13.
 - **No** suma en el total mensual, pero **sí** resta en la capacidad de ahorro.
```

`docs/swagger/bigschool-api.http`, petición 05:

```diff
@@ -71,5 +71,5 @@ Authorization: Bearer {{token}}
 # Type: 0=Income | 1=Expense
 # IdMainCategory: 1=EssentialExpenses, 2=Investment, 3=Savings, 4=Donations, 5=Luxuries,
-#                 6=Education, 7=Amortizations, 10=Salary, 11=Rentals, 12=Dividends, 13=Other
+#                 6=Education, 7=Amortizations, 8=Extras, 10=Salary, 11=Rentals, 12=Dividends, 13=Other
 POST {{baseUrl}}/api/v1/transactions
 Content-Type: application/json
```

- [x] **Step 10: Añadir la entrada al final de `docs/diario.md`**

```markdown

---

## AAAA-MM-DD — Backend: Task 2 — Categoría Extras (Plan 027)

### Fase: Implementación

**Módulo**: backend (Finance)

**Contexto**: los gastos puntuales (obras, muebles, notaría…) necesitan una categoría propia, fuera del total
mensual pero dentro de la capacidad de ahorro. Segunda tarea del plan 027 (spec 013).

**Actividades realizadas:**
- `MainCategory.Extras = 8` y la regla `CountsInMonthlyTotal()` en el dominio.
- Tests de integración de Extras en categorías, alta, subcategorías, agregado por categoría y resumen.
- `GET /categories` estrena fichero de tests propio.
- Documentos `02` y `06` y la colección de peticiones, actualizados.

**Decisiones / Problemas encontrados:**
- Sin migración: la categoría es un `INT` y nace sin subcategorías predefinidas.
- Un test recorre el enum y obliga a clasificar cualquier categoría futura.

**Resultado / Estado:**
- Domain 91, Application 119, Architecture 10 e Integration 296 tests en verde.

**Siguiente paso:**
- [ ] Task 3 — Extras en el frontend (Plan 027).
```

- [x] **Step 11: Verificación completa**

Run: `dotnet test`
Expected: Domain 91, Application 119, Architecture 10 e Integration 296 (290 + 6), en verde. Marca las casillas.

- [x] **Step 12: Commit, push y PR a `develop`**

```bash
git add docs
git commit -m "docs: registrar la categoría Extras en el backend"
git push -u origin feature/027-extras-task2
gh pr create --base develop --title "feat: categoría Extras en el backend (Plan 027, Task 2)"
```

El PR avisa de que **no se debe desplegar sin la Task 3**: el formulario ofrecería Extras y luego la rechazaría.

**Parar aquí hasta que el PR esté revisado y mergeado.**

---

## Task 3: Extras en el frontend

- [x] **Step 1: Crear la rama**

```bash
git checkout develop && git pull && git checkout -b feature/027-extras-task3
```

Comprueba que `MainCategory.cs` ya tiene `Extras = 8`. Si no, la Task 2 no está mergeada: para.

- [x] **Step 2: Escribir los tests**

Crear `src/frontend-web/tests/unit/categoriesByType.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { CATEGORIES_BY_TYPE } from '@/lib/finance/categoriesByType'
import { MAIN_CATEGORIES } from '@/types/enums'

describe('CATEGORIES_BY_TYPE', () => {
  // TypeScript no avisa si falta una categoría en estas listas: desaparecería de filtros y gráficas.
  it('reparte todas las categorías entre gasto e ingreso, sin repetir ninguna', () => {
    const classified = [...CATEGORIES_BY_TYPE.Expense, ...CATEGORIES_BY_TYPE.Income]
    expect([...classified].sort()).toEqual([...MAIN_CATEGORIES].sort())
  })

  it('Extras es una categoría de gasto', () => {
    expect(CATEGORIES_BY_TYPE.Expense).toContain('Extras')
  })
})
```

`src/frontend-web/tests/unit/transactionService.test.ts`:

```diff
@@ -129,4 +129,15 @@ describe('transactionService.list', () => {
   })
 
+  it('mapea idMainCategory numérico 8 → "Extras"', async () => {
+    mockGetWithMeta.mockResolvedValue({
+      data: [makeRawItem({ idMainCategory: 8, type: 1 })],
+      meta: defaultMeta,
+    })
+
+    const result = await transactionService.list({})
+
+    expect(result.items[0].idMainCategory).toBe('Extras')
+  })
+
   it('devuelve el meta de paginación correctamente', async () => {
     const meta = { page: 2, pageSize: 10, totalCount: 35, totalPages: 4 }
```

`src/frontend-web/tests/unit/useMonthlySeries.test.tsx`:

```diff
@@ -24,11 +24,12 @@ describe('useMonthlySeries', () => {
   beforeEach(() => vi.resetAllMocks())
 
-  it('pide monthly una vez por cada categoría del tipo (7 para Expense)', async () => {
+  it('pide monthly una vez por cada categoría del tipo (8 para Expense)', async () => {
     mockMonthly.mockResolvedValue([])
     renderHook(() => useMonthlySeries('Expense', 2026, { enabled: true }), { wrapper: makeWrapper() })
 
-    await waitFor(() => expect(mockMonthly).toHaveBeenCalledTimes(7))
+    await waitFor(() => expect(mockMonthly).toHaveBeenCalledTimes(8))
     expect(mockMonthly).toHaveBeenCalledWith('2023-01-01', '2026-12-31', 'Expense', 'EssentialExpenses')
     expect(mockMonthly).toHaveBeenCalledWith('2023-01-01', '2026-12-31', 'Expense', 'Amortizations')
+    expect(mockMonthly).toHaveBeenCalledWith('2023-01-01', '2026-12-31', 'Expense', 'Extras')
   })
```

`src/frontend-web/tests/unit/transactionSchema.test.ts`:

```diff
@@ -22,4 +22,8 @@ describe('transactionSchema', () => {
   })
 
+  it('acepta un gasto de Extras', () => {
+    expect(transactionSchema.safeParse({ ...valid, idMainCategory: 'Extras' }).success).toBe(true)
+  })
+
   it('falla cuando amount es cero', () => {
     const { success, error } = transactionSchema.safeParse({ ...valid, amount: 0 })
```

- [x] **Step 3: Verificar que fallan**

Run: `npm run test -- categoriesByType transactionService useMonthlySeries transactionSchema`
Expected: 4 FAIL, uno por fichero, y 31 PASS. «reparte todas las categorías…» ya pasa: falla solo si alguien añade
una categoría a `MAIN_CATEGORIES` y se olvida de clasificarla.

- [x] **Step 4: Añadir Extras a las cuatro listas**

Solo `labels.ts` avisa en compilación si falta (es un `Record<MainCategory, string>`). En `categoriesByType.ts` y
`transactionService.ts` el olvido no da error: la categoría desaparece de las gráficas o se muestra como «Otros».

`src/frontend-web/src/types/enums.ts`:

```diff
@@ -7,9 +7,9 @@ export type TransactionType = 'Income' | 'Expense'
 
 // MainCategory (BigSchool.Domain.Enums.MainCategory).
-// 1-7 son de gasto, 10-13 de ingreso (el valor numérico es informativo; viaja el nombre).
+// 1-8 son de gasto, 10-13 de ingreso (el valor numérico es informativo; viaja el nombre).
 // Array + tipo derivado (mismo patrón que CURRENCIES, más abajo) para usarlo en z.enum().
 export const MAIN_CATEGORIES = [
   'EssentialExpenses', 'Investment', 'Savings', 'Donations',
-  'Luxuries', 'Education', 'Amortizations',
+  'Luxuries', 'Education', 'Amortizations', 'Extras',
   'Salary', 'Rentals', 'Dividends', 'Other',
 ] as const
```

`src/frontend-web/src/lib/transactions/labels.ts`:

```diff
@@ -14,4 +14,5 @@ export const MAIN_CATEGORY_LABEL: Record<MainCategory, string> = {
   Education:         'Educación',
   Amortizations:     'Amortizaciones',
+  Extras:            'Extras',
   Salary:            'Nómina',
   Rentals:           'Alquileres',
```

`src/frontend-web/src/lib/finance/categoriesByType.ts`:

```diff
@@ -2,7 +2,7 @@ import type { MainCategory, TransactionType } from '@/types/enums'
 
 // Derivado del rango del enum backend (Domain/Finance/Enums/MainCategory.cs):
-// 1-7 = gasto, 10-13 = ingreso.
+// 1-8 = gasto, 10-13 = ingreso.
 export const CATEGORIES_BY_TYPE: Record<TransactionType, MainCategory[]> = {
-  Expense: ['EssentialExpenses', 'Investment', 'Savings', 'Donations', 'Luxuries', 'Education', 'Amortizations'],
+  Expense: ['EssentialExpenses', 'Investment', 'Savings', 'Donations', 'Luxuries', 'Education', 'Amortizations', 'Extras'],
   Income:  ['Salary', 'Rentals', 'Dividends', 'Other'],
 }
```

`src/frontend-web/src/services/transactionService.ts`:

```diff
@@ -26,4 +26,5 @@ const CATEGORY_MAP: Record<number, MainCategory> = {
   6:  'Education',
   7:  'Amortizations',
+  8:  'Extras',
   10: 'Salary',
   11: 'Rentals',
```

`src/frontend-web/src/hooks/useMonthlySeries.ts` (solo el comentario):

```diff
@@ -20,5 +20,5 @@ export interface UseMonthlySeriesResult {
 
 // Gráfica B: serie mensual apilada por categoría, filtrada solo por Tipo (Gastos/Ingresos).
-// Una llamada a `monthly` por cada MainCategory del tipo (7 gasto / 4 ingreso), sobre la
+// Una llamada a `monthly` por cada MainCategory del tipo (8 gasto / 4 ingreso), sobre la
 // misma ventana de 4 años que la Gráfica A.
 export function useMonthlySeries(
```

- [x] **Step 5: Verificar que pasan y hacer commit**

Run: `npm run typecheck` y `npm run test -- categoriesByType transactionService useMonthlySeries transactionSchema`
Expected: sin errores de tipos y PASS (35 tests).

```bash
git add src/frontend-web
git commit -m "feat: añadir la categoría Extras al frontend"
```

- [x] **Step 6: Actualizar los documentos**

`docs/00-vision.md`:

```diff
@@ -36,5 +36,5 @@ Desarrollo de una aplicación financiera personal como Trabajo de Fin de Máster
 - Gráficas mensuales y filtros por periodo/categoría
 - Balance y evolución temporal
-- Categoría **Extras** para gastos puntuales: no suma en el total mensual, pero sí resta en la capacidad de ahorro *(en diseño)*
+- Categoría **Extras** para gastos puntuales: no suma en el total mensual, pero sí resta en la capacidad de ahorro
 - **Importación** desde Excel (`.xlsx`) y `.csv` con un wizard: confirmar hojas y columnas, emparejar subcategorías y revisar antes de guardar *(en diseño)*
 - **Exportación** a Excel, con fórmulas y gráficas, y a `.csv`, con historial de descargas *(en diseño)*
```

`docs/06-import-export.md` §12:

```diff
@@ -383,5 +383,5 @@ Los libros contienen datos económicos personales.
 | Spec | Contenido | Depende de |
 |---|---|---|
-| **013** | Categoría Extras (backend y frontend) | — |
+| **013** | Categoría Extras (backend y frontend) ✅ Plan 027 | — |
 | **014** | Base común: almacén, estados del proceso y elección de la estrategia por formato (§9) | — |
 | **015** | Exportación completa: CSV primero, después `.xlsx` con fórmulas y gráficas | 013, 014 |
```

- [x] **Step 7: Añadir la entrada al final de `docs/diario.md`**

```markdown

---

## AAAA-MM-DD — Frontend-Web: Task 3 — Categoría Extras (Plan 027)

### Fase: Implementación

**Módulo**: frontend-web (área privada)

**Contexto**: tercera y última tarea del plan 027 (spec 013). El backend ya admitía Extras; faltaba en la app.

**Actividades realizadas:**
- Extras en las cuatro listas de categorías: enum, etiquetas, categorías por tipo y mapeo del listado.
- Test nuevo `categoriesByType.test.ts`: toda categoría debe estar clasificada como gasto o ingreso.
- `docs/00-vision.md` y `docs/06-import-export.md`, actualizados.

**Decisiones / Problemas encontrados:**
- El formulario, los filtros y las gráficas no cambian: leen esas listas.
- El total mensual no se muestra todavía en la app; lo estrenará la exportación (spec 015).

**Resultado / Estado:**
- `typecheck` limpio, 307 tests unitarios y 11 E2E en verde.

**Plan 027 completo: 3/3 tareas.**

**Siguiente paso:**
- [ ] Spec 014 — Base común de importación y exportación.
```

- [x] **Step 8: Verificación completa**

Run: `npm run typecheck`, `npm run test` y `npm run test:e2e`
Expected: sin errores de tipos, 307 unitarios (303 + 4) y E2E en verde. Marca las casillas.

- [x] **Step 9: Commit, push y PR a `develop`**

```bash
git add docs
git commit -m "docs: cerrar el plan 027 de la categoría Extras"
git push -u origin feature/027-extras-task3
gh pr create --base develop --title "feat: categoría Extras en el frontend (Plan 027, Task 3)"
```

**Comprobación manual para el PR**
1. Nueva transacción → Gasto → Extras: no aparece el campo Subcategoría y se guarda.
2. En el listado se ve «Extras», no «Otros».
3. Editar solo su importe: sigue en Extras.
4. Dashboard: el gasto suma en «Gastos (mes)» y baja la tasa de ahorro.
5. Subcategorías → Gastos → Extras: crear una y usarla en una transacción.
6. Gráficas de gastos: Extras aparece en las dos.
