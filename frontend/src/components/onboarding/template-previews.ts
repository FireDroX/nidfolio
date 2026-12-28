const previews = import.meta.glob<string>('../../assets/template-previews/*.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
})

export function templatePreview(slug: string): string | undefined {
  return previews[`../../assets/template-previews/${slug}.jpg`]
}
