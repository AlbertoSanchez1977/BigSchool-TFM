import { api } from '@/lib/api'
import type { Category, CreatedSubCategory, CreateSubCategoryDto } from '@/types/categories'

export const categoryService = {

  // GET /categories → CategoryDto[] (globales + las del usuario, sin paginar)
  async list(): Promise<Category[]> {
    return api.get<Category[]>('/categories')
  },

  // POST /categories/sub → SubCategoryFromCategoryDto. 409 si el nombre ya existe en esa
  // categoría principal, entre las por defecto o las del usuario.
  async createSub(data: CreateSubCategoryDto): Promise<CreatedSubCategory> {
    return api.post<CreatedSubCategory>('/categories/sub', data)
  },

  // DELETE /categories/sub/{id} → borrado lógico. 404 si no existe, es por defecto o es de otro usuario.
  async removeSub(id: number): Promise<void> {
    await api.delete<null>(`/categories/sub/${id}`)
  },
}
