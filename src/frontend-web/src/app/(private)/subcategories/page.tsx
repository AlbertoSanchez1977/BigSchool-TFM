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
                      </TableCell>
                      <TableCell className="whitespace-normal text-muted-foreground">
                        {MAIN_CATEGORY_LABEL[row.mainCategory]}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.isDefault && <Badge variant="secondary">Por defecto</Badge>}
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
