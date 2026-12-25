import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface GooglePaginationProps {
  currentPage: number; // 1-based index
  totalPages: number;
  totalRecords?: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  isLoading?: boolean;
  className?: string;
}

export const GooglePagination: React.FC<GooglePaginationProps> = ({
  currentPage,
  totalPages,
  totalRecords,
  pageSize = 10,
  onPageChange,
  isLoading = false,
  className = ''
}) => {
  if (totalPages <= 1 && (!totalRecords || totalRecords <= pageSize)) {
    return null;
  }

  // Generate Google-style page window: [1, '...', 4, 5, 6, '...', 20]
  const getPageNumbers = (): (number | string)[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, '...', totalPages];
    }

    if (currentPage >= totalPages - 3) {
      return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }

    return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
  };

  const pages = getPageNumbers();

  const startRecord = Math.min((currentPage - 1) * pageSize + 1, totalRecords ?? 0);
  const endRecord = Math.min(currentPage * pageSize, totalRecords ?? 0);

  return (
    <div
      className={`flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-800/80 text-xs ${className}`}
    >
      {/* Records info summary */}
      <div className="text-slate-400">
        {totalRecords !== undefined ? (
          <span>
            Showing <strong className="text-white">{startRecord}</strong> to{' '}
            <strong className="text-white">{endRecord}</strong> of{' '}
            <strong className="text-white">{totalRecords.toLocaleString()}</strong> results
          </span>
        ) : (
          <span>
            Page <strong className="text-white">{currentPage}</strong> of{' '}
            <strong className="text-white">{totalPages}</strong>
          </span>
        )}
      </div>

      {/* Google-style page navigation */}
      <div className="flex items-center gap-1 select-none">
        {/* Previous Button */}
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1 || isLoading}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-850 hover:bg-slate-700 text-slate-300 hover:text-white transition font-medium disabled:opacity-40 disabled:cursor-not-allowed"
          title="Previous Page"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Previous</span>
        </button>

        {/* Numbered Page Buttons */}
        <div className="flex items-center gap-1">
          {pages.map((p, idx) => {
            if (p === '...') {
              return (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-2 py-1 text-slate-500 font-bold tracking-widest"
                >
                  ...
                </span>
              );
            }

            const pageNum = Number(p);
            const isActive = pageNum === currentPage;

            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => onPageChange(pageNum)}
                disabled={isLoading}
                className={`min-w-[32px] h-8 px-2 rounded-lg font-semibold text-xs transition flex items-center justify-center ${
                  isActive
                    ? 'bg-brand-500 text-white shadow-sm ring-1 ring-brand-400'
                    : 'bg-slate-800/80 border border-slate-700/80 text-slate-300 hover:bg-slate-750 hover:text-white'
                }`}
              >
                {pageNum}
              </button>
            );
          })}
        </div>

        {/* Next Button */}
        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages || isLoading}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-850 hover:bg-slate-700 text-slate-300 hover:text-white transition font-medium disabled:opacity-40 disabled:cursor-not-allowed"
          title="Next Page"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
