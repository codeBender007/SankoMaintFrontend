import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import {
  extractMouldApiError,
  listMouldStockTransactions,
} from '../services/mouldSparePartsApi';

const getTypeBadgeStyle = (type) => {
  const t = String(type || '').toUpperCase();
  if (t === 'IN' || t === 'ADD' || t === 'RETURN') {
    return 'bg-[#ecfdf5] text-[#047857]';
  }
  if (t === 'OUT' || t === 'DEDUCT') {
    return 'bg-[#fef2f2] text-[#b91c1c]';
  }
  return 'bg-[#ecfdf5] text-[#059669]';
};

const MouldStockHistory = ({
  parts = [],
  selectedPartId = '',
  selectedPartLabel = '',
  refreshKey = 0,
  onSelectPartId,
  onClearPartFilter,
}) => {
  const [transactions, setTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [updatedByFilter, setUpdatedByFilter] = useState('');

  const fetchTransactions = useCallback(
    async ({ signal } = {}) => {
      setIsLoading(true);
      setLoadError('');
      try {
        const res = await listMouldStockTransactions({
          partId: selectedPartId,
          transactionType: typeFilter,
          fromDate,
          toDate,
          page: 1,
          pageSize: 200,
          signal,
        });
        if (!signal?.aborted) {
          setTransactions(res.items);
        }
      } catch (err) {
        if (err?.isAborted || err?.name === 'AbortError' || signal?.aborted) {
          return;
        }
        setLoadError(
          extractMouldApiError(
            err,
            'Unable to load mould stock history from the server.'
          )
        );
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [selectedPartId, typeFilter, fromDate, toDate]
  );

  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;
    (async () => {
      try {
        const res = await listMouldStockTransactions({
          partId: selectedPartId,
          transactionType: typeFilter,
          fromDate,
          toDate,
          page: 1,
          pageSize: 200,
          signal: controller.signal,
        });
        if (isMounted && !controller.signal.aborted) {
          setTransactions(res.items);
          setLoadError('');
        }
      } catch (err) {
        if (
          err?.isAborted ||
          err?.name === 'AbortError' ||
          controller.signal.aborted
        ) {
          return;
        }
        if (isMounted) {
          setLoadError(
            extractMouldApiError(
              err,
              'Unable to load mould stock history from the server.'
            )
          );
        }
      } finally {
        if (isMounted && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [selectedPartId, typeFilter, fromDate, toDate, refreshKey]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const byQ = updatedByFilter.trim().toLowerCase();
    return transactions.filter((txn) => {
      if (
        selectedPartId &&
        String(txn.part_id ?? '') !== String(selectedPartId)
      ) {
        return false;
      }
      if (byQ && !String(txn.updated_by || '').toLowerCase().includes(byQ)) {
        return false;
      }
      if (!q) return true;
      return (
        String(txn.transaction_code || '').toLowerCase().includes(q) ||
        String(txn.part_name || '').toLowerCase().includes(q) ||
        String(txn.mould_label || '').toLowerCase().includes(q) ||
        String(txn.issued_to_reference || '').toLowerCase().includes(q) ||
        String(txn.purpose || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, selectedPartId, searchQuery, updatedByFilter]);

  const hasActiveFilters = Boolean(
    selectedPartId ||
      searchQuery.trim() ||
      typeFilter ||
      fromDate ||
      toDate ||
      updatedByFilter.trim()
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setTypeFilter('');
    setFromDate('');
    setToDate('');
    setUpdatedByFilter('');
    if (selectedPartId && typeof onClearPartFilter === 'function') {
      onClearPartFilter();
    }
  };

  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) return;
    const headers = [
      'Transaction ID',
      'Part',
      'Type',
      'Quantity',
      'Previous Stock',
      'Updated Stock',
      'Mould',
      'Issued To / Reference',
      'Purpose',
      'Date',
      'Updated By',
    ];
    const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredTransactions.map((t) =>
      [
        t.transaction_code,
        t.part_name,
        t.transaction_type,
        t.quantity,
        t.previous_stock,
        t.updated_stock,
        t.mould_label,
        t.issued_to_reference,
        t.purpose,
        t.transaction_date,
        t.updated_by,
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mould-stock-history${selectedPartId ? `-part-${selectedPartId}` : ''}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems,
    setCurrentPage,
  } = usePagination(
    filteredTransactions,
    10,
    `${selectedPartId}|${searchQuery}|${typeFilter}|${fromDate}|${toDate}|${updatedByFilter}`
  );

  return (
    <div className="space-y-4">
      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-[#feeceb] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-[#b91c1c]">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </span>
          <button
            type="button"
            onClick={() => fetchTransactions()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-[#b91c1c] text-xs font-bold cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Active Part Filter Banner (Clear Filter / Show All Parts) */}
      {selectedPartId && (
        <div className="print:hidden rounded-2xl border border-[#a7f3d0] bg-[#ecfdf5] px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-[#059669]">
          <span>
            Showing stock history for:{' '}
            <strong>{selectedPartLabel || `Part #${selectedPartId}`}</strong>
          </span>
          <button
            type="button"
            onClick={onClearPartFilter}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#a7f3d0] hover:bg-[#d1fae5] text-[#059669] text-xs font-bold cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear Filter / Show All Parts</span>
          </button>
        </div>
      )}

      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mould Stock History
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Live audit log of mould spare part additions, deductions, and
                adjustments
              </p>
            </div>

            <div className="print:hidden ml-auto flex flex-wrap items-center gap-2 shrink-0">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] text-[#334155] text-xs font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                disabled={isLoading}
                onClick={() => fetchTransactions()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] text-[#334155] text-xs font-bold cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                disabled={filteredTransactions.length === 0}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] disabled:opacity-50 text-[#334155] text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>

          {/* Filter Row */}
          <div className="print:hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-1">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search part, mould, ref..."
              className="w-full"
            />
            <select
              value={selectedPartId}
              onChange={(e) =>
                typeof onSelectPartId === 'function' &&
                onSelectPartId(e.target.value)
              }
              aria-label="Filter by Spare Part"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a]"
            >
              <option value="">All Spare Parts</option>
              {parts.map((p) => (
                <option key={p.part_id} value={p.part_id}>
                  {p.partCode} — {p.partName}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by Transaction Type"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a]"
            >
              <option value="">All Types</option>
              <option value="IN">IN / ADD</option>
              <option value="OUT">OUT / DEDUCT</option>
              <option value="ADJUST">ADJUSTMENT</option>
            </select>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From Date"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a]"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To Date"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a]"
            />
            <input
              type="text"
              value={updatedByFilter}
              onChange={(e) => setUpdatedByFilter(e.target.value)}
              placeholder="Performed / Updated By..."
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a]"
            />
          </div>
        </div>

        {/* Exact 11-Column Stock History Table Matching Maintenance ("Machine" -> "Mould") */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="py-3.5 px-4 whitespace-nowrap">
                  Transaction ID
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">Part</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Type</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Quantity</th>
                <th className="py-3.5 px-4 whitespace-nowrap">
                  Previous Stock
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">Updated Stock</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Mould</th>
                <th className="py-3.5 px-4 whitespace-nowrap">
                  Issued To / Reference
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">Purpose</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Date</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Updated By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-xs">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={11}
                    className="py-12 text-center text-xs font-semibold text-[#64748b]"
                  >
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
                      <span>Loading stock history from server...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={11}
                    className="py-12 text-center text-xs font-semibold text-[#64748b]"
                  >
                    {hasActiveFilters
                      ? 'No stock history found for the selected filters.'
                      : 'No mould stock transactions recorded yet.'}
                  </td>
                </tr>
              ) : (
                paginatedItems.map((txn) => (
                  <tr
                    key={txn.transaction_id}
                    className="hover:bg-[#f8fafc] transition-colors"
                  >
                    <td className="py-3 px-4 font-bold text-[#059669] whitespace-nowrap">
                      {txn.transaction_code}
                    </td>
                    <td className="py-3 px-4 font-bold text-[#0f172a]">
                      {txn.part_name}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold ${getTypeBadgeStyle(txn.transaction_type)}`}
                      >
                        {txn.transaction_type}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-extrabold text-[#0f172a]">
                      {txn.quantity}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#475569]">
                      {txn.previous_stock}
                    </td>
                    <td className="py-3 px-4 font-bold text-[#0f172a]">
                      {txn.updated_stock}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#334155]">
                      {txn.mould_label}
                    </td>
                    <td className="py-3 px-4 text-[#475569]">
                      {txn.issued_to_reference}
                    </td>
                    <td className="py-3 px-4 text-[#475569]">{txn.purpose}</td>
                    <td className="py-3 px-4 whitespace-nowrap text-[#475569]">
                      {txn.transaction_date || '—'}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#334155] whitespace-nowrap">
                      {txn.updated_by}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          startItem={startItem}
          endItem={endItem}
          onPageChange={setCurrentPage}
        />
      </section>
    </div>
  );
};

export default MouldStockHistory;
