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
