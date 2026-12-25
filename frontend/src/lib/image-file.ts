export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024

export function imageFileProblem(file: File): 'empty' | 'tooHeavy' | undefined {
  if (file.size === 0) {
    return 'empty'
  }
  return file.size > MAX_IMAGE_BYTES ? 'tooHeavy' : undefined
}
