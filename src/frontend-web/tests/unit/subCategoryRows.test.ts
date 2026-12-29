import { describe, it, expect } from 'vitest'
import { ALL_CATEGORIES, toSubCategoryRows } from '@/lib/finance/subCategoryRows'
import type { Category } from '@/types/categories'

const categories: Category[] = [
  {
    idMainCategory: 1, name: 'EssentialExpenses',
    subCategories: [{ idSubCategory: 1, name: 'Supermercado', isDefault: true }],
  },
  {
    idMainCategory: 5, name: 'Luxuries',
    subCategories: [
      { idSubCategory: 30, name: 'Cine', isDefault: false },
      { idSubCategory: 12, name: 'Ocio', isDefault: true },
      { idSubCategory: 31, name: 'Teatro', isDefault: false },
    ],
  },
  {
    idMainCategory: 10, name: 'Salary',
    subCategories: [{ idSubCategory: 22, name: 'Empresa principal', isDefault: true }],
  },
]

const names = (...args: Parameters<typeof toSubCategoryRows>) =>
  toSubCategoryRows(...args).map((r) => r.name)

describe('toSubCategoryRows', () => {
  it('pone primero las del usuario y conserva el orden del backend en cada grupo', () => {
    expect(names(categories, 'Expense', ALL_CATEGORIES)).toEqual(['Cine', 'Teatro', 'Supermercado', 'Ocio'])
  })

  it('separa gastos de ingresos', () => {
    expect(names(categories, 'Income', ALL_CATEGORIES)).toEqual(['Empresa principal'])
  })

  it('filtra por categoría principal', () => {
    expect(names(categories, 'Expense', 'EssentialExpenses')).toEqual(['Supermercado'])
  })

  it('cada fila lleva su categoría principal', () => {
    expect(toSubCategoryRows(categories, 'Income', 'Salary')).toEqual([
      { idSubCategory: 22, name: 'Empresa principal', isDefault: true, mainCategory: 'Salary' },
    ])
  })
})
