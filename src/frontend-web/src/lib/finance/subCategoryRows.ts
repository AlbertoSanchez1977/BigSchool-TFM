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
