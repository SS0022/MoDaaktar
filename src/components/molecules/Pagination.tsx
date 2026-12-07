import { Button } from '@/src/components/atoms/Components';
import { cn } from '@/src/lib/utils';

const ITEMS_PER_PAGE = 20;

export default function Pagination({
  currentPage,
  totalItems,
  onPageChange,
  pageSize
}: {
  currentPage: number,
  totalItems: number,
  onPageChange: (page: number) => void,
  pageSize?: number
}) {
  const size = pageSize && pageSize > 0 ? pageSize : ITEMS_PER_PAGE;
  const totalPages = Math.ceil(totalItems / size);
  if (totalPages <= 1) return null;

  // Sliding window of up to 5 page numbers, centered on the current page.
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const end = Math.min(start + 4, totalPages);
  const pages = Array.from({ length: end - start + 1 }, (_, i) => start + i);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 py-4 border-t border-slate-100 bg-slate-50/40 rounded-b-2xl">
      <div className="text-[11px] font-bold text-slate-500">
        Showing {((currentPage - 1) * size) + 1} – {Math.min(currentPage * size, totalItems)} of {totalItems}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <Button
          variant="outline"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="h-10 px-3.5 rounded-xl text-xs font-bold border-slate-200"
        >
          Prev
        </Button>
        <div className="flex items-center gap-1">
          {start > 1 && <span className="text-slate-300 px-0.5">...</span>}
          {pages.map(page => (
            <button
              key={page}
              type="button"
              onClick={() => onPageChange(page)}
              className={cn(
                "min-w-[40px] h-10 px-2 rounded-xl text-xs font-bold transition-all",
                currentPage === page
                  ? "bg-primary text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              )}
            >
              {page}
            </button>
          ))}
          {end < totalPages && <span className="text-slate-300 px-0.5">...</span>}
        </div>
        <Button 
          variant="outline" 
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="h-10 px-3.5 rounded-xl text-xs font-bold border-slate-200"
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export { ITEMS_PER_PAGE };
