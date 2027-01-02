import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import type { Transaction } from '@/types/transactions'

const mockCreate = vi.fn()
const mockUpdate = vi.fn()

vi.mock('@/hooks/useTransactionMutations', () => ({
  useCreateTransaction: () => ({ mutate: mockCreate, isPending: false }),
  useUpdateTransaction: () => ({ mutate: mockUpdate, isPending: false }),
  useDeleteTransaction: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock('@/hooks/useCategories', () => ({
  useCategories: () => ({
    data: [
      { idMainCategory: 1, name: 'EssentialExpenses', subCategories: [] },
      {
        idMainCategory: 5, name: 'Luxuries',
        subCategories: [{ idSubCategory: 11, name: 'Restaurantes', isDefault: true }],
      },
      { idMainCategory: 10, name: 'Salary', subCategories: [] },
    ],
  }),
}))

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { currency: 'EUR' } }) }))

import { TransactionSheet } from '@/components/transactions/transaction-sheet'

const dinner: Transaction = {
  idTransaction: 7,
  type: 'Expense',
  idMainCategory: 'Luxuries',
  idSubCategory: 11,
  description: 'Cena',
  transactionDate: '2026-06-01',
  originalAmount: 10,
  originalCurrency: 'EUR',
  exchangeRate: 1,
  baseAmount: 10,
  baseCurrency: 'EUR',
  rateDate: '2026-06-01',
}

describe('TransactionSheet', () => {
  beforeEach(() => vi.resetAllMocks())

  it('editar y guardar sin tocar nada conserva la categoría y la subcategoría', async () => {
    render(<TransactionSheet open onClose={() => {}} transaction={dinner} />)
    fireEvent.click(screen.getByTestId('btn-submit'))

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    expect(mockUpdate.mock.calls[0][0]).toMatchObject({
      id: 7,
      data: { type: 'Expense', idMainCategory: 'Luxuries', idSubCategory: 11 },
    })
  })

  it('cambiar el tipo pone la categoría por defecto del nuevo tipo y quita la subcategoría', async () => {
    const user = userEvent.setup()
    render(<TransactionSheet open onClose={() => {}} transaction={dinner} />)
    await user.click(screen.getByTestId('select-type'))
    await user.click(await screen.findByRole('option', { name: 'Ingreso' }))
    await user.click(screen.getByTestId('btn-submit'))

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    expect(mockUpdate.mock.calls[0][0].data).toMatchObject({
      type: 'Income', idMainCategory: 'Salary', idSubCategory: null,
    })
  })

  it('una transacción nueva empieza como gasto esencial', async () => {
    render(<TransactionSheet open onClose={() => {}} />)
    fireEvent.change(screen.getByTestId('input-amount'), { target: { value: '25' } })
    fireEvent.click(screen.getByTestId('btn-submit'))

    await waitFor(() => expect(mockCreate).toHaveBeenCalled())
    expect(mockCreate.mock.calls[0][0]).toMatchObject({
      type: 'Expense', idMainCategory: 'EssentialExpenses', idSubCategory: null, amount: 25,
    })
  })
})
