import { renderHook, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ApiError } from '@/lib/apiClient'

const mockCreateSub = vi.fn()
const mockRemoveSub = vi.fn()

vi.mock('@/services/categoryService', () => ({
  categoryService: {
    createSub: (...args: unknown[]) => mockCreateSub(...args),
    removeSub: (...args: unknown[]) => mockRemoveSub(...args),
  },
}))

import { useCreateSubCategory, useDeleteSubCategory } from '@/hooks/useSubCategoryMutations'

function setup() {
  const qc = new QueryClient()
  const invalidateSpy = vi.spyOn(qc, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
  return { invalidateSpy, wrapper }
}

describe('useCreateSubCategory', () => {
  beforeEach(() => vi.resetAllMocks())

  it('crea e invalida las categorías', async () => {
    mockCreateSub.mockResolvedValue({ idSubCategory: 31, idMainCategory: 5, mainCategory: 'Luxuries', name: 'Cine' })
    const { invalidateSpy, wrapper } = setup()
    const { result } = renderHook(() => useCreateSubCategory(), { wrapper })

    result.current.mutate({ mainCategory: 'Luxuries', name: 'Cine' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockCreateSub).toHaveBeenCalledWith({ mainCategory: 'Luxuries', name: 'Cine' })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['categories'] })
  })
})

describe('useDeleteSubCategory', () => {
  beforeEach(() => vi.resetAllMocks())

  it('borra por id e invalida las categorías', async () => {
    mockRemoveSub.mockResolvedValue(undefined)
    const { invalidateSpy, wrapper } = setup()
    const { result } = renderHook(() => useDeleteSubCategory(), { wrapper })

    result.current.mutate(31)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockRemoveSub).toHaveBeenCalledWith(31)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['categories'] })
  })

  it('con 404 también invalida: el listado está desfasado', async () => {
    mockRemoveSub.mockRejectedValue(new ApiError('NOT_FOUND', 'No existe', undefined, 404))
    const { invalidateSpy, wrapper } = setup()
    const { result } = renderHook(() => useDeleteSubCategory(), { wrapper })

    result.current.mutate(31)

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['categories'] })
  })

  it('con otro error no invalida', async () => {
    mockRemoveSub.mockRejectedValue(new ApiError('NETWORK_ERROR', 'Error de red'))
    const { invalidateSpy, wrapper } = setup()
    const { result } = renderHook(() => useDeleteSubCategory(), { wrapper })

    result.current.mutate(31)

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(invalidateSpy).not.toHaveBeenCalled()
  })
})
