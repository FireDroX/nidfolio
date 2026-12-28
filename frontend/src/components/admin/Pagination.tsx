import { Button } from '#components/ui/button'
import { texts } from '../../texts'

interface PaginationProps {
  label: string
  page: number
  pages: number
  onTurn: (page: number) => void
}

export function Pagination({ label, page, pages, onTurn }: PaginationProps) {
  if (pages <= 1) {
    return null
  }
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        className="h-10"
        disabled={page === 1}
        onClick={() => onTurn(page - 1)}
      >
        {texts.admin.previous}
      </Button>
      <span className="text-sm">{texts.admin.page(page, pages)}</span>
      <Button
        variant="outline"
        className="h-10"
        disabled={page === pages}
        onClick={() => onTurn(page + 1)}
      >
        {texts.admin.next}
      </Button>
    </nav>
  )
}
