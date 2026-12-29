import { z } from 'zod'
import { MAIN_CATEGORIES } from '@/types/enums'

// Mismas reglas que CreateSubCategoryCommandValidator (FluentValidation) en el backend.
export const subCategorySchema = z.object({
  mainCategory: z.enum(MAIN_CATEGORIES),
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(100, 'Máximo 100 caracteres'),
})

export type SubCategoryFormValues = z.infer<typeof subCategorySchema>
