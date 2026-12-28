import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Field } from './Field'
import { texts } from '../../texts'

describe('Field', () => {
  it('describes its control with the hint, the counter and the error', () => {
    render(
      <Field label="Nom" hint="Une aide." limit={{ value: 'abc', max: 10 }} error="Refusé.">
        {(control) => <input {...control} />}
      </Field>,
    )

    const control = screen.getByRole('textbox', { name: 'Nom' })

    expect(control).toHaveAccessibleDescription(
      `Une aide. ${texts.form.counter(3, 10)} Refusé.`,
    )
    expect(control).toHaveAttribute('aria-invalid', 'true')
  })
})
