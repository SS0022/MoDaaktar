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
    <div className="flex items-center justify-between px-10 py-6 border-t border-slate-50 bg-slate-50/30">
      <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
        Showing {((currentPage - 1) * size) + 1} - {Math.min(currentPage * size, totalItems)} of {totalItems}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="h-8 px-4 text-[9px] font-black uppercase tracking-widest border-slate-200"
        >
          Prev
        </Button>
        <div className="flex items-center gap-1">
          {start > 1 && <span className="text-slate-300 px-0.5">...</span>}
          {pages.map(page => (
            <button
              key={page}
              onClick={() => onPageChange(page)}
              className={cn(
                "w-8 h-8 rounded-lg text-[10px] font-black transition-all",
                currentPage === page
                  ? "bg-slate-900 text-white shadow-lg shadow-slate-900/20"
                  : "text-slate-400 hover:bg-slate-100"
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
          className="h-8 px-4 text-[9px] font-black uppercase tracking-widest border-slate-200"
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export { ITEMS_PER_PAGE };
