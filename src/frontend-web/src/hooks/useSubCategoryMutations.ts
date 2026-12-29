'use client'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { categoryService } from '@/services/categoryService'
import { ApiError } from '@/lib/apiClient'
import { categoryKeys } from '@/lib/queryKeys'
import type { CreateSubCategoryDto } from '@/types/categories'

// Invalidar categoryKeys.all refresca el listado y también los selects del formulario de
// transacciones, que leen la misma entrada de caché (useCategories).

export function useCreateSubCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateSubCategoryDto) => categoryService.createSub(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: categoryKeys.all })
    },
  })
}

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
