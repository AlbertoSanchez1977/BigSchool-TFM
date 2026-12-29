import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'

describe('SelectContent', () => {
  // Con position: absolute, el desplegable aún sin colocar ensancha la página en móvil y entra en
  // un bucle: la página crece → crece el trigger → crece el desplegable. jsdom no calcula layout,
  // así que se comprueba la estrategia de posicionamiento que lo evita.
  it('posiciona el desplegable como fixed para no agrandar la página', async () => {
    render(
      <Select defaultOpen>
        <SelectTrigger aria-label="demo" />
        <SelectContent alignItemWithTrigger={false}>
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>,
    )

    const popup = (await screen.findByRole('option')).closest<HTMLElement>('[data-slot="select-content"]')

    expect(popup?.parentElement?.style.position).toBe('fixed')
  })
})
