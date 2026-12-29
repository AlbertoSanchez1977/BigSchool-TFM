// GET /api/v1/categories → IReadOnlyList<CategoryDto>
// Estructura ANIDADA: cada categoría principal tiene sus subcategorías.
//
// IMPORTANTE: CategoryDto.IdMainCategory es int en el backend (Dapper lee número),
// pero CategoryDto.Name es mc.ToString() → coincide con el MainCategory string union.
// Para el form usamos category.name (string) como valor de los selects.

import type { MainCategory } from '@/types/enums'

export interface SubCategory {
  idSubCategory: number
  name: string
  isDefault: boolean
}

export interface Category {
  idMainCategory: number  // int numérico del backend (1=EssentialExpenses, 10=Salary, etc.)
  name: string            // mc.ToString() → mismo valor que MainCategory ('EssentialExpenses', ...)
  subCategories: SubCategory[]
}

// POST /api/v1/categories/sub (CreateSubCategoryRequest)
export interface CreateSubCategoryDto {
  mainCategory: MainCategory
  name: string
}

// Respuesta del POST (SubCategoryFromCategoryDto)
export interface CreatedSubCategory {
  idSubCategory: number
  idMainCategory: number
  mainCategory: MainCategory
  name: string
}
