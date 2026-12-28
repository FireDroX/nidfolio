import { describe, expect, it } from 'vitest'
import { displayAddress } from './display-address'

describe('displayAddress', () => {
  it.each([
    ['https://sites.example.test/ada', 'sites.example.test/ada'],
    ['http://localhost:3000/ada', 'localhost:3000/ada'],
    ['sites.example.test/https://ada', 'sites.example.test/https://ada'],
  ])('shows %s as %s', (url, shown) => {
    expect(displayAddress(url)).toBe(shown)
  })
})
