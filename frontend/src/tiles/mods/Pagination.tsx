import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ChevronLeft, ChevronRight } from '../../lib/icons'

const PAGE_SIZE = 20

interface PaginationProps {
  total: number
  offset: number
  onPage: (offset: number) => void
}

export function Pagination({ total, offset, onPage }: PaginationProps) {
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  if (totalPages <= 1) return null

  // Build page number sequence with ellipsis
  function getPages(): (number | '...')[] {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1)
    }
    const pages: (number | '...')[] = [1]
    if (currentPage > 3) pages.push('...')
    for (
      let p = Math.max(2, currentPage - 1);
      p <= Math.min(totalPages - 1, currentPage + 1);
      p++
    ) {
      pages.push(p)
    }
    if (currentPage < totalPages - 2) pages.push('...')
    pages.push(totalPages)
    return pages
  }

  const pages = getPages()

  return (
    <nav
      aria-label="Pages"
      className="flex shrink-0 flex-wrap items-center justify-center gap-1 px-3 pt-2"
    >
      <Button
        variant="quiet"
        size="sm"
        aria-label="Previous page"
        disabled={currentPage === 1}
        onClick={() => onPage((currentPage - 2) * PAGE_SIZE)}
      >
        <Icon icon={ChevronLeft} size="xs" />
      </Button>

      {pages.map((p, i) =>
        p === '...' ? (
          <span key={`ellipsis-${i}`} className="text-text-muted px-1">
            …
          </span>
        ) : (
          <Button
            key={p}
            variant="quiet"
            size="sm"
            aria-current={p === currentPage ? 'page' : undefined}
            className={p === currentPage ? 'bg-active-surface! text-text-primary!' : ''}
            onClick={() => onPage((p - 1) * PAGE_SIZE)}
          >
            {p}
          </Button>
        ),
      )}

      <Button
        variant="quiet"
        size="sm"
        aria-label="Next page"
        disabled={currentPage === totalPages}
        onClick={() => onPage(currentPage * PAGE_SIZE)}
      >
        <Icon icon={ChevronRight} size="xs" />
      </Button>
    </nav>
  )
}
