import { Button } from '@/src/components/atoms/Components';
import { cn } from '@/src/lib/utils';

const ITEMS_PER_PAGE = 20;

export default function Pagination({ 
  currentPage, 
  totalItems, 
  onPageChange 
}: { 
  currentPage: number, 
  totalItems: number, 
  onPageChange: (page: number) => void 
}) {
  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between px-10 py-6 border-t border-slate-50 bg-slate-50/30">
      <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
        Showing {((currentPage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, totalItems)} of {totalItems}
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
          {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(page => (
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
          {totalPages > 5 && <span className="text-slate-300">...</span>}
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
