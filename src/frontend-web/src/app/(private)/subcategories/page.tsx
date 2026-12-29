'use client'

import { useState } from 'react'
import { Plus, Tags, Trash2 } from 'lucide-react'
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
import { CreateSubCategoryModal } from '@/components/subcategories/create-subcategory-modal'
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
  const [createOpen, setCreateOpen] = useState(false)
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
        <Button onClick={() => setCreateOpen(true)} data-testid="btn-nueva-subcategoria" aria-label="Nueva subcategoría">
          <Plus className="h-4 w-4 sm:mr-2" />
          <span className="hidden sm:inline">Nueva subcategoría</span>
        </Button>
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
              {/* En móvil: letra y márgenes más pequeños para que las 3 columnas quepan sin scroll. */}
              <Table className="text-xs sm:text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead className="pr-1 pl-3 sm:px-4">Nombre</TableHead>
                    <TableHead className="px-1 sm:px-2">Categoría</TableHead>
                    <TableHead className="w-12 pr-3 pl-1 sm:px-2"><span className="sr-only">Acciones</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.idSubCategory} data-testid="subcategory-row">
                      {/* Un nombre admite 100 caracteres: se permite partir línea en móvil. */}
                      <TableCell className="pr-1 pl-3 whitespace-normal sm:px-4">
                        <span className="font-medium wrap-anywhere">{row.name}</span>
                      </TableCell>
                      <TableCell className="px-1 whitespace-normal text-muted-foreground sm:px-2">
                        {MAIN_CATEGORY_LABEL[row.mainCategory]}
                      </TableCell>
                      <TableCell className="pr-3 pl-1 text-right sm:px-2">
                        {row.isDefault && <Badge variant="secondary" className="px-1.5 text-[10px] sm:px-2 sm:text-xs max-[360px]:h-auto max-[360px]:text-center max-[360px]:leading-tight max-[360px]:whitespace-normal">Por defecto</Badge>}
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

      {/* Modales — montados condicionalmente: cada apertura empieza con el formulario limpio */}
      {createOpen && (
        <CreateSubCategoryModal
          type={type}
          defaultCategory={filter === ALL_CATEGORIES ? CATEGORIES_BY_TYPE[type][0] : filter}
          onClose={() => setCreateOpen(false)}
        />
      )}
      {deleting && (
        <DeleteSubCategoryModal subCategory={deleting} onClose={() => setDeleting(null)} />
      )}

    </div>
  )
}
