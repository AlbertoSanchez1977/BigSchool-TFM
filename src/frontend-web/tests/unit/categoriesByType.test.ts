import { describe, it, expect } from 'vitest'
import { CATEGORIES_BY_TYPE } from '@/lib/finance/categoriesByType'
import { MAIN_CATEGORIES } from '@/types/enums'

describe('CATEGORIES_BY_TYPE', () => {
  // TypeScript no avisa si falta una categoría en estas listas: desaparecería de filtros y gráficas.
  it('reparte todas las categorías entre gasto e ingreso, sin repetir ninguna', () => {
    const classified = [...CATEGORIES_BY_TYPE.Expense, ...CATEGORIES_BY_TYPE.Income]
    expect([...classified].sort()).toEqual([...MAIN_CATEGORIES].sort())
  })

  it('Extras es una categoría de gasto', () => {
    expect(CATEGORIES_BY_TYPE.Expense).toContain('Extras')
  })
})
