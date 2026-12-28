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
