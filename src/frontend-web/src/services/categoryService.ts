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
