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
