# Frontend-Web: gestión de subcategorías — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development`
> (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea a tarea. Los pasos
> usan checkbox (`- [ ]`) para seguimiento. **Gate del repo**: 1 tarea = 1 rama
> `feature/026-subcategorias-taskN` (desde `develop`) = 1 PR = revisión humana = merge → next
> (skill `feature-branch-workflow`).

**Goal:** Añadir la pantalla `/subcategories` para listar, crear y borrar subcategorías.

**Architecture:** Next.js App Router + TanStack Query, con las capas habituales del módulo:
`types/` → `services/` → `hooks/` → página. Alta y borrado invalidan la caché `['categories']`, que
comparten Gastos/Ingresos y el formulario de transacciones. El backend no cambia.

**Tech Stack:** TypeScript strict, TanStack Query v5, react-hook-form + Zod, shadcn/ui (Base UI),
Tailwind v4, Vitest + React Testing Library.

**Spec de referencia:** `docs/superpowers/specs/012-2026-12-28-frontend-web-subcategorias-design.md`.

---

## Decisiones cerradas con el usuario (no reabrir al ejecutar)

- **Alta en modal centrado**, no en una página propia.
- **Listado**: pestañas Gastos / Ingresos y, dentro, una tabla plana con filtro por categoría.
- **Las por defecto** llevan la etiqueta "Por defecto" y no tienen papelera.
- **Borrar una subcategoría en uso está permitido**: solo se avisa en la confirmación.
- **Unicidad por categoría principal**, como en el backend. El 409 se muestra debajo de Nombre.

## Convenciones

- Comandos con `cwd = src/frontend-web`; los de `git`, desde la raíz del repo.
- Antes de cada tarea, comprobar que `npm run typecheck` y `npm run test` pasan en `develop`.
- `npm run lint` no se usa: el proyecto no tiene ESLint instalado.
- `npm run test:e2e` necesita Docker en marcha: levanta frontend, backend y la BD `bigschool_e2e`.
- En los bloques `diff`, las líneas con `-` se quitan y las que llevan `+` se añaden.
- El desarrollador es principiante en frontend: explicar el porqué de cada paso (AGENTS.md del módulo).
- El código de este plan se probó en una copia del proyecto: `typecheck` limpio y 299 tests en verde.

## Estructura de ficheros

| Fichero (en `src/frontend-web/`) | Tarea | Responsabilidad |
|---|---|---|
| `src/services/categoryService.ts` (crear) | 1, 2 | Llamadas a `/categories` |
| `src/lib/queryKeys.ts` (mod) | 1 | `categoryKeys` |
| `src/hooks/useCategories.ts` (mod) | 1 | Usa el servicio y `categoryKeys` |
| `src/hooks/useSubCategoryMutations.ts` (crear) | 1, 2 | Borrado y alta + invalidación |
| `src/lib/finance/subCategoryRows.ts` (crear) | 1 | Árbol de categorías → filas de la tabla |
| `src/components/subcategories/delete-subcategory-modal.tsx` (crear) | 1 | Confirmación de borrado |
| `src/app/(private)/subcategories/page.tsx` (crear) | 1, 2 | Pantalla |
| `src/components/auth/profile-dropdown.tsx` (mod) | 1 | Opción de menú |
| `src/types/enums.ts`, `src/lib/schemas/transaction.ts` (mod) | 2 | `MAIN_CATEGORIES` única |
| `src/types/categories.ts` (mod) | 2 | Tipos del POST |
| `src/lib/schemas/subCategory.ts` (crear) | 2 | Validación del formulario |
| `src/components/subcategories/create-subcategory-modal.tsx` (crear) | 2 | Formulario de alta |

---

## Task 1: Menú, listado y borrado

- [x] **Step 1: Crear la rama**

```bash
git checkout develop && git pull && git checkout -b feature/026-subcategorias-task1
```

### 1A. Servicio y caché

- [x] **Step 2: Escribir el test del servicio**

`src/frontend-web/tests/unit/categoryService.test.ts`:

```ts
import { vi, describe, it, expect, beforeEach } from 'vitest'

const mockGet = vi.fn()
const mockDelete = vi.fn()
vi.mock('@/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}))

import { categoryService } from '@/services/categoryService'

describe('categoryService', () => {
  beforeEach(() => vi.resetAllMocks())

  it('list → GET /categories', async () => {
    mockGet.mockResolvedValue([])
    await expect(categoryService.list()).resolves.toEqual([])
    expect(mockGet).toHaveBeenCalledWith('/categories')
  })

  it('removeSub → DELETE /categories/sub/{id}', async () => {
    mockDelete.mockResolvedValue(null)
    await categoryService.removeSub(31)
    expect(mockDelete).toHaveBeenCalledWith('/categories/sub/31')
  })
})
```

- [x] **Step 3: Verificar que falla**

Run: `npm run test -- categoryService`
Expected: FAIL, no se resuelve `@/services/categoryService`.

- [x] **Step 4: Crear el servicio y conectar `useCategories`**

`src/frontend-web/src/services/categoryService.ts`:

```ts
import { api } from '@/lib/api'
import type { Category } from '@/types/categories'

export const categoryService = {

  // GET /categories → CategoryDto[] (globales + las del usuario, sin paginar)
  async list(): Promise<Category[]> {
    return api.get<Category[]>('/categories')
  },

  // DELETE /categories/sub/{id} → borrado lógico. 404 si no existe, es por defecto o es de otro usuario.
  async removeSub(id: number): Promise<void> {
    await api.delete<null>(`/categories/sub/${id}`)
  },
}
```

`src/frontend-web/src/lib/queryKeys.ts`:

```diff
@@ -30,2 +30,6 @@ export const valuationKeys = {
   series: (companyId: number, period: ValuationPeriod) => ['valuation-series', companyId, period] as const,
 }
+
+export const categoryKeys = {
+  all: ['categories'] as const,
+}
```

`src/frontend-web/src/hooks/useCategories.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { categoryService } from '@/services/categoryService'
import { categoryKeys } from '@/lib/queryKeys'

export function useCategories() {
  return useQuery({
    queryKey: categoryKeys.all,
    queryFn: () => categoryService.list(),
    // Las categorías cambian muy poco: se cachean 10 min antes de considerarse stale.
    // Equivale a un objeto IMemoryCache con expiración absoluta en C#.
    // Al crear o borrar una subcategoría se invalida a mano (useSubCategoryMutations).
    staleTime: 10 * 60 * 1000,
  })
}
```

- [x] **Step 5: Verificar que pasa**

Run: `npm run test -- categoryService expensesPage`
Expected: PASS.

- [x] **Step 6: Commit**

```bash
git add src/frontend-web
git commit -m "refactor: extraer categoryService y categoryKeys"
```

### 1B. Filas de la tabla

- [x] **Step 7: Escribir el test**

`src/frontend-web/tests/unit/subCategoryRows.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { ALL_CATEGORIES, toSubCategoryRows } from '@/lib/finance/subCategoryRows'
import type { Category } from '@/types/categories'

const categories: Category[] = [
  {
    idMainCategory: 1, name: 'EssentialExpenses',
    subCategories: [{ idSubCategory: 1, name: 'Supermercado', isDefault: true }],
  },
  {
    idMainCategory: 5, name: 'Luxuries',
    subCategories: [
      { idSubCategory: 30, name: 'Cine', isDefault: false },
      { idSubCategory: 12, name: 'Ocio', isDefault: true },
      { idSubCategory: 31, name: 'Teatro', isDefault: false },
    ],
  },
  {
    idMainCategory: 10, name: 'Salary',
    subCategories: [{ idSubCategory: 22, name: 'Empresa principal', isDefault: true }],
  },
]

const names = (...args: Parameters<typeof toSubCategoryRows>) =>
  toSubCategoryRows(...args).map((r) => r.name)

describe('toSubCategoryRows', () => {
  it('pone primero las del usuario y conserva el orden del backend en cada grupo', () => {
    expect(names(categories, 'Expense', ALL_CATEGORIES)).toEqual(['Cine', 'Teatro', 'Supermercado', 'Ocio'])
  })

  it('separa gastos de ingresos', () => {
    expect(names(categories, 'Income', ALL_CATEGORIES)).toEqual(['Empresa principal'])
  })

  it('filtra por categoría principal', () => {
    expect(names(categories, 'Expense', 'EssentialExpenses')).toEqual(['Supermercado'])
  })

  it('cada fila lleva su categoría principal', () => {
    expect(toSubCategoryRows(categories, 'Income', 'Salary')).toEqual([
      { idSubCategory: 22, name: 'Empresa principal', isDefault: true, mainCategory: 'Salary' },
    ])
  })
})
```

- [x] **Step 8: Verificar que falla**

Run: `npm run test -- subCategoryRows`
Expected: FAIL, no se resuelve `@/lib/finance/subCategoryRows`.

- [x] **Step 9: Implementar la función**

`src/frontend-web/src/lib/finance/subCategoryRows.ts`:

```ts
import { CATEGORIES_BY_TYPE } from '@/lib/finance/categoriesByType'
import type { Category } from '@/types/categories'
import type { MainCategory, TransactionType } from '@/types/enums'

export const ALL_CATEGORIES = 'all'
export type CategoryFilter = MainCategory | typeof ALL_CATEGORIES

export interface SubCategoryRow {
  idSubCategory: number
  name: string
  isDefault: boolean
  mainCategory: MainCategory
}

// Aplana el árbol Category → SubCategory[] a filas de tabla (un SelectMany de LINQ).
// Las del usuario van primero. sort() es estable en JS, como OrderBy en LINQ: dentro de
// cada grupo se conserva el orden del backend (categoría principal y nombre).
export function toSubCategoryRows(
  categories: Category[],
  type: TransactionType,
  filter: CategoryFilter,
): SubCategoryRow[] {
  return categories
    .flatMap((c) =>
      c.subCategories.map((s) => ({ ...s, mainCategory: c.name as MainCategory })),
    )
    .filter((r) => CATEGORIES_BY_TYPE[type].includes(r.mainCategory))
    .filter((r) => filter === ALL_CATEGORIES || r.mainCategory === filter)
    .sort((a, b) => Number(a.isDefault) - Number(b.isDefault))
}
```

- [x] **Step 10: Verificar que pasa y hacer commit**

Run: `npm run test -- subCategoryRows`
Expected: PASS (4 tests).

```bash
git add src/frontend-web
git commit -m "feat: aplanar y filtrar subcategorías para el listado"
```

### 1C. Mutación de borrado

- [x] **Step 11: Escribir el test**

`src/frontend-web/tests/unit/useSubCategoryMutations.test.tsx`:

```tsx
import { renderHook, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ApiError } from '@/lib/apiClient'

const mockRemoveSub = vi.fn()

vi.mock('@/services/categoryService', () => ({
  categoryService: {
    removeSub: (...args: unknown[]) => mockRemoveSub(...args),
  },
}))

import { useDeleteSubCategory } from '@/hooks/useSubCategoryMutations'

function setup() {
  const qc = new QueryClient()
  const invalidateSpy = vi.spyOn(qc, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
  return { invalidateSpy, wrapper }
}

describe('useDeleteSubCategory', () => {
  beforeEach(() => vi.resetAllMocks())

  it('borra por id e invalida las categorías', async () => {
    mockRemoveSub.mockResolvedValue(undefined)
    const { invalidateSpy, wrapper } = setup()
    const { result } = renderHook(() => useDeleteSubCategory(), { wrapper })

    result.current.mutate(31)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockRemoveSub).toHaveBeenCalledWith(31)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['categories'] })
  })

  it('con 404 también invalida: el listado está desfasado', async () => {
    mockRemoveSub.mockRejectedValue(new ApiError('NOT_FOUND', 'No existe', undefined, 404))
    const { invalidateSpy, wrapper } = setup()
    const { result } = renderHook(() => useDeleteSubCategory(), { wrapper })

    result.current.mutate(31)

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['categories'] })
  })

  it('con otro error no invalida', async () => {
    mockRemoveSub.mockRejectedValue(new ApiError('NETWORK_ERROR', 'Error de red'))
    const { invalidateSpy, wrapper } = setup()
    const { result } = renderHook(() => useDeleteSubCategory(), { wrapper })

    result.current.mutate(31)

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(invalidateSpy).not.toHaveBeenCalled()
  })
})
```

- [x] **Step 12: Verificar que falla**

Run: `npm run test -- useSubCategoryMutations`
Expected: FAIL, no se resuelve `@/hooks/useSubCategoryMutations`.

- [x] **Step 13: Implementar el hook**

`src/frontend-web/src/hooks/useSubCategoryMutations.ts`:

```ts
'use client'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { categoryService } from '@/services/categoryService'
import { ApiError } from '@/lib/apiClient'
import { categoryKeys } from '@/lib/queryKeys'

// Invalidar categoryKeys.all refresca el listado y también los selects del formulario de
// transacciones, que leen la misma entrada de caché (useCategories).

export function useDeleteSubCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => categoryService.removeSub(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: categoryKeys.all })
    },
    onError: (e) => {
      // 404: ya no existe (p. ej. se borró en otra pestaña) → el listado está desfasado.
      if (e instanceof ApiError && e.status === 404) {
        qc.invalidateQueries({ queryKey: categoryKeys.all })
      }
    },
  })
}
```

- [x] **Step 14: Verificar que pasa y hacer commit**

Run: `npm run test -- useSubCategoryMutations`
Expected: PASS (3 tests).

```bash
git add src/frontend-web
git commit -m "feat: añadir mutación de borrado de subcategorías"
```

### 1D. Pantalla y modal de borrado

- [x] **Step 15: Escribir el test de la página**

`src/frontend-web/tests/unit/subCategoriesPage.test.tsx`:

```tsx
import { render, screen, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { ApiError } from '@/lib/apiClient'

const mockUseCategories = vi.fn()
vi.mock('@/hooks/useCategories', () => ({
  useCategories: () => mockUseCategories(),
}))

const mockDelete = vi.fn()
vi.mock('@/hooks/useSubCategoryMutations', () => ({
  useDeleteSubCategory: () => ({ mutate: mockDelete, isPending: false }),
}))

const mockToastError = vi.fn()
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: (...args: unknown[]) => mockToastError(...args) },
}))

import SubCategoriesPage from '@/app/(private)/subcategories/page'

const categories = [
  {
    idMainCategory: 1, name: 'EssentialExpenses',
    subCategories: [{ idSubCategory: 1, name: 'Supermercado', isDefault: true }],
  },
  {
    idMainCategory: 5, name: 'Luxuries',
    subCategories: [{ idSubCategory: 30, name: 'Cine', isDefault: false }],
  },
  {
    idMainCategory: 10, name: 'Salary',
    subCategories: [{ idSubCategory: 22, name: 'Empresa principal', isDefault: true }],
  },
]

async function filterBy(label: string) {
  const user = userEvent.setup()
  await user.click(screen.getByTestId('select-category-filter'))
  await user.click(await screen.findByRole('option', { name: label }))
}

describe('SubCategoriesPage — listado', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockUseCategories.mockReturnValue({ data: categories, isLoading: false, isError: false })
  })

  it('muestra carga y error', () => {
    mockUseCategories.mockReturnValue({ data: undefined, isLoading: true, isError: false })
    const { rerender } = render(<SubCategoriesPage />)
    expect(screen.getByTestId('loading-state')).toBeTruthy()

    mockUseCategories.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    rerender(<SubCategoriesPage />)
    expect(screen.getByTestId('error-state')).toBeTruthy()
    expect(screen.queryByTestId('empty-state')).toBeNull()
  })

  it('solo las del usuario tienen papelera; las por defecto llevan etiqueta', () => {
    render(<SubCategoriesPage />)
    const [own, byDefault] = screen.getAllByTestId('subcategory-row')

    expect(within(own).getByText('Cine')).toBeTruthy()
    expect(within(own).getByRole('button', { name: 'Eliminar Cine' })).toBeTruthy()
    expect(within(own).queryByText('Por defecto')).toBeNull()

    expect(within(byDefault).getByText('Supermercado')).toBeTruthy()
    expect(within(byDefault).getByText('Por defecto')).toBeTruthy()
    expect(within(byDefault).queryByRole('button')).toBeNull()
  })

  it('filtra por categoría y muestra el estado vacío si no hay resultados', async () => {
    render(<SubCategoriesPage />)

    await filterBy('Ocio y lujo')
    expect(screen.getAllByTestId('subcategory-row')).toHaveLength(1)
    expect(screen.getByText('Cine')).toBeTruthy()

    await filterBy('Educación')
    expect(screen.getByTestId('empty-state')).toBeTruthy()
  })

  it('al cambiar de pestaña muestra los ingresos y reinicia el filtro', async () => {
    render(<SubCategoriesPage />)
    await filterBy('Ocio y lujo')

    fireEvent.click(screen.getByTestId('tab-income'))

    expect(screen.getByText('Empresa principal')).toBeTruthy()
    expect(screen.queryByText('Cine')).toBeNull()
    expect(screen.getByTestId('select-category-filter')).toHaveTextContent('Todas las categorías')
  })
})

describe('SubCategoriesPage — borrado', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockUseCategories.mockReturnValue({ data: categories, isLoading: false, isError: false })
  })

  it('pide confirmación, avisa del efecto en las transacciones y borra', () => {
    render(<SubCategoriesPage />)
    fireEvent.click(screen.getByTestId('btn-delete-subcategory'))

    expect(screen.getByText(/dejarán de mostrar esta subcategoría/)).toBeTruthy()
    expect(mockDelete).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('btn-confirm-delete-subcategory'))
    expect(mockDelete).toHaveBeenCalledWith(30, expect.anything())
  })

  it('cancelar cierra el modal sin borrar', () => {
    render(<SubCategoriesPage />)
    fireEvent.click(screen.getByTestId('btn-delete-subcategory'))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(mockDelete).not.toHaveBeenCalled()
    expect(screen.queryByText('Eliminar subcategoría')).toBeNull()
  })

  it('con 404 avisa de que ya no existe y cierra el modal', () => {
    mockDelete.mockImplementation((_id, { onError }) =>
      onError(new ApiError('NOT_FOUND', 'SubCategory 30 not found', undefined, 404)))
    render(<SubCategoriesPage />)
    fireEvent.click(screen.getByTestId('btn-delete-subcategory'))
    fireEvent.click(screen.getByTestId('btn-confirm-delete-subcategory'))

    expect(mockToastError).toHaveBeenCalledWith('La subcategoría ya no existe')
    expect(screen.queryByText('Eliminar subcategoría')).toBeNull()
  })
})
```

- [x] **Step 16: Verificar que falla**

Run: `npm run test -- subCategoriesPage`
Expected: FAIL, no se resuelve `@/app/(private)/subcategories/page`.

- [x] **Step 17: Crear el modal de borrado**

`src/frontend-web/src/components/subcategories/delete-subcategory-modal.tsx`:

```tsx
'use client'

import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { useDeleteSubCategory } from '@/hooks/useSubCategoryMutations'
import { ApiError } from '@/lib/apiClient'
import type { SubCategoryRow } from '@/lib/finance/subCategoryRows'

function deleteErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    return e.status === 404 ? 'La subcategoría ya no existe' : e.message
  }
  return 'Error al eliminar la subcategoría'
}

export function DeleteSubCategoryModal({
  subCategory, onClose,
}: { subCategory: SubCategoryRow; onClose: () => void }) {
  const deleteMutation = useDeleteSubCategory()

  function handleDelete() {
    deleteMutation.mutate(subCategory.idSubCategory, {
      onSuccess: () => {
        toast.success('Subcategoría eliminada')
        onClose()
      },
      onError: (e) => {
        toast.error(deleteErrorMessage(e))
        // Con 404 no hay nada que reintentar: se cierra y el hook ya recarga el listado.
        if (e instanceof ApiError && e.status === 404) onClose()
      },
    })
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="p-6 sm:max-w-sm">
        <DialogHeader className="mb-2">
          <DialogTitle>Eliminar subcategoría</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          ¿Eliminar <span className="font-medium break-words text-foreground">{subCategory.name}</span>?
          Las transacciones que la usan se conservan, pero dejarán de mostrar esta subcategoría.
        </p>
        <div className="mt-4 flex gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}
            disabled={deleteMutation.isPending}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" className="flex-1" onClick={handleDelete}
            disabled={deleteMutation.isPending} data-testid="btn-confirm-delete-subcategory">
            {deleteMutation.isPending ? 'Eliminando…' : 'Sí, eliminar'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
```

- [x] **Step 18: Crear la página**

`src/frontend-web/src/app/(private)/subcategories/page.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { Tags, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DeleteSubCategoryModal } from '@/components/subcategories/delete-subcategory-modal'
import { useCategories } from '@/hooks/useCategories'
import { CATEGORIES_BY_TYPE } from '@/lib/finance/categoriesByType'
import {
  ALL_CATEGORIES, toSubCategoryRows, type CategoryFilter, type SubCategoryRow,
} from '@/lib/finance/subCategoryRows'
import { MAIN_CATEGORY_LABEL } from '@/lib/transactions/labels'
import type { TransactionType } from '@/types/enums'

export default function SubCategoriesPage() {
  const [type, setType] = useState<TransactionType>('Expense')
  const [filter, setFilter] = useState<CategoryFilter>(ALL_CATEGORIES)
  const [deleting, setDeleting] = useState<SubCategoryRow | null>(null)
  const { data: categories, isLoading, isError } = useCategories()

  const rows = toSubCategoryRows(categories ?? [], type, filter)

  // Cada pestaña tiene sus propias categorías principales: el filtro anterior no aplica.
  function changeType(next: TransactionType) {
    setType(next)
    setFilter(ALL_CATEGORIES)
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:px-8">

      {/* Cabecera */}
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="font-heading text-2xl font-semibold">Subcategorías</h1>
      </div>

      <Tabs value={type} onValueChange={(v) => changeType(v as TransactionType)}>
        <TabsList className="mb-6">
          <TabsTrigger value="Expense" data-testid="tab-expense">Gastos</TabsTrigger>
          <TabsTrigger value="Income" data-testid="tab-income">Ingresos</TabsTrigger>
        </TabsList>

        <TabsContent key={type} value={type}>

          {/* Filtro por categoría principal */}
          <div className="mb-4 w-full sm:w-64">
            <Select value={filter} onValueChange={(v) => setFilter(v as CategoryFilter)} modal={false}>
              <SelectTrigger className="w-full" aria-label="Filtrar por categoría" data-testid="select-category-filter">
                <SelectValue>
                  {(v: CategoryFilter) => (v === ALL_CATEGORIES ? 'Todas las categorías' : MAIN_CATEGORY_LABEL[v])}
                </SelectValue>
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectItem value={ALL_CATEGORIES}>Todas las categorías</SelectItem>
                {CATEGORIES_BY_TYPE[type].map((c) => (
                  <SelectItem key={c} value={c}>{MAIN_CATEGORY_LABEL[c]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Cargando */}
          {isLoading && (
            <div className="flex flex-col gap-2" data-testid="loading-state">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-11 rounded-lg" />
              ))}
            </div>
          )}

          {/* Error */}
          {isError && (
            <div
              className="rounded-lg border border-border bg-card py-10 text-center text-sm text-destructive"
              data-testid="error-state"
            >
              Error al cargar las subcategorías. Inténtalo de nuevo.
            </div>
          )}

          {/* Vacío */}
          {!isLoading && !isError && rows.length === 0 && (
            <div
              className="rounded-lg border border-border bg-card py-12 text-center"
              data-testid="empty-state"
            >
              <Tags className="mx-auto mb-3 h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">No hay subcategorías que mostrar.</p>
            </div>
          )}

          {/* Datos */}
          {!isLoading && !isError && rows.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4">Nombre</TableHead>
                    <TableHead>Categoría</TableHead>
                    <TableHead className="w-12"><span className="sr-only">Acciones</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.idSubCategory} data-testid="subcategory-row">
                      {/* Un nombre admite 100 caracteres: se permite partir línea en móvil. */}
                      <TableCell className="px-4 whitespace-normal">
                        <span className="mr-2 font-medium break-words">{row.name}</span>
                        {row.isDefault && <Badge variant="secondary">Por defecto</Badge>}
                      </TableCell>
                      <TableCell className="whitespace-normal text-muted-foreground">
                        {MAIN_CATEGORY_LABEL[row.mainCategory]}
                      </TableCell>
                      <TableCell className="text-right">
                        {!row.isDefault && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleting(row)}
                            aria-label={`Eliminar ${row.name}`}
                            data-testid="btn-delete-subcategory"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

        </TabsContent>
      </Tabs>

      {/* Modal de borrado — montado condicionalmente */}
      {deleting && (
        <DeleteSubCategoryModal subCategory={deleting} onClose={() => setDeleting(null)} />
      )}

    </div>
  )
}
```

- [x] **Step 19: Verificar que pasa y hacer commit**

Run: `npm run test -- subCategoriesPage`
Expected: PASS (7 tests).

```bash
git add src/frontend-web
git commit -m "feat: añadir pantalla de subcategorías con borrado"
```

### 1E. Opción de menú

- [x] **Step 20: Añadir el test**

`src/frontend-web/tests/unit/profileDropdown.test.tsx`:

```diff
@@ -55,4 +55,13 @@ describe('ProfileDropdown', () => {
   })
 
+  it('navega a /subcategories y la opción va justo debajo de "Editar perfil"', () => {
+    render(<ProfileDropdown />)
+    fireEvent.click(screen.getByRole('button', { name: /alberto/i }))
+    const items = screen.getAllByRole('menuitem').map((i) => i.textContent?.trim())
+    expect(items.slice(0, 2)).toEqual(['Editar perfil', 'Subcategorías'])
+    fireEvent.click(screen.getByText('Subcategorías'))
+    expect(mockPush).toHaveBeenCalledWith('/subcategories')
+  })
+
   it('navega a /contacts al hacer clic en "Contacto"', () => {
     render(<ProfileDropdown />)
```

- [x] **Step 21: Verificar que falla**

Run: `npm run test -- profileDropdown`
Expected: FAIL, la segunda opción es "Contacto" en lugar de "Subcategorías".

- [x] **Step 22: Añadir la opción**

`src/frontend-web/src/components/auth/profile-dropdown.tsx`:

```diff
@@ -2,5 +2,5 @@
 
 import { useRouter } from 'next/navigation'
-import { LogOut, Mail, MessageSquare, UserPen } from 'lucide-react'
+import { LogOut, Mail, MessageSquare, Tags, UserPen } from 'lucide-react'
 import { Avatar, AvatarFallback } from '@/components/ui/avatar'
 import {
@@ -71,4 +71,9 @@ export function ProfileDropdown() {
         </DropdownMenuItem>
 
+        <DropdownMenuItem onClick={() => router.push('/subcategories')}>
+          <Tags className="mr-2 h-4 w-4" aria-hidden="true" />
+          Subcategorías
+        </DropdownMenuItem>
+
         <DropdownMenuItem onClick={() => router.push('/contacts')}>
           <MessageSquare className="mr-2 h-4 w-4" aria-hidden="true" />
```

- [x] **Step 23: Verificar que pasa y hacer commit**

Run: `npm run test -- profileDropdown`
Expected: PASS.

```bash
git add src/frontend-web
git commit -m "feat: enlazar subcategorías desde el menú de usuario"
```

### 1F. Documentación y cierre

- [x] **Step 24: Corregir `docs/02-backend-design.md`** (tabla "Categories" de la API)

```diff
-| POST | /api/v1/categories/sub | Crear subcategoría personalizada — EF Core | ⬜ Plan futuro |
-| DELETE | /api/v1/categories/sub/{id} | Borrado lógico de subcategoría — EF Core | ⬜ Plan futuro |
+| POST | /api/v1/categories/sub | Crear subcategoría personalizada — EF Core | ✅ Plan 022 |
+| DELETE | /api/v1/categories/sub/{id} | Borrado lógico de subcategoría — EF Core | ✅ Plan 022 |
```

- [x] **Step 25: Añadir la entrada de la tarea al final de `docs/diario.md`**, con el mismo formato
  que las anteriores: Fase, Módulo, Contexto, Actividades, Decisiones, Resultado y Siguiente paso.

- [x] **Step 26: Verificación completa**

Run: `npm run typecheck`, `npm run test` y `npm run test:e2e`
Expected: sin errores de tipos, 292 tests unitarios en verde (275 previos + 17) y E2E en verde.

- [x] **Step 27: Commit, push y PR a `develop`**

```bash
git add docs
git commit -m "docs: registrar la pantalla de subcategorías"
git push -u origin feature/026-subcategorias-task1
gh pr create --base develop --title "feat: listado y borrado de subcategorías (Plan 026, Task 1)"
```

**Comprobación manual para el PR**: menú → Subcategorías; cambiar de pestaña y filtrar; las por
defecto no tienen papelera. Crear una subcategoría propia por Swagger (`POST /categories/sub`) y
borrarla desde la pantalla. Revisar también en ancho de móvil.

**Parar aquí hasta que el PR esté revisado y mergeado.**

---

## Task 2: Alta de subcategoría

- [ ] **Step 1: Crear la rama**

```bash
git checkout develop && git pull && git checkout -b feature/026-subcategorias-task2
```

### 2A. Lista única de categorías

La lista de categorías existe dos veces y el esquema nuevo sería la tercera. Se deja una sola, con el
patrón de `CURRENCIES`: array `as const` y tipo derivado. Es un refactor sin cambio de comportamiento,
cubierto por `transactionSchema.test.ts`.

- [ ] **Step 2: Unificar en `MAIN_CATEGORIES`**

`src/frontend-web/src/types/enums.ts`:

```diff
@@ -8,16 +8,11 @@ export type TransactionType = 'Income' | 'Expense'
 // MainCategory (BigSchool.Domain.Enums.MainCategory).
 // 1-7 son de gasto, 10-13 de ingreso (el valor numérico es informativo; viaja el nombre).
-export type MainCategory =
-  | 'EssentialExpenses'
-  | 'Investment'
-  | 'Savings'
-  | 'Donations'
-  | 'Luxuries'
-  | 'Education'
-  | 'Amortizations'
-  | 'Salary'
-  | 'Rentals'
-  | 'Dividends'
-  | 'Other'
+// Array + tipo derivado (mismo patrón que CURRENCIES, más abajo) para usarlo en z.enum().
+export const MAIN_CATEGORIES = [
+  'EssentialExpenses', 'Investment', 'Savings', 'Donations',
+  'Luxuries', 'Education', 'Amortizations',
+  'Salary', 'Rentals', 'Dividends', 'Other',
+] as const
+export type MainCategory = (typeof MAIN_CATEGORIES)[number]
 
 // Currency (BigSchool.Domain.SharedKernel.Enums.Currency). El nombre = código ISO 4217 alpha-3.
```

`src/frontend-web/src/lib/schemas/transaction.ts`:

```diff
@@ -1,12 +1,8 @@
 import { z } from 'zod'
+import { MAIN_CATEGORIES } from '@/types/enums'
 
 // Arrays de literales para reutilizarlos tanto en el schema como en el tipo.
 // Equivale a enum C# pero como constante de TypeScript.
 const TRANSACTION_TYPES     = ['Income', 'Expense']     as const
-const MAIN_CATEGORIES       = [
-  'EssentialExpenses', 'Investment', 'Savings', 'Donations',
-  'Luxuries', 'Education', 'Amortizations',
-  'Salary', 'Rentals', 'Dividends', 'Other',
-] as const
 const CURRENCIES            = ['EUR', 'USD', 'GBP', 'CHF', 'JPY'] as const
```

- [ ] **Step 3: Verificar y hacer commit**

Run: `npm run typecheck` y `npm run test -- transactionSchema`
Expected: PASS.

```bash
git add src/frontend-web
git commit -m "refactor: unificar la lista de categorías principales"
```

### 2B. Servicio y mutación

- [ ] **Step 4: Ampliar los tests**

`src/frontend-web/tests/unit/categoryService.test.ts`:

```diff
@@ -2,8 +2,10 @@ import { vi, describe, it, expect, beforeEach } from 'vitest'
 
 const mockGet = vi.fn()
+const mockPost = vi.fn()
 const mockDelete = vi.fn()
 vi.mock('@/lib/api', () => ({
   api: {
     get: (...args: unknown[]) => mockGet(...args),
+    post: (...args: unknown[]) => mockPost(...args),
     delete: (...args: unknown[]) => mockDelete(...args),
   },
@@ -21,4 +23,11 @@ describe('categoryService', () => {
   })
 
+  it('createSub → POST /categories/sub con mainCategory y name', async () => {
+    const created = { idSubCategory: 31, idMainCategory: 5, mainCategory: 'Luxuries', name: 'Cine' }
+    mockPost.mockResolvedValue(created)
+    await expect(categoryService.createSub({ mainCategory: 'Luxuries', name: 'Cine' })).resolves.toEqual(created)
+    expect(mockPost).toHaveBeenCalledWith('/categories/sub', { mainCategory: 'Luxuries', name: 'Cine' })
+  })
+
   it('removeSub → DELETE /categories/sub/{id}', async () => {
     mockDelete.mockResolvedValue(null)
```

`src/frontend-web/tests/unit/useSubCategoryMutations.test.tsx`:

```diff
@@ -5,13 +5,15 @@ import type { ReactNode } from 'react'
 import { ApiError } from '@/lib/apiClient'
 
+const mockCreateSub = vi.fn()
 const mockRemoveSub = vi.fn()
 
 vi.mock('@/services/categoryService', () => ({
   categoryService: {
+    createSub: (...args: unknown[]) => mockCreateSub(...args),
     removeSub: (...args: unknown[]) => mockRemoveSub(...args),
   },
 }))
 
-import { useDeleteSubCategory } from '@/hooks/useSubCategoryMutations'
+import { useCreateSubCategory, useDeleteSubCategory } from '@/hooks/useSubCategoryMutations'
 
 function setup() {
@@ -24,4 +26,20 @@ function setup() {
 }
 
+describe('useCreateSubCategory', () => {
+  beforeEach(() => vi.resetAllMocks())
+
+  it('crea e invalida las categorías', async () => {
+    mockCreateSub.mockResolvedValue({ idSubCategory: 31, idMainCategory: 5, mainCategory: 'Luxuries', name: 'Cine' })
+    const { invalidateSpy, wrapper } = setup()
+    const { result } = renderHook(() => useCreateSubCategory(), { wrapper })
+
+    result.current.mutate({ mainCategory: 'Luxuries', name: 'Cine' })
+
+    await waitFor(() => expect(result.current.isSuccess).toBe(true))
+    expect(mockCreateSub).toHaveBeenCalledWith({ mainCategory: 'Luxuries', name: 'Cine' })
+    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['categories'] })
+  })
+})
+
 describe('useDeleteSubCategory', () => {
   beforeEach(() => vi.resetAllMocks())
```

- [ ] **Step 5: Verificar que fallan**

Run: `npm run test -- categoryService useSubCategoryMutations`
Expected: FAIL, `createSub` y `useCreateSubCategory` no existen.

- [ ] **Step 6: Implementar tipos, servicio y hook**

`src/frontend-web/src/types/categories.ts`:

```diff
@@ -6,4 +6,6 @@
 // Para el form usamos category.name (string) como valor de los selects.
 
+import type { MainCategory } from '@/types/enums'
+
 export interface SubCategory {
   idSubCategory: number
@@ -17,2 +19,16 @@ export interface Category {
   subCategories: SubCategory[]
 }
+
+// POST /api/v1/categories/sub (CreateSubCategoryRequest)
+export interface CreateSubCategoryDto {
+  mainCategory: MainCategory
+  name: string
+}
+
+// Respuesta del POST (SubCategoryFromCategoryDto)
+export interface CreatedSubCategory {
+  idSubCategory: number
+  idMainCategory: number
+  mainCategory: MainCategory
+  name: string
+}
```

`src/frontend-web/src/services/categoryService.ts`:

```diff
@@ -1,4 +1,4 @@
 import { api } from '@/lib/api'
-import type { Category } from '@/types/categories'
+import type { Category, CreatedSubCategory, CreateSubCategoryDto } from '@/types/categories'
 
 export const categoryService = {
@@ -9,4 +9,10 @@ export const categoryService = {
   },
 
+  // POST /categories/sub → SubCategoryFromCategoryDto. 409 si el nombre ya existe en esa
+  // categoría principal, entre las por defecto o las del usuario.
+  async createSub(data: CreateSubCategoryDto): Promise<CreatedSubCategory> {
+    return api.post<CreatedSubCategory>('/categories/sub', data)
+  },
+
   // DELETE /categories/sub/{id} → borrado lógico. 404 si no existe, es por defecto o es de otro usuario.
   async removeSub(id: number): Promise<void> {
```

`src/frontend-web/src/hooks/useSubCategoryMutations.ts`:

```diff
@@ -4,8 +4,19 @@ import { categoryService } from '@/services/categoryService'
 import { ApiError } from '@/lib/apiClient'
 import { categoryKeys } from '@/lib/queryKeys'
+import type { CreateSubCategoryDto } from '@/types/categories'
 
 // Invalidar categoryKeys.all refresca el listado y también los selects del formulario de
 // transacciones, que leen la misma entrada de caché (useCategories).
 
+export function useCreateSubCategory() {
+  const qc = useQueryClient()
+  return useMutation({
+    mutationFn: (data: CreateSubCategoryDto) => categoryService.createSub(data),
+    onSuccess: () => {
+      qc.invalidateQueries({ queryKey: categoryKeys.all })
+    },
+  })
+}
+
 export function useDeleteSubCategory() {
   const qc = useQueryClient()
```

- [ ] **Step 7: Verificar que pasan y hacer commit**

Run: `npm run test -- categoryService useSubCategoryMutations`
Expected: PASS (7 tests).

```bash
git add src/frontend-web
git commit -m "feat: añadir mutación de alta de subcategorías"
```

### 2C. Modal de alta

- [ ] **Step 8: Ampliar el test de la página**

`src/frontend-web/tests/unit/subCategoriesPage.test.tsx`:

```diff
@@ -1,3 +1,3 @@
-import { render, screen, fireEvent, within } from '@testing-library/react'
+import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
 import userEvent from '@testing-library/user-event'
 import { vi, describe, it, expect, beforeEach } from 'vitest'
@@ -9,6 +9,8 @@ vi.mock('@/hooks/useCategories', () => ({
 }))
 
+const mockCreate = vi.fn()
 const mockDelete = vi.fn()
 vi.mock('@/hooks/useSubCategoryMutations', () => ({
+  useCreateSubCategory: () => ({ mutate: mockCreate, isPending: false }),
   useDeleteSubCategory: () => ({ mutate: mockDelete, isPending: false }),
 }))
@@ -132,2 +134,69 @@ describe('SubCategoriesPage — borrado', () => {
   })
 })
+
+describe('SubCategoriesPage — alta', () => {
+  beforeEach(() => {
+    vi.resetAllMocks()
+    mockUseCategories.mockReturnValue({ data: categories, isLoading: false, isError: false })
+  })
+
+  function submitName(name: string) {
+    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: name } })
+    fireEvent.click(screen.getByTestId('btn-create-subcategory'))
+  }
+
+  it('envía la categoría filtrada y el nombre sin espacios sobrantes', async () => {
+    render(<SubCategoriesPage />)
+    await filterBy('Ocio y lujo')
+    fireEvent.click(screen.getByTestId('btn-nueva-subcategoria'))
+    submitName('  Conciertos  ')
+
+    await waitFor(() => expect(mockCreate).toHaveBeenCalledWith(
+      { mainCategory: 'Luxuries', name: 'Conciertos' }, expect.anything()))
+  })
+
+  it('sin filtro preselecciona la primera categoría de la pestaña y solo ofrece las suyas', async () => {
+    render(<SubCategoriesPage />)
+    fireEvent.click(screen.getByTestId('tab-income'))
+    fireEvent.click(screen.getByTestId('btn-nueva-subcategoria'))
+
+    const trigger = screen.getByTestId('select-subcategory-category')
+    expect(trigger).toHaveTextContent('Nómina')
+    await userEvent.setup().click(trigger)
+    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
+    expect(options).toEqual(['Nómina', 'Alquileres', 'Dividendos', 'Otros'])
+  })
+
+  it('no envía un nombre vacío ni de más de 100 caracteres', async () => {
+    render(<SubCategoriesPage />)
+    fireEvent.click(screen.getByTestId('btn-nueva-subcategoria'))
+
+    submitName('   ')
+    expect(await screen.findByText('El nombre es obligatorio')).toBeTruthy()
+
+    submitName('a'.repeat(101))
+    expect(await screen.findByText('Máximo 100 caracteres')).toBeTruthy()
+    expect(mockCreate).not.toHaveBeenCalled()
+  })
+
+  it('con 409 muestra el duplicado debajo del campo y no cierra el modal', async () => {
+    mockCreate.mockImplementation((_data, { onError }) =>
+      onError(new ApiError('DUPLICATE_SUBCATEGORY', 'Ya existe', undefined, 409)))
+    render(<SubCategoriesPage />)
+    fireEvent.click(screen.getByTestId('btn-nueva-subcategoria'))
+    submitName('Supermercado')
+
+    expect(await screen.findByText('Ya existe una subcategoría con ese nombre en esta categoría')).toBeTruthy()
+    expect(screen.getByLabelText('Nombre')).toHaveValue('Supermercado')
+    expect(mockToastError).not.toHaveBeenCalled()
+  })
+
+  it('al crearla cierra el modal', async () => {
+    mockCreate.mockImplementation((_data, { onSuccess }) => onSuccess())
+    render(<SubCategoriesPage />)
+    fireEvent.click(screen.getByTestId('btn-nueva-subcategoria'))
+    submitName('Conciertos')
+
+    await waitFor(() => expect(screen.queryByLabelText('Nombre')).toBeNull())
+  })
+})
```

- [ ] **Step 9: Verificar que falla**

Run: `npm run test -- subCategoriesPage`
Expected: FAIL en los 5 tests de "alta": no existe `btn-nueva-subcategoria`.

- [ ] **Step 10: Crear el esquema**

`src/frontend-web/src/lib/schemas/subCategory.ts`:

```ts
import { z } from 'zod'
import { MAIN_CATEGORIES } from '@/types/enums'

// Mismas reglas que CreateSubCategoryCommandValidator (FluentValidation) en el backend.
export const subCategorySchema = z.object({
  mainCategory: z.enum(MAIN_CATEGORIES),
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(100, 'Máximo 100 caracteres'),
})

export type SubCategoryFormValues = z.infer<typeof subCategorySchema>
```

- [ ] **Step 11: Crear el modal**

`src/frontend-web/src/components/subcategories/create-subcategory-modal.tsx`:

```tsx
'use client'

import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useCreateSubCategory } from '@/hooks/useSubCategoryMutations'
import { ApiError } from '@/lib/apiClient'
import { CATEGORIES_BY_TYPE } from '@/lib/finance/categoriesByType'
import { subCategorySchema, type SubCategoryFormValues } from '@/lib/schemas/subCategory'
import { MAIN_CATEGORY_LABEL } from '@/lib/transactions/labels'
import type { MainCategory, TransactionType } from '@/types/enums'

export function CreateSubCategoryModal({
  type, defaultCategory, onClose,
}: { type: TransactionType; defaultCategory: MainCategory; onClose: () => void }) {
  const createMutation = useCreateSubCategory()

  const form = useForm<SubCategoryFormValues>({
    resolver: zodResolver(subCategorySchema),
    defaultValues: { mainCategory: defaultCategory, name: '' },
  })
  const nameError = form.formState.errors.name?.message

  function onSubmit(values: SubCategoryFormValues) {
    createMutation.mutate(values, {
      onSuccess: () => {
        toast.success('Subcategoría creada')
        onClose()
      },
      onError: (e) => {
        // 409 = nombre repetido en esa categoría: es un error del campo, no un fallo general.
        if (e instanceof ApiError && e.status === 409) {
          form.setError('name', { message: 'Ya existe una subcategoría con ese nombre en esta categoría' })
          return
        }
        toast.error(e instanceof ApiError ? e.message : 'Error al crear la subcategoría')
      },
    })
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="p-6 sm:max-w-sm">
        <DialogHeader className="mb-4">
          <DialogTitle>Nueva subcategoría de {type === 'Expense' ? 'gasto' : 'ingreso'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="subcategory-category">Categoría</Label>
            <Controller
              control={form.control}
              name="mainCategory"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(v) => {
                    field.onChange(v)
                    // El duplicado depende de la categoría: al cambiarla, el aviso deja de valer.
                    form.clearErrors('name')
                  }}
                  modal={false}
                >
                  <SelectTrigger id="subcategory-category" className="w-full" data-testid="select-subcategory-category">
                    <SelectValue>{(v: MainCategory) => MAIN_CATEGORY_LABEL[v]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    {CATEGORIES_BY_TYPE[type].map((c) => (
                      <SelectItem key={c} value={c}>{MAIN_CATEGORY_LABEL[c]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="subcategory-name">Nombre</Label>
            <Input
              id="subcategory-name"
              placeholder="Ej: Conciertos"
              aria-invalid={!!nameError}
              data-testid="input-subcategory-name"
              {...form.register('name')}
            />
            {nameError && <p className="text-xs text-destructive">{nameError}</p>}
          </div>

          <Button type="submit" className="w-full" disabled={createMutation.isPending}
            data-testid="btn-create-subcategory">
            {createMutation.isPending ? 'Creando…' : 'Crear subcategoría'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
```

- [ ] **Step 12: Conectarlo a la página**

`src/frontend-web/src/app/(private)/subcategories/page.tsx`:

```diff
@@ -2,5 +2,5 @@
 
 import { useState } from 'react'
-import { Tags, Trash2 } from 'lucide-react'
+import { Plus, Tags, Trash2 } from 'lucide-react'
 import { Badge } from '@/components/ui/badge'
 import { Button } from '@/components/ui/button'
@@ -13,4 +13,5 @@ import {
 } from '@/components/ui/table'
 import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
+import { CreateSubCategoryModal } from '@/components/subcategories/create-subcategory-modal'
 import { DeleteSubCategoryModal } from '@/components/subcategories/delete-subcategory-modal'
 import { useCategories } from '@/hooks/useCategories'
@@ -25,4 +26,5 @@ export default function SubCategoriesPage() {
   const [type, setType] = useState<TransactionType>('Expense')
   const [filter, setFilter] = useState<CategoryFilter>(ALL_CATEGORIES)
+  const [createOpen, setCreateOpen] = useState(false)
   const [deleting, setDeleting] = useState<SubCategoryRow | null>(null)
   const { data: categories, isLoading, isError } = useCategories()
@@ -42,4 +44,8 @@ export default function SubCategoriesPage() {
       <div className="mb-6 flex items-center justify-between gap-4">
         <h1 className="font-heading text-2xl font-semibold">Subcategorías</h1>
+        <Button onClick={() => setCreateOpen(true)} data-testid="btn-nueva-subcategoria" aria-label="Nueva subcategoría">
+          <Plus className="h-4 w-4 sm:mr-2" />
+          <span className="hidden sm:inline">Nueva subcategoría</span>
+        </Button>
       </div>
 
@@ -144,5 +150,12 @@ export default function SubCategoriesPage() {
       </Tabs>
 
-      {/* Modal de borrado — montado condicionalmente */}
+      {/* Modales — montados condicionalmente: cada apertura empieza con el formulario limpio */}
+      {createOpen && (
+        <CreateSubCategoryModal
+          type={type}
+          defaultCategory={filter === ALL_CATEGORIES ? CATEGORIES_BY_TYPE[type][0] : filter}
+          onClose={() => setCreateOpen(false)}
+        />
+      )}
       {deleting && (
         <DeleteSubCategoryModal subCategory={deleting} onClose={() => setDeleting(null)} />
```

- [ ] **Step 13: Verificar que pasa y hacer commit**

Run: `npm run test -- subCategoriesPage`
Expected: PASS (12 tests).

```bash
git add src/frontend-web
git commit -m "feat: añadir alta de subcategorías"
```

### 2D. Cierre

- [ ] **Step 14: Añadir la entrada de la tarea al final de `docs/diario.md`** (mismo formato),
  indicando que el Plan 026 queda completo.

- [ ] **Step 15: Verificación completa**

Run: `npm run typecheck`, `npm run test` y `npm run test:e2e`
Expected: sin errores de tipos, 299 tests unitarios en verde (292 + 7) y E2E en verde.

- [ ] **Step 16: Commit, push y PR a `develop`**

```bash
git add docs
git commit -m "docs: cerrar el plan 026 de subcategorías"
git push -u origin feature/026-subcategorias-task2
gh pr create --base develop --title "feat: alta de subcategorías (Plan 026, Task 2)"
```

**Comprobación manual para el PR**
1. Crear "Conciertos" en Ocio y lujo: aparece la primera en el listado.
2. Repetir "conciertos" en la misma categoría: error debajo de Nombre y el modal sigue abierto.
3. Crear "Conciertos" en Educación: se permite.
4. Nueva transacción → Ocio y lujo: "Conciertos" aparece en Subcategoría sin recargar la página.
5. Borrarla: la transacción que la usaba se conserva y deja de mostrar la subcategoría.
