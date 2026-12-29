import { vi, describe, it, expect, beforeEach } from 'vitest'

const mockGet = vi.fn()
const mockDelete = vi.fn()
vi.mock('@/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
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

  it('removeSub → DELETE /categories/sub/{id}', async () => {
    mockDelete.mockResolvedValue(null)
    await categoryService.removeSub(31)
    expect(mockDelete).toHaveBeenCalledWith('/categories/sub/31')
  })
})
