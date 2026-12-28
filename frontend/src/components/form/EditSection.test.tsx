import { render, screen } from '@testing-library/react'
import { createRef, type ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { EditFormStatus } from '#hooks/useEditForm'
import { EditSection } from './EditSection'

const form: EditFormStatus = {
  formRef: createRef<HTMLFormElement>(),
  submit: vi.fn(),
  saving: false,
  dirty: false,
}
const onCancel = () => undefined

type Props = Partial<ComponentProps<typeof EditSection>>

const section = (props: Props) => (
  <EditSection title="Réglages" saveLabel="Enregistrer" form={form} {...props}>
    <input />
  </EditSection>
)
const save = () => screen.getByRole('button', { name: 'Enregistrer' })
const frame = () => screen.getByRole('form', { name: 'Réglages' }).closest('section')

describe('EditSection', () => {
  it.each<[string, Props, string]>([
    ['a page section', {}, 'outline'],
    ['a highlighted page section', { highlighted: true }, 'mark'],
    ['a list form', { onCancel }, 'mark'],
    ['a highlighted list form', { onCancel, highlighted: true }, 'mark'],
    ['a list form behind another one', { onCancel, highlighted: false }, 'outline'],
    ['a given variant', { onCancel, highlighted: true, saveVariant: 'outline' }, 'outline'],
  ])('chooses the save button of %s', (_, props, variant) => {
    render(section(props))

    expect(save()).toHaveAttribute('data-variant', variant)
  })

  it('decides on its frame when it opens', () => {
    const { rerender } = render(section({}))
    expect(frame()).not.toHaveClass('bg-card')

    rerender(section({ onCancel }))

    expect(frame()).not.toHaveClass('bg-card')
  })

  it('frames a form that opens with a way to cancel', () => {
    render(section({ onCancel }))

    expect(frame()).toHaveClass('bg-card')
  })
})
