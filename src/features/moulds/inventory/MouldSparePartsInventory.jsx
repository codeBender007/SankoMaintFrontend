import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Edit3,
  History,
  Loader2,
  Package,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import Modal from '../../../components/common/Modal';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { useAuth } from '../../../context/AuthContext';
import { usePagination } from '../../../hooks/usePagination';
import {
  adjustMouldSparePartStock,
  createMouldSparePart,
  createMouldStockTransaction,
  deleteMouldSparePart,
  extractMouldApiError,
  getMouldSparePartById,
  listMouldSpareParts,
  updateMouldSparePart,
} from '../services/mouldSparePartsApi';
import MouldStockHistory from './MouldStockHistory';

const EMPTY_PART_FORM = {
  partName: '',
  uom: 'Nos',
  minStockLevel: '5',
  maxStockLevel: '20',
  availableStock: '0',
  reorderLevel: '',
  leadTime: '',
  storageLocation: '',
  unitPrice: '',
};

const MouldSparePartsInventory = () => {
  const { user, activeRole, hasPermission } = useAuth();

  // Single unified page with 2 tabs: 'parts' | 'history'
  const [activeTab, setActiveTab] = useState('parts');
  const [historyPartId, setHistoryPartId] = useState('');
  const [historyPartLabel, setHistoryPartLabel] = useState('');
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const normalizedRole = String(activeRole || user?.role || '')
    .trim()
    .toLowerCase();
  const isAdmin =
    normalizedRole === 'admin' ||
    hasPermission('admin.manage_users') ||
    hasPermission('admin.manage_roles');
  const canAddPart = isAdmin || hasPermission('inventory.add_spare_parts');
  const canEditPart = isAdmin || hasPermission('inventory.edit_spare_parts');

  const [parts, setParts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Add / Edit Part Modal
  const [isPartModalOpen, setIsPartModalOpen] = useState(false);
  const [editingPartId, setEditingPartId] = useState(null);
  const [partForm, setPartForm] = useState(EMPTY_PART_FORM);
  const [isSavingPart, setIsSavingPart] = useState(false);
  const [partFormError, setPartFormError] = useState('');

  // Stock In / Out / Adjust Modal
  const [adjustingPart, setAdjustingPart] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    transactionType: 'IN',
    quantity: '',
    reference: '',
    purpose: '',
  });
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState('');

  // Delete Confirmation Modal
  const [deletingPart, setDeletingPart] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchParts = useCallback(async ({ signal } = {}) => {
    setIsLoading(true);
    setLoadError('');
    try {
      const res = await listMouldSpareParts({ page: 1, pageSize: 500, signal });
      if (!signal?.aborted) {
        setParts(res.items);
      }
    } catch (err) {
      if (err?.isAborted || err?.name === 'AbortError' || signal?.aborted) {
        return;
      }
      setLoadError(
        extractMouldApiError(
          err,
          'Unable to load mould spare parts from the server.'
        )
      );
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;
    (async () => {
      try {
        const res = await listMouldSpareParts({
          page: 1,
          pageSize: 500,
          signal: controller.signal,
        });
        if (isMounted && !controller.signal.aborted) {
          setParts(res.items);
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
              'Unable to load mould spare parts from the server.'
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
  }, []);

  const kpis = useMemo(() => {
    const totalParts = parts.length;
    const lowStock = parts.filter((p) => p.status === 'Low Stock').length;
    const outOfStock = parts.filter((p) => p.status === 'Out of Stock').length;
    const totalStockValue = parts.reduce(
      (acc, p) =>
        acc + Number(p.availableStock || 0) * Number(p.unitPrice || 0),
      0
    );
    const totalUnits = parts.reduce(
      (acc, p) => acc + Number(p.availableStock || 0),
      0
    );
    return { totalParts, lowStock, outOfStock, totalStockValue, totalUnits };
  }, [parts]);

  const filteredParts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parts.filter((p) => {
      if (categoryFilter && p.category !== categoryFilter) return false;
      if (statusFilter && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(p.partCode || '').toLowerCase().includes(q) ||
        String(p.partName || '').toLowerCase().includes(q) ||
        String(p.storageLocation || '').toLowerCase().includes(q) ||
        String(p.uom || '').toLowerCase().includes(q)
      );
    });
  }, [parts, searchQuery, categoryFilter, statusFilter]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || categoryFilter || statusFilter
  );

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedParts,
    setCurrentPage,
  } = usePagination(
    filteredParts,
    10,
    `${searchQuery}|${categoryFilter}|${statusFilter}`
  );

  const handleOpenAddModal = () => {
    setEditingPartId(null);
    setPartForm(EMPTY_PART_FORM);
    setPartFormError('');
    setIsPartModalOpen(true);
  };

  const handleOpenEditModal = async (part) => {
    setEditingPartId(part.part_id);
    setPartForm({
      partName: part.partName || '',
      uom: part.uom || 'Nos',
      minStockLevel: String(part.minStockLevel ?? 0),
      maxStockLevel: String(part.maxStockLevel ?? 0),
      availableStock: String(part.availableStock ?? 0),
      reorderLevel:
        part.reorderLevel !== null && part.reorderLevel !== undefined
          ? String(part.reorderLevel)
          : '',
      leadTime: part.leadTime || '',
      storageLocation: part.storageLocation || '',
      unitPrice: part.unitPrice ? String(part.unitPrice) : '',
    });
    setPartFormError('');
    setIsPartModalOpen(true);

    try {
      const fresh = await getMouldSparePartById(part.part_id);
      if (fresh) {
        setPartForm({
          partName: fresh.partName || '',
          uom: fresh.uom || 'Nos',
          minStockLevel: String(fresh.minStockLevel ?? 0),
          maxStockLevel: String(fresh.maxStockLevel ?? 0),
          availableStock: String(fresh.availableStock ?? 0),
          reorderLevel:
            fresh.reorderLevel !== null && fresh.reorderLevel !== undefined
              ? String(fresh.reorderLevel)
              : '',
          leadTime: fresh.leadTime || '',
          storageLocation: fresh.storageLocation || '',
          unitPrice: fresh.unitPrice ? String(fresh.unitPrice) : '',
        });
      }
    } catch {
      // Safe fallback: keep row values already loaded in form
    }
  };

  const handleSavePart = async (e) => {
    e.preventDefault();
    if (isSavingPart) return;
    if (!partForm.partName.trim()) {
      setPartFormError('Part Name is required.');
      return;
    }

    setIsSavingPart(true);
    setPartFormError('');
    try {
      const payload = {
        part_name: partForm.partName.trim(),
        uom: partForm.uom.trim() || 'Nos',
        min_stock_level: Number(partForm.minStockLevel || 0),
        max_stock_level: Number(partForm.maxStockLevel || 0),
        available_stock: Number(partForm.availableStock || 0),
        reorder_level:
          partForm.reorderLevel !== '' ? Number(partForm.reorderLevel) : null,
        lead_time: partForm.leadTime.trim() || null,
        storage_location: partForm.storageLocation.trim() || null,
        unit_price: partForm.unitPrice !== '' ? Number(partForm.unitPrice) : 0,
      };

      const res =
        editingPartId !== null
          ? await updateMouldSparePart(editingPartId, payload)
          : await createMouldSparePart(payload);

      setIsPartModalOpen(false);
      setFeedbackBanner({
        type: 'success',
        message: res.message || 'Mould spare part saved.',
      });
      setHistoryRefreshKey((k) => k + 1);
      await fetchParts();
    } catch (err) {
      setPartFormError(
        extractMouldApiError(err, 'Failed to save mould spare part.')
      );
    } finally {
      setIsSavingPart(false);
    }
  };

  const handleConfirmAdjust = async (e) => {
    e.preventDefault();
    if (!adjustingPart || isAdjusting) return;

    const qty = Number(adjustForm.quantity);
    if (!qty || Number.isNaN(qty) || qty <= 0) {
      setAdjustError('Please enter a positive quantity.');
      return;
    }

    setIsAdjusting(true);
    setAdjustError('');
    try {
      const payload = {
        transaction_type: adjustForm.transactionType,
        quantity: qty,
        issued_to_reference: adjustForm.reference.trim() || null,
        purpose: adjustForm.purpose.trim() || null,
      };
      const res =
        adjustForm.transactionType === 'ADJUST'
          ? await adjustMouldSparePartStock(adjustingPart.part_id, payload)
          : await createMouldStockTransaction(adjustingPart.part_id, payload);
      setAdjustingPart(null);
      setFeedbackBanner({
        type: 'success',
        message: res.message || 'Stock adjusted successfully.',
      });
      setHistoryRefreshKey((k) => k + 1);
      await fetchParts();
    } catch (err) {
      setAdjustError(extractMouldApiError(err, 'Failed to update stock.'));
    } finally {
      setIsAdjusting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPart || isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      const res = await deleteMouldSparePart(deletingPart.part_id);
      setDeletingPart(null);
      setFeedbackBanner({
        type: 'success',
        message: res.message || 'Mould spare part deleted.',
      });
      setHistoryRefreshKey((k) => k + 1);
      await fetchParts();
    } catch (err) {
      setDeleteError(
        extractMouldApiError(err, 'Failed to delete mould spare part.')
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`rounded-2xl border px-5 py-3 flex items-center justify-between gap-3 text-xs font-semibold ${
            feedbackBanner.type === 'error'
              ? 'bg-[#feeceb] border-red-200 text-[#b91c1c]'
              : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackBanner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs font-bold opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Load Error Banner */}
      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-[#feeceb] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-[#b91c1c]">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </span>
          <button
            type="button"
            onClick={() => fetchParts()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-[#b91c1c] text-xs font-bold cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Total Parts
            </p>
            <p className="text-2xl font-extrabold text-[#0f172a] mt-1">
              {isLoading ? '—' : kpis.totalParts}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Low Stock (Critical)
            </p>
            <p className="text-2xl font-extrabold text-[#c2410c] mt-1">
              {isLoading ? '—' : kpis.lowStock}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#fff7ed] text-[#c2410c] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Out of Stock
            </p>
            <p className="text-2xl font-extrabold text-[#b91c1c] mt-1">
              {isLoading ? '—' : kpis.outOfStock}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#fef2f2] text-[#b91c1c] flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Total Stock Value
            </p>
            <p className="text-2xl font-extrabold text-[#047857] mt-1">
              {isLoading
                ? '—'
                : kpis.totalStockValue > 0
                  ? `₹${kpis.totalStockValue.toLocaleString()}`
                  : `${kpis.totalUnits} Units`}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#ecfdf5] text-[#047857] text-[11px] font-bold">
            Live
          </span>
        </div>
      </section>

      {/* 2-Tab Switcher (Exact Maintenance Parity: Spare Parts | Stock History) */}
      <div className="print:hidden bg-white rounded-2xl border border-[#edf1f7] p-2 shadow-[0_2px_12px_rgba(15,23,42,0.03)] inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('parts')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'parts'
              ? 'bg-[#0c1bd6] text-white shadow-[0_4px_12px_rgba(12,27,214,0.22)]'
              : 'text-[#475569] hover:bg-[#f4f7fb] hover:text-[#0f172a]'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Spare Parts</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'history'
              ? 'bg-[#0c1bd6] text-white shadow-[0_4px_12px_rgba(12,27,214,0.22)]'
              : 'text-[#475569] hover:bg-[#f4f7fb] hover:text-[#0f172a]'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Stock History</span>
        </button>
      </div>

      {activeTab === 'history' ? (
        <MouldStockHistory
          parts={parts}
          selectedPartId={historyPartId}
          selectedPartLabel={historyPartLabel}
          refreshKey={historyRefreshKey}
          onSelectPartId={(nextId) => {
            setHistoryPartId(nextId);
            const matched = parts.find(
              (p) => String(p.part_id) === String(nextId)
            );
            setHistoryPartLabel(
              matched ? `${matched.partCode} — ${matched.partName}` : ''
            );
          }}
          onClearPartFilter={() => {
            setHistoryPartId('');
            setHistoryPartLabel('');
          }}
        />
      ) : (
        <>
      {/* Main Spare Parts Table Card (Exact Maintenance STD/MNT/F02 Layout) */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mould Spare Parts Inventory
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Track mould spare parts stock levels, reorder alerts, and stock
                movements (STD/MNT/F02)
              </p>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#0c1bd6] hover:text-[#0c1bd6] text-[#334155] text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => fetchParts()}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#0c1bd6] hover:text-[#0c1bd6] disabled:opacity-60 text-[#334155] text-xs font-bold cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
              {canAddPart && (
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Spare Part</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search Part ID, Part Name, Storage Location..."
                className="w-full sm:w-80"
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by Category"
                className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a]"
              >
                <option value="">All Categories</option>
                <option value="Critical">Critical</option>
                <option value="Non-Critical">Non-Critical</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by Stock Status"
                className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a]"
              >
                <option value="">All Statuses</option>
                <option value="In Stock">In Stock</option>
                <option value="Low Stock">Low Stock</option>
                <option value="Out of Stock">Out of Stock</option>
              </select>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('');
                    setStatusFilter('');
                  }}
                  className="inline-flex items-center gap-1 px-3 h-9 rounded-xl border border-[#d6deeb] bg-white text-xs font-bold text-[#334155] hover:text-[#0c1bd6] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-xs font-bold self-start lg:self-auto">
              {filteredParts.length} Parts Listed
            </span>
          </div>
        </div>

        {/* Exact 12-Column Two-Row Table Header Matching Maintenance */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#e2e8f0] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th
                  rowSpan={2}
                  className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]"
                >
                  PART ID
                </th>
                <th
                  rowSpan={2}
                  className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]"
                >
                  PART NAME
                </th>
                <th
                  rowSpan={2}
                  className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]"
                >
                  CATEGORY
                </th>
                <th
                  rowSpan={2}
                  className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]"
                >
                  UOM
                </th>
                <th className="py-2 px-3 text-center whitespace-nowrap border-r border-[#e2e8f0] bg-[#f1f5f9]/70">
                  MIN
                </th>
                <th className="py-2 px-3 text-center whitespace-nowrap border-r border-[#e2e8f0] bg-[#f1f5f9]/70">
                  MAX
                </th>
                <th className="py-2 px-3 text-center whitespace-nowrap border-r border-[#e2e8f0] bg-[#f1f5f9]/70">
                  AVAILABLE
                </th>
                <th
                  rowSpan={2}
                  className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]"
                >
                  REORDER LEVEL
                </th>
                <th
                  rowSpan={2}
                  className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]"
                >
                  LEAD TIME
                </th>
                <th
                  rowSpan={2}
                  className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]"
                >
                  STORAGE LOCATION
                </th>
                <th
                  rowSpan={2}
                  className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]"
                >
                  STATUS
                </th>
                <th
                  rowSpan={2}
                  className="py-3 px-4 text-right whitespace-nowrap align-middle"
                >
                  ACTIONS
                </th>
              </tr>
              <tr className="bg-[#f1f5f9] border-b border-[#e2e8f0] text-[11px] font-extrabold text-[#334155] uppercase">
                <th className="py-1.5 px-3 text-center whitespace-nowrap border-r border-[#e2e8f0]">
                  A
                </th>
                <th className="py-1.5 px-3 text-center whitespace-nowrap border-r border-[#e2e8f0]">
                  B
                </th>
                <th className="py-1.5 px-3 text-center whitespace-nowrap border-r border-[#e2e8f0]">
                  C
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-xs">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={12}
                    className="py-12 text-center text-xs font-semibold text-[#64748b]"
                  >
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
                      <span>Loading mould spare parts from server...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedParts.length === 0 ? (
                <tr>
                  <td
                    colSpan={12}
                    className="py-12 text-center text-xs font-semibold text-[#64748b]"
                  >
                    {hasActiveFilters
                      ? 'No mould spare parts match the current filters.'
                      : 'No mould spare parts registered yet.'}
                  </td>
                </tr>
              ) : (
                paginatedParts.map((part) => (
                  <tr
                    key={part.part_id}
                    className="hover:bg-[#f8fafc] transition-colors"
                  >
                    <td className="py-3 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                      {part.partCode}
                    </td>
                    <td className="py-3 px-4 font-bold text-[#0f172a]">
                      {part.partName}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          part.category === 'Critical'
                            ? 'bg-[#fee2e2] text-[#b91c1c]'
                            : 'bg-[#eef4ff] text-[#0c1bd6]'
                        }`}
                      >
                        {part.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#475569] whitespace-nowrap">
                      {part.uom}
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-[#334155]">
                      {part.minStockLevel}
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-[#334155]">
                      {part.maxStockLevel}
                    </td>
                    <td className="py-3 px-3 text-center font-extrabold text-[#0f172a]">
                      {part.availableStock}
                    </td>
                    <td className="py-3 px-4 text-center font-semibold text-[#475569]">
                      {part.reorderLevel ?? '—'}
                    </td>
                    <td className="py-3 px-4 text-[#475569] whitespace-nowrap">
                      {part.leadTime || '—'}
                    </td>
                    <td className="py-3 px-4 text-[#475569] whitespace-nowrap">
                      {part.storageLocation || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          part.status === 'Out of Stock'
                            ? 'bg-[#fef2f2] text-[#b91c1c]'
                            : part.status === 'Low Stock'
                              ? 'bg-[#fff7ed] text-[#c2410c]'
                              : 'bg-[#ecfdf5] text-[#047857]'
                        }`}
                      >
                        {part.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setHistoryPartId(String(part.part_id));
                            setHistoryPartLabel(
                              `${part.partCode} — ${part.partName}`
                            );
                            setActiveTab('history');
                          }}
                          title="View Stock History"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#d6deeb] bg-white hover:border-[#0c1bd6] hover:text-[#0c1bd6] text-[#334155] text-[11px] font-bold cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>View Stock History</span>
                        </button>
                        {canEditPart && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustError('');
                                setAdjustForm({
                                  transactionType: 'IN',
                                  quantity: '',
                                  reference: '',
                                  purpose: '',
                                });
                                setAdjustingPart(part);
                              }}
                              title="Stock In / Out / Adjust"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#c7d7fe] bg-[#eef4ff] hover:bg-[#dbeafe] text-[#0c1bd6] text-[11px] font-bold cursor-pointer"
                            >
                              <ArrowUpDown className="w-3.5 h-3.5" />
                              <span>Stock</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(part)}
                              title="Edit Part"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#d6deeb] bg-white hover:border-[#0c1bd6] text-[#334155] hover:text-[#0c1bd6] text-[11px] font-bold cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError('');
                              setDeletingPart(part);
                            }}
                            title="Delete Part"
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#fecaca] bg-[#fff5f5] hover:bg-[#feeceb] text-[#b91c1c] text-[11px] font-bold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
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
        </>
      )}

      {/* Add / Edit Spare Part Modal */}
      <Modal
        isOpen={isPartModalOpen}
        onClose={() => !isSavingPart && setIsPartModalOpen(false)}
        title={
          editingPartId !== null
            ? 'Edit Mould Spare Part'
            : 'Add Mould Spare Part'
        }
        subtitle="Manage mould spare part stock thresholds and location"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSavePart} className="p-6 space-y-4">
          {partFormError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{partFormError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">
              Part Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              disabled={isSavingPart}
              value={partForm.partName}
              onChange={(e) =>
                setPartForm((p) => ({ ...p, partName: e.target.value }))
              }
              placeholder="e.g. Ejector Pin 6mm"
              className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                UOM
              </label>
              <input
                type="text"
                disabled={isSavingPart}
                value={partForm.uom}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, uom: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Min (A)
              </label>
              <input
                type="number"
                min="0"
                disabled={isSavingPart}
                value={partForm.minStockLevel}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, minStockLevel: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Max (B)
              </label>
              <input
                type="number"
                min="0"
                disabled={isSavingPart}
                value={partForm.maxStockLevel}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, maxStockLevel: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Available (C)
              </label>
              <input
                type="number"
                min="0"
                disabled={isSavingPart}
                value={partForm.availableStock}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, availableStock: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Reorder Level
              </label>
              <input
                type="number"
                min="0"
                disabled={isSavingPart}
                value={partForm.reorderLevel}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, reorderLevel: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Lead Time
              </label>
              <input
                type="text"
                disabled={isSavingPart}
                value={partForm.leadTime}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, leadTime: e.target.value }))
                }
                placeholder="e.g. 7 Days"
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Storage Location
              </label>
              <input
                type="text"
                disabled={isSavingPart}
                value={partForm.storageLocation}
                onChange={(e) =>
                  setPartForm((p) => ({
                    ...p,
                    storageLocation: e.target.value,
                  }))
                }
                placeholder="e.g. Rack M-02"
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isSavingPart}
              onClick={() => setIsPartModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white text-[#475569] text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingPart}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {isSavingPart && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {editingPartId !== null ? 'Save Changes' : 'Add Spare Part'}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock In / Out / Adjust Modal */}
      <Modal
        isOpen={Boolean(adjustingPart)}
        onClose={() => !isAdjusting && setAdjustingPart(null)}
        title="Stock In / Out / Adjust"
        subtitle={
          adjustingPart
            ? `${adjustingPart.partCode} — ${adjustingPart.partName} (Available: ${adjustingPart.availableStock})`
            : ''
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmAdjust} className="p-6 space-y-4">
          {adjustError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{adjustError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Transaction Type
              </label>
              <select
                disabled={isAdjusting}
                value={adjustForm.transactionType}
                onChange={(e) =>
                  setAdjustForm((p) => ({
                    ...p,
                    transactionType: e.target.value,
                  }))
                }
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-bold"
              >
                <option value="IN">Stock IN (Add)</option>
                <option value="OUT">Stock OUT (Deduct)</option>
                <option value="ADJUST">Adjustment</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Quantity <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                disabled={isAdjusting}
                value={adjustForm.quantity}
                onChange={(e) => {
                  setAdjustError('');
                  setAdjustForm((p) => ({ ...p, quantity: e.target.value }));
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">
              Issued To / Reference
            </label>
            <input
              type="text"
              disabled={isAdjusting}
              value={adjustForm.reference}
              onChange={(e) =>
                setAdjustForm((p) => ({ ...p, reference: e.target.value }))
              }
              placeholder="e.g. Mould Breakdown MBD-2026-001"
              className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">
              Purpose / Remarks
            </label>
            <input
              type="text"
              disabled={isAdjusting}
              value={adjustForm.purpose}
              onChange={(e) =>
                setAdjustForm((p) => ({ ...p, purpose: e.target.value }))
              }
              className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isAdjusting}
              onClick={() => setAdjustingPart(null)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white text-[#475569] text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isAdjusting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {isAdjusting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Update Stock</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Soft-Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingPart)}
        onClose={() => !isDeleting && setDeletingPart(null)}
        title="Delete Mould Spare Part"
        subtitle="Confirm soft-delete of spare part"
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4">
          {deleteError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{deleteError}</span>
            </div>
          )}
          <p className="text-xs text-[#334155]">
            Are you sure you want to delete{' '}
            <strong className="text-[#0f172a]">
              {deletingPart?.partCode} — {deletingPart?.partName}
            </strong>
            ?
          </p>
          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setDeletingPart(null)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white text-[#475569] text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Delete Part</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MouldSparePartsInventory;
