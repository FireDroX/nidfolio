import { describe, expect, it, vi } from 'vitest'
import { CV_MAX_BYTES } from '#api/cv-imports'
import { texts } from '../texts'
import { cvFileError } from './cv-file'

const { cvImport: labels } = texts
const pdfOf = (bytes: number) => new File(['%PDF-', 'a'.repeat(bytes - 5)], 'cv.pdf')

describe('cvFileError', () => {
  it.each([
    ['a PDF', new File(['%PDF-1.7'], 'cv.pdf', { type: 'application/pdf' })],
    ['a PDF with another name and no type', new File(['%PDF-1.4'], 'cv.bin')],
    ['a PDF of 5 MB exactly', pdfOf(CV_MAX_BYTES)],
    ['a signature after other bytes', new File(['\n\n%PDF-1.7'], 'cv.pdf')],
    ['a signature ending at byte 1024', new File(['a'.repeat(1019), '%PDF-'], 'cv.pdf')],
  ])('accepts %s', async (_, file) => {
    await expect(cvFileError(file)).resolves.toBeUndefined()
  })

  it.each([
    ['an empty file', new File([], 'cv.pdf'), labels.empty],
    ['a PDF over 5 MB', pdfOf(CV_MAX_BYTES + 1), labels.refusals.cv_too_large()],
    [
      'a file that only has the name and the type',
      new File(['hello'], 'cv.pdf', { type: 'application/pdf' }),
      labels.notPdf,
    ],
    [
      'a signature ending after byte 1024',
      new File(['a'.repeat(1020), '%PDF-'], 'cv.pdf'),
      labels.notPdf,
    ],
    [
      'a signature far into the file',
      new File(['a'.repeat(4096), '%PDF-'], 'cv.pdf'),
      labels.notPdf,
    ],
  ])('refuses %s', async (_, file, message) => {
    await expect(cvFileError(file)).resolves.toBe(message)
  })

  it('refuses a file that cannot be read', async () => {
    const file = new File(['%PDF-1.7'], 'cv.pdf')
    vi.spyOn(file, 'slice').mockReturnValue({
      text: () => Promise.reject(new DOMException('gone', 'NotReadableError')),
    } as Blob)

    await expect(cvFileError(file)).resolves.toBe(labels.notPdf)
  })
})
