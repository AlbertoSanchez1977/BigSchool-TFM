import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { ApiError } from '@/lib/apiClient'

const mockUseCategories = vi.fn()
vi.mock('@/hooks/useCategories', () => ({
  useCategories: () => mockUseCategories(),
}))

const mockCreate = vi.fn()
const mockDelete = vi.fn()
vi.mock('@/hooks/useSubCategoryMutations', () => ({
  useCreateSubCategory: () => ({ mutate: mockCreate, isPending: false }),
  useDeleteSubCategory: () => ({ mutate: mockDelete, isPending: false }),
}))

const mockToastError = vi.fn()
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: (...args: unknown[]) => mockToastError(...args) },
}))

import SubCategoriesPage from '@/app/(private)/subcategories/page'

const categories = [
  {
    idMainCategory: 1, name: 'EssentialExpenses',
    subCategories: [{ idSubCategory: 1, name: 'Supermercado', isDefault: true }],
  },
  {
    idMainCategory: 5, name: 'Luxuries',
    subCategories: [{ idSubCategory: 30, name: 'Cine', isDefault: false }],
  },
  {
    idMainCategory: 10, name: 'Salary',
    subCategories: [{ idSubCategory: 22, name: 'Empresa principal', isDefault: true }],
  },
]

async function filterBy(label: string) {
  const user = userEvent.setup()
  await user.click(screen.getByTestId('select-category-filter'))
  await user.click(await screen.findByRole('option', { name: label }))
}

describe('SubCategoriesPage — listado', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockUseCategories.mockReturnValue({ data: categories, isLoading: false, isError: false })
  })

  it('muestra carga y error', () => {
    mockUseCategories.mockReturnValue({ data: undefined, isLoading: true, isError: false })
    const { rerender } = render(<SubCategoriesPage />)
    expect(screen.getByTestId('loading-state')).toBeTruthy()

    mockUseCategories.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    rerender(<SubCategoriesPage />)
    expect(screen.getByTestId('error-state')).toBeTruthy()
    expect(screen.queryByTestId('empty-state')).toBeNull()
  })

  it('solo las del usuario tienen papelera; las por defecto llevan etiqueta', () => {
    render(<SubCategoriesPage />)
    const [own, byDefault] = screen.getAllByTestId('subcategory-row')

    expect(within(own).getByText('Cine')).toBeTruthy()
    expect(within(own).getByRole('button', { name: 'Eliminar Cine' })).toBeTruthy()
    expect(within(own).queryByText('Por defecto')).toBeNull()

    expect(within(byDefault).getByText('Supermercado')).toBeTruthy()
    expect(within(byDefault).getByText('Por defecto')).toBeTruthy()
    expect(within(byDefault).queryByRole('button')).toBeNull()
  })

  it('filtra por categoría y muestra el estado vacío si no hay resultados', async () => {
    render(<SubCategoriesPage />)

    await filterBy('Ocio y lujo')
    expect(screen.getAllByTestId('subcategory-row')).toHaveLength(1)
    expect(screen.getByText('Cine')).toBeTruthy()

    await filterBy('Educación')
    expect(screen.getByTestId('empty-state')).toBeTruthy()
  })

  it('al cambiar de pestaña muestra los ingresos y reinicia el filtro', async () => {
    render(<SubCategoriesPage />)
    await filterBy('Ocio y lujo')

    fireEvent.click(screen.getByTestId('tab-income'))

    expect(screen.getByText('Empresa principal')).toBeTruthy()
    expect(screen.queryByText('Cine')).toBeNull()
    expect(screen.getByTestId('select-category-filter')).toHaveTextContent('Todas las categorías')
  })
})

describe('SubCategoriesPage — borrado', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockUseCategories.mockReturnValue({ data: categories, isLoading: false, isError: false })
  })

  it('pide confirmación, avisa del efecto en las transacciones y borra', () => {
    render(<SubCategoriesPage />)
    fireEvent.click(screen.getByTestId('btn-delete-subcategory'))

    expect(screen.getByText(/dejarán de mostrar esta subcategoría/)).toBeTruthy()
    expect(mockDelete).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('btn-confirm-delete-subcategory'))
    expect(mockDelete).toHaveBeenCalledWith(30, expect.anything())
  })

  it('cancelar cierra el modal sin borrar', () => {
    render(<SubCategoriesPage />)
    fireEvent.click(screen.getByTestId('btn-delete-subcategory'))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(mockDelete).not.toHaveBeenCalled()
    expect(screen.queryByText('Eliminar subcategoría')).toBeNull()
  })

  it('con 404 avisa de que ya no existe y cierra el modal', () => {
    mockDelete.mockImplementation((_id, { onError }) =>
      onError(new ApiError('NOT_FOUND', 'SubCategory 30 not found', undefined, 404)))
    render(<SubCategoriesPage />)
    fireEvent.click(screen.getByTestId('btn-delete-subcategory'))
    fireEvent.click(screen.getByTestId('btn-confirm-delete-subcategory'))

    expect(mockToastError).toHaveBeenCalledWith('La subcategoría ya no existe')
    expect(screen.queryByText('Eliminar subcategoría')).toBeNull()
  })
})

describe('SubCategoriesPage — alta', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockUseCategories.mockReturnValue({ data: categories, isLoading: false, isError: false })
  })

  function submitName(name: string) {
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: name } })
    fireEvent.click(screen.getByTestId('btn-create-subcategory'))
  }

  it('envía la categoría filtrada y el nombre sin espacios sobrantes', async () => {
    render(<SubCategoriesPage />)
    await filterBy('Ocio y lujo')
    fireEvent.click(screen.getByTestId('btn-nueva-subcategoria'))
    submitName('  Conciertos  ')

    await waitFor(() => expect(mockCreate).toHaveBeenCalledWith(
      { mainCategory: 'Luxuries', name: 'Conciertos' }, expect.anything()))
  })

  it('sin filtro preselecciona la primera categoría de la pestaña y solo ofrece las suyas', async () => {
    render(<SubCategoriesPage />)
    fireEvent.click(screen.getByTestId('tab-income'))
    fireEvent.click(screen.getByTestId('btn-nueva-subcategoria'))

    const trigger = screen.getByTestId('select-subcategory-category')
    expect(trigger).toHaveTextContent('Nómina')
    await userEvent.setup().click(trigger)
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options).toEqual(['Nómina', 'Alquileres', 'Dividendos', 'Otros'])
  })

  it('no envía un nombre vacío ni de más de 100 caracteres', async () => {
    render(<SubCategoriesPage />)
    fireEvent.click(screen.getByTestId('btn-nueva-subcategoria'))

    submitName('   ')
    expect(await screen.findByText('El nombre es obligatorio')).toBeTruthy()

    submitName('a'.repeat(101))
    expect(await screen.findByText('Máximo 100 caracteres')).toBeTruthy()
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('con 409 muestra el duplicado debajo del campo y no cierra el modal', async () => {
    mockCreate.mockImplementation((_data, { onError }) =>
      onError(new ApiError('DUPLICATE_SUBCATEGORY', 'Ya existe', undefined, 409)))
    render(<SubCategoriesPage />)
    fireEvent.click(screen.getByTestId('btn-nueva-subcategoria'))
    submitName('Supermercado')

    expect(await screen.findByText('Ya existe una subcategoría con ese nombre en esta categoría')).toBeTruthy()
    expect(screen.getByLabelText('Nombre')).toHaveValue('Supermercado')
    expect(mockToastError).not.toHaveBeenCalled()
  })

  it('al crearla cierra el modal', async () => {
    mockCreate.mockImplementation((_data, { onSuccess }) => onSuccess())
    render(<SubCategoriesPage />)
    fireEvent.click(screen.getByTestId('btn-nueva-subcategoria'))
    submitName('Conciertos')

    await waitFor(() => expect(screen.queryByLabelText('Nombre')).toBeNull())
  })
})
