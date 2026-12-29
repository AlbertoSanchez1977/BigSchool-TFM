import { vi, describe, it, expect, beforeEach } from 'vitest'

const mockGet = vi.fn()
const mockPost = vi.fn()
const mockDelete = vi.fn()
vi.mock('@/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}))

import { categoryService } from '@/services/categoryService'

describe('categoryService', () => {
  beforeEach(() => vi.resetAllMocks())

  it('list → GET /categories', async () => {
    mockGet.mockResolvedValue([])
    await expect(categoryService.list()).resolves.toEqual([])
    expect(mockGet).toHaveBeenCalledWith('/categories')
  })

  it('createSub → POST /categories/sub con mainCategory y name', async () => {
    const created = { idSubCategory: 31, idMainCategory: 5, mainCategory: 'Luxuries', name: 'Cine' }
    mockPost.mockResolvedValue(created)
    await expect(categoryService.createSub({ mainCategory: 'Luxuries', name: 'Cine' })).resolves.toEqual(created)
    expect(mockPost).toHaveBeenCalledWith('/categories/sub', { mainCategory: 'Luxuries', name: 'Cine' })
  })

  it('removeSub → DELETE /categories/sub/{id}', async () => {
    mockDelete.mockResolvedValue(null)
    await categoryService.removeSub(31)
    expect(mockDelete).toHaveBeenCalledWith('/categories/sub/31')
  })
})
