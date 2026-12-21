import { useState } from 'react';
import {
  AlertCircle,
  Clock,
  Plus,
  Edit3,
  Trash2,
  RotateCcw,
  RefreshCw,
  Loader2,
  History,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInventory } from '../../context/InventoryContext';
import { useNotifications } from '../../context/NotificationContext';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import SearchInput from '../../components/common/SearchInput';
import TablePagination from '../../components/common/TablePagination';
import { usePagination } from '../../hooks/usePagination';
import { extractSparePartApiError } from './inventoryService';
import {
  SPARE_PART_STATUSES,
  STOCK_STATUS_VARIANTS,
  normalizeStockStatus,
} from './inventoryData';

const REMIND_LATER_MS = 30 * 60 * 1000;
const getCurrentTimestampMs = () => Date.now();

const SEVERITY_RANK = {
  Critical: 1,
  'Out of Stock': 2,
};

const SparePartsInventory = () => {
  const { activeRole, user, hasPermission } = useAuth();
  const {
    spareParts,
    transactions,
    isSparePartsLoading,
    sparePartsError,
    isTransactionsLoading,
    transactionsError,
    refreshSpareParts,
    refreshTransactions,
    fetchSparePartById,
    createSparePart,
    updateSparePart,
    deleteSparePart,
  } = useInventory();
  const { notify } = useNotifications();

  const [reorderAlertState, setReorderAlertState] = useState({});
  const [isManualAlertOpen, setIsManualAlertOpen] = useState(false);
  const [nowMs, setNowMs] = useState(getCurrentTimestampMs);

  // Active tab: 'parts' (Spare Parts List) | 'history' (Stock History)
  const [activeTab, setActiveTab] = useState('parts');

  // Spare parts filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');

  // Transaction history filters
  const [txnSearch, setTxnSearch] = useState('');
  const [txnTypeFilter, setTxnTypeFilter] = useState('All Types');
  const [txnPartFilter, setTxnPartFilter] = useState('All Parts');

  // Add / Edit / Delete Spare Part Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isSavingPart, setIsSavingPart] = useState(false);
  const [partFormError, setPartFormError] = useState('');
  const [deletingPart, setDeletingPart] = useState(null);
  const [isDeletingPart, setIsDeletingPart] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [partForm, setPartForm] = useState({
    partId: '',
    partName: '',
    availableStock: 10,
    minStockLevel: 5,
    maxStockLevel: 20,
    status: 'In Stock',
  });

  const currentUserName = user?.fullName || user?.name || 'Admin';
  const isTechnician = activeRole === 'Technician';

  const canAddPart = hasPermission('inventory.add_spare_parts');
  const canEditPart = hasPermission('inventory.edit_spare_parts');
  const canReceiveStockAlerts = canAddPart || canEditPart;

  // Normalize status strictly to Critical | In Stock | Out of Stock
  const partsWithStatus = spareParts.map((part) => ({
    ...part,
    stockStatus: normalizeStockStatus(
      part.status,
      part.availableStock,
      part.minStockLevel
    ),
  }));

  // Summary counts for the 3 statuses
  const inStockCount = partsWithStatus.filter(
    (p) => p.stockStatus === 'In Stock'
  ).length;
  const criticalCount = partsWithStatus.filter(
    (p) => p.stockStatus === 'Critical'
  ).length;
  const outOfStockCount = partsWithStatus.filter(
    (p) => p.stockStatus === 'Out of Stock'
  ).length;

  // Alert items (Critical & Out of Stock only)
  const alertParts = partsWithStatus.filter(
    (p) => p.stockStatus === 'Critical' || p.stockStatus === 'Out of Stock'
  );

  const pendingAutoAlertParts = canReceiveStockAlerts
    ? alertParts.filter((part) => {
        const entry = reorderAlertState[String(part.partId)];
        const currentRank = SEVERITY_RANK[part.stockStatus] || 0;
        if (!entry) return true;
        if (entry.acknowledged) {
          const ackRank = SEVERITY_RANK[entry.acknowledgedSeverity] || 0;
          return currentRank > ackRank;
        }
        if (entry.remindUntil && nowMs < entry.remindUntil) {
          const lastRank = SEVERITY_RANK[entry.lastSeverity] || 0;
          return currentRank > lastRank;
        }
        return true;
      })
    : [];

  const isStockAlertModalOpen =
    canReceiveStockAlerts &&
    !isSparePartsLoading &&
    (pendingAutoAlertParts.length > 0 ||
      (isManualAlertOpen && alertParts.length > 0));

  const modalAlertParts =
    pendingAutoAlertParts.length > 0 ? pendingAutoAlertParts : alertParts;

  const reconcileAlertForPart = (part) => {
    if (!part || part.partId == null) return;
    const key = String(part.partId);
    const nextStatus = normalizeStockStatus(
      part.status,
      part.availableStock,
      part.minStockLevel
    );
    const nextRank = SEVERITY_RANK[nextStatus] || 0;
    setNowMs(getCurrentTimestampMs());
    setReorderAlertState((prev) => {
      const existing = prev[key];
      if (nextRank === 0) {
        if (!existing) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      const prevRank = SEVERITY_RANK[existing?.lastSeverity] || 0;
      if (existing && nextRank > prevRank) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return prev;
    });
  };

  const handleAcknowledgeAlerts = (partsToAck) => {
    if (!canReceiveStockAlerts || !partsToAck || partsToAck.length === 0) return;
    setNowMs(getCurrentTimestampMs());
    setReorderAlertState((prev) => {
      const next = { ...prev };
      partsToAck.forEach((part) => {
        next[String(part.partId)] = {
          acknowledged: true,
          acknowledgedSeverity: part.stockStatus,
          remindUntil: null,
          lastSeverity: part.stockStatus,
        };
      });
      return next;
    });
    if (partsToAck.length >= modalAlertParts.length) {
      setIsManualAlertOpen(false);
    }
  };

  const handleRemindLaterAlerts = (partsToSnooze) => {
    if (!canReceiveStockAlerts) return;
    const currentMs = getCurrentTimestampMs();
    const remindUntil = currentMs + REMIND_LATER_MS;
    setNowMs(currentMs);
    if (partsToSnooze && partsToSnooze.length > 0) {
      setReorderAlertState((prev) => {
        const next = { ...prev };
        partsToSnooze.forEach((part) => {
          const key = String(part.partId);
          const existing = prev[key];
          if (
            existing?.acknowledged &&
            (SEVERITY_RANK[existing.acknowledgedSeverity] || 0) >=
              (SEVERITY_RANK[part.stockStatus] || 0)
          ) {
            return;
          }
          next[key] = {
            acknowledged: false,
            acknowledgedSeverity: null,
            remindUntil,
            lastSeverity: part.stockStatus,
          };
        });
        return next;
      });
    }
    setIsManualAlertOpen(false);
  };

  // Filtered spare parts
  const filteredParts = partsWithStatus.filter((part) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      String(part.partId ?? '')
        .toLowerCase()
        .includes(q) ||
      String(part.partName || '')
        .toLowerCase()
        .includes(q);
    const matchesStatus =
      statusFilter === 'All Status' || part.stockStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Role-scoped & filtered transactions
  const visibleTransactions = transactions.filter((txn) => {
    if (isTechnician) {
      const ownRecord =
        String(txn.party || '').includes(currentUserName) ||
        txn.updatedBy === currentUserName;
      if (!ownRecord) return false;
    }
    const q = txnSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      String(txn.transactionId || '').toLowerCase().includes(q) ||
      String(txn.partId ?? '').toLowerCase().includes(q) ||
      String(txn.partName || '').toLowerCase().includes(q) ||
      String(txn.party || '').toLowerCase().includes(q) ||
      String(txn.machine || '').toLowerCase().includes(q) ||
      String(txn.purpose || '').toLowerCase().includes(q) ||
      String(txn.updatedBy || '').toLowerCase().includes(q);
    const matchesType =
      txnTypeFilter === 'All Types' || txn.transactionType === txnTypeFilter;
    const matchesPart =
      txnPartFilter === 'All Parts' ||
      String(txn.partId ?? '') === String(txnPartFilter);

    return matchesSearch && matchesType && matchesPart;
  });

  const partsPagination = usePagination(
    filteredParts,
    10,
    `${activeRole}|${searchQuery}|${statusFilter}`
  );

  const txnPagination = usePagination(
    visibleTransactions,
    10,
    `${activeRole}|${txnSearch}|${txnTypeFilter}|${txnPartFilter}`
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All Status');
  };

  const handleOpenAddModal = () => {
    if (!canAddPart) return;
    setIsEditMode(false);
    setPartFormError('');
    setPartForm({
      partId: '',
      partName: '',
      availableStock: 10,
      minStockLevel: 5,
      maxStockLevel: 20,
      status: 'In Stock',
    });
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = async (part) => {
    if (!canEditPart) return;
    setIsEditMode(true);
    setPartFormError('');
    setPartForm({
      partId: part.partId,
      partName: part.partName,
      availableStock: part.availableStock,
      minStockLevel: part.minStockLevel,
      maxStockLevel: part.maxStockLevel,
      status: part.stockStatus,
    });
    setIsFormModalOpen(true);

    // Sync latest server record via GET /api/spare-parts/{part_id}
    try {
      const fresh = await fetchSparePartById(part.partId);
      if (fresh) {
        setPartForm({
          partId: fresh.partId,
          partName: fresh.partName,
          availableStock: fresh.availableStock,
          minStockLevel: fresh.minStockLevel,
          maxStockLevel: fresh.maxStockLevel,
          status: normalizeStockStatus(
            fresh.status,
            fresh.availableStock,
            fresh.minStockLevel
          ),
        });
      }
    } catch {
      // Keep row values if background single-item refresh fails
    }
  };

  const handleConfirmDeletePart = async () => {
    if (!deletingPart || isDeletingPart || !canEditPart) return;
    const removed = deletingPart;
    setIsDeletingPart(true);
    setDeleteError('');
    try {
      await deleteSparePart(removed.partId);
      setReorderAlertState((prev) => {
        const key = String(removed.partId);
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setDeletingPart(null);
      notify({
        type: 'info',
        title: 'Spare Part Deleted',
        message: `Part #${removed.partId} (${removed.partName}) removed from inventory.`,
        roles: ['Admin', 'Engineer'],
        route: '/inventory/spare-parts',
      });
    } catch (err) {
      setDeleteError(
        extractSparePartApiError(err, 'Failed to delete spare part.')
      );
    } finally {
      setIsDeletingPart(false);
    }
  };

  const handlePartSubmit = async (e) => {
    e.preventDefault();
    if (isSavingPart) return;
    if (isEditMode && !canEditPart) return;
    if (!isEditMode && !canAddPart) return;

    const partName = partForm.partName.trim();
    const availableStock = Number(partForm.availableStock);
    const minStockLevel = Number(partForm.minStockLevel);
    const maxStockLevel = Number(partForm.maxStockLevel);

    if (!partName) {
      setPartFormError('Part Name is required.');
      return;
    }
    if (
      partForm.availableStock === '' ||
      Number.isNaN(availableStock) ||
      availableStock < 0 ||
      !Number.isInteger(availableStock)
    ) {
      setPartFormError('Available Stock must be a whole number (0 or greater).');
      return;
    }
    if (
      partForm.minStockLevel === '' ||
      Number.isNaN(minStockLevel) ||
      minStockLevel < 0 ||
      !Number.isInteger(minStockLevel)
    ) {
      setPartFormError('Min Stock must be a whole number (0 or greater).');
      return;
    }
    if (
      partForm.maxStockLevel === '' ||
      Number.isNaN(maxStockLevel) ||
      maxStockLevel < minStockLevel ||
      !Number.isInteger(maxStockLevel)
    ) {
      setPartFormError(
        'Max Stock must be a whole number greater than or equal to Min Stock.'
      );
      return;
    }
    if (!SPARE_PART_STATUSES.includes(partForm.status)) {
      setPartFormError('Please select a valid Status.');
      return;
    }

    setIsSavingPart(true);
    setPartFormError('');
    try {
      const payload = {
        PartName: partName,
        AvailableStock: availableStock,
        MinStock: minStockLevel,
        MaxStock: maxStockLevel,
        Status: partForm.status,
      };

      const res = isEditMode
        ? await updateSparePart(partForm.partId, payload)
        : await createSparePart(payload, currentUserName);

      if (res?.sparePart) {
        reconcileAlertForPart(res.sparePart);
      }
      setIsFormModalOpen(false);
      notify({
        type: 'success',
        title: isEditMode ? 'Spare Part Updated' : 'Spare Part Added',
        message:
          res?.message ||
          `${res?.sparePart?.partName || partName} ${
            isEditMode ? 'updated' : 'added to inventory'
          }.`,
        roles: ['Admin', 'Engineer'],
        route: '/inventory/spare-parts',
      });
    } catch (err) {
      setPartFormError(
        extractSparePartApiError(
          err,
          isEditMode
            ? 'Failed to update spare part.'
            : 'Failed to add spare part.'
        )
      );
    } finally {
      setIsSavingPart(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Clean Minimal Inventory Status Summary & Alert Bar (3 Statuses Only) */}
      <section className="bg-white border border-[#e2e8f0] rounded-xl px-4 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0f172a]">
            <span className="w-1.5 h-4 rounded-full bg-[#0c1bd6]" />
            <span>Stock Summary</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('parts');
                setStatusFilter(
                  statusFilter === 'In Stock' ? 'All Status' : 'In Stock'
                );
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === 'In Stock'
                  ? 'bg-[#f0fdf4] border-[#86efac] text-[#15803d]'
                  : 'bg-[#f8fafc] border-[#e2e8f0] text-[#334155] hover:border-[#cbd5e1]'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#16a34a]" />
              <span>In Stock</span>
              <span className="font-bold text-[#0f172a]">{inStockCount}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('parts');
                setStatusFilter(
                  statusFilter === 'Critical' ? 'All Status' : 'Critical'
                );
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === 'Critical'
                  ? 'bg-[#fffbeb] border-[#fcd34d] text-[#b45309]'
                  : 'bg-[#f8fafc] border-[#e2e8f0] text-[#334155] hover:border-[#cbd5e1]'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#d97706]" />
              <span>Critical</span>
              <span className="font-bold text-[#0f172a]">{criticalCount}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('parts');
                setStatusFilter(
                  statusFilter === 'Out of Stock' ? 'All Status' : 'Out of Stock'
                );
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === 'Out of Stock'
                  ? 'bg-[#fef2f2] border-[#fca5a5] text-[#b91c1c]'
                  : 'bg-[#f8fafc] border-[#e2e8f0] text-[#334155] hover:border-[#cbd5e1]'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#dc2626]" />
              <span>Out of Stock</span>
              <span className="font-bold text-[#0f172a]">{outOfStockCount}</span>
            </button>
          </div>
        </div>

        {canReceiveStockAlerts && alertParts.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-[#64748b] hidden sm:inline">
              {alertParts.length} item{alertParts.length > 1 ? 's' : ''} require
              review
            </span>
            <button
              type="button"
              onClick={() => setIsManualAlertOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-[#f8fafc] hover:bg-[#f1f5f9] border border-[#cbd5e1] text-[#0f172a] text-xs font-semibold transition-colors cursor-pointer"
            >
              View Alerts
            </button>
          </div>
        )}
      </section>

      {/* API Error Banner */}
      {sparePartsError && (
        <div className="p-3.5 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{sparePartsError}</span>
          </div>
          <button
            type="button"
            onClick={() => refreshSpareParts()}
            className="px-3 py-1 rounded-lg bg-white border border-[#fecaca] hover:bg-[#fee2e2] text-[#b91c1c] font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Tab Switcher + Refresh + Add Spare Part Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center bg-white border border-[#edf1f7] p-1 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.03)] gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('parts')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'parts'
                ? 'bg-[#0c1bd6] text-white shadow-[0_4px_12px_rgba(12,27,214,0.22)]'
                : 'text-[#475569] hover:text-[#0c1bd6] hover:bg-[#f3f6fb]'
            }`}
          >
            <span>Spare Parts List</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                activeTab === 'parts'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#eef4ff] text-[#0c1bd6]'
              }`}
            >
              {partsWithStatus.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('history');
              refreshTransactions();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'history'
                ? 'bg-[#0c1bd6] text-white shadow-[0_4px_12px_rgba(12,27,214,0.22)]'
                : 'text-[#475569] hover:text-[#0c1bd6] hover:bg-[#f3f6fb]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Stock History</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                activeTab === 'history'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#eef4ff] text-[#0c1bd6]'
              }`}
            >
              {visibleTransactions.length}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isSparePartsLoading || isTransactionsLoading}
            onClick={() => {
              refreshSpareParts();
              refreshTransactions();
            }}
            className="h-10 px-3.5 rounded-xl bg-white hover:bg-[#f8fafc] border border-[#d6deeb] text-[#334155] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                isSparePartsLoading || isTransactionsLoading
                  ? 'animate-spin text-[#0c1bd6]'
                  : ''
              }`}
            />
            <span>Refresh</span>
          </button>

          {canAddPart && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="h-10 px-4 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Spare Part</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: SPARE PARTS LIST */}
      {activeTab === 'parts' ? (
        <>
          {/* Search & Status Filter */}
          <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 flex-1 max-w-2xl">
                <div>
                  <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                    Search Spare Part
                  </label>
                  <SearchInput
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search by Part ID or Part Name..."
                    variant="bordered"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                    Status
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
                  >
                    <option value="All Status">All Status</option>
                    {SPARE_PART_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleResetFilters}
                className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            </div>
          </section>

          {/* Spare Parts List Table (6 Data Columns + Actions) */}
          <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
            <div className="p-6 border-b border-[#f1f5f9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#0f172a]">
                  Spare Parts List
                </h3>
                <p className="text-xs font-medium text-[#64748b] mt-0.5">
                  Live inventory stock levels, thresholds, and availability status
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-xs font-bold self-start sm:self-auto">
                {filteredParts.length} Parts Listed
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                    <th className="py-3.5 px-4">Part ID</th>
                    <th className="py-3.5 px-4">Part Name</th>
                    <th className="py-3.5 px-4">Available Stock</th>
                    <th className="py-3.5 px-4">Min Stock</th>
                    <th className="py-3.5 px-4">Max Stock</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                  {isSparePartsLoading && partsWithStatus.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 text-center text-xs font-semibold text-[#64748b]"
                      >
                        <div className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
                          <span>Loading spare parts from server...</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    <>
                      {partsPagination.paginatedItems.map((part) => (
                        <tr
                          key={part.partId}
                          className="hover:bg-[#f8fafc]/80 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                            {part.partId}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-[#0f172a]">
                            {part.partName}
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-[#0f172a] whitespace-nowrap">
                            {part.availableStock}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-[#64748b] whitespace-nowrap">
                            {part.minStockLevel}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-[#64748b] whitespace-nowrap">
                            {part.maxStockLevel}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <StatusBadge
                              status={part.stockStatus}
                              variant={
                                STOCK_STATUS_VARIANTS[part.stockStatus] || 'slate'
                              }
                              showDot
                            />
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                            {canEditPart ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(part)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteError('');
                                    setDeletingPart(part);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fef2f2] hover:bg-[#dc2626] text-[#dc2626] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              </>
                            ) : (
                              <span className="text-xs text-[#94a3b8]">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredParts.length === 0 && (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-10 text-center text-sm text-[#64748b]"
                          >
                            {partsWithStatus.length === 0
                              ? 'No spare parts found. Click "Add Spare Part" to create one.'
                              : 'No spare parts match your current search or filters.'}
                          </td>
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={partsPagination.currentPage}
              totalPages={partsPagination.totalPages}
              totalItems={partsPagination.totalItems}
              startItem={partsPagination.startItem}
              endItem={partsPagination.endItem}
              onPageChange={partsPagination.setCurrentPage}
            />
          </section>
        </>
      ) : (
        /* TAB 2: STOCK HISTORY */
        <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
          {transactionsError && (
            <div className="mx-6 mt-5 p-3.5 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{transactionsError}</span>
              </div>
              <button
                type="button"
                onClick={() => refreshTransactions()}
                className="px-3 py-1 rounded-lg bg-white border border-[#fecaca] hover:bg-[#fee2e2] text-[#b91c1c] font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          <div className="p-6 border-b border-[#f1f5f9] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <History className="w-5 h-5 text-[#0c1bd6] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-lg font-extrabold text-[#0f172a]">
                  Inventory Transaction History
                </h3>
                <p className="text-xs font-medium text-[#64748b] mt-0.5">
                  {isTechnician
                    ? `Showing your own stock records (${currentUserName})`
                    : 'Live server ledger of spare part additions, adjustments, and deductions'}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
              <div className="w-full sm:w-56">
                <SearchInput
                  value={txnSearch}
                  onChange={setTxnSearch}
                  placeholder="Search txn, part, machine..."
                  variant="bordered"
                />
              </div>
              <select
                value={txnPartFilter}
                onChange={(e) => setTxnPartFilter(e.target.value)}
                className="h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer max-w-[200px]"
              >
                <option value="All Parts">All Parts</option>
                {spareParts.map((p) => (
                  <option key={p.partId} value={String(p.partId)}>
                    #{p.partId} — {p.partName}
                  </option>
                ))}
              </select>
              <select
                value={txnTypeFilter}
                onChange={(e) => setTxnTypeFilter(e.target.value)}
                className="h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                <option value="All Types">All Types</option>
                <option value="Stock In">Stock In</option>
                <option value="Stock Out">Stock Out</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  <th className="py-3.5 px-4">Transaction ID</th>
                  <th className="py-3.5 px-4">Part</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">Quantity</th>
                  <th className="py-3.5 px-4">Previous Stock</th>
                  <th className="py-3.5 px-4">Updated Stock</th>
                  <th className="py-3.5 px-4">Machine</th>
                  <th className="py-3.5 px-4">Issued To / Reference</th>
                  <th className="py-3.5 px-4">Purpose</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Updated By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                {isTransactionsLoading && transactions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={11}
                      className="py-12 text-center text-xs font-semibold text-[#64748b]"
                    >
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
                        <span>Loading stock history from server...</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <>
                    {txnPagination.paginatedItems.map((txn) => (
                      <tr
                        key={txn.transaction_id ?? txn.transactionId}
                        className="hover:bg-[#f8fafc]/80 transition-colors"
                      >
                        <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                          {txn.transactionId}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#0f172a] whitespace-nowrap">
                          {txn.partId != null && (
                            <span className="mr-1.5 text-[11px] font-bold text-[#64748b]">
                              #{txn.partId}
                            </span>
                          )}
                          <span>{txn.partName}</span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusBadge
                            status={txn.transactionType}
                            variant={
                              txn.transactionType === 'Stock In'
                                ? 'green'
                                : 'orange'
                            }
                            showDot
                          />
                        </td>
                        <td className="py-3.5 px-4 font-extrabold text-[#0f172a] whitespace-nowrap">
                          {txn.transactionType === 'Stock In' ? '+' : '-'}
                          {txn.quantity}
                        </td>
                        <td className="py-3.5 px-4 text-[#64748b] font-semibold whitespace-nowrap">
                          {txn.previousStock}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-[#0f172a] whitespace-nowrap">
                          {txn.updatedStock}
                        </td>
                        <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">
                          {txn.machine}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-[#334155] whitespace-nowrap">
                          {txn.party}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="px-2.5 py-1 rounded-lg bg-[#f3f6fb] text-[#334155] text-xs font-bold">
                            {txn.purpose}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-[#64748b] whitespace-nowrap">
                          {txn.transactionDate}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-[#334155] whitespace-nowrap">
                          {txn.updatedBy}
                        </td>
                      </tr>
                    ))}
                    {visibleTransactions.length === 0 && (
                      <tr>
                        <td
                          colSpan={11}
                          className="py-10 text-center text-sm text-[#64748b]"
                        >
                          {transactions.length === 0
                            ? 'No spare part stock transactions recorded yet.'
                            : 'No stock transactions match your current filters.'}
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={txnPagination.currentPage}
            totalPages={txnPagination.totalPages}
            totalItems={txnPagination.totalItems}
            startItem={txnPagination.startItem}
            endItem={txnPagination.endItem}
            onPageChange={txnPagination.setCurrentPage}
          />
        </section>
      )}

      {/* Modal 1: Add / Edit Spare Part */}
      <Modal
        isOpen={isFormModalOpen}
        onClose={() => {
          if (isSavingPart) return;
          setIsFormModalOpen(false);
          setPartFormError('');
        }}
        title={
          isEditMode ? `Edit Spare Part (#${partForm.partId})` : 'Add Spare Part'
        }
        subtitle={
          isEditMode
            ? 'Update spare part stock levels and status'
            : 'Enter spare part inventory details'
        }
        scrollable
      >
        <form
          onSubmit={handlePartSubmit}
          className="p-6 overflow-y-auto space-y-4 text-xs"
        >
          {partFormError && (
            <div className="p-3 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{partFormError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Part ID
              </label>
              <input
                type="text"
                disabled
                value={isEditMode ? String(partForm.partId) : 'Auto-generated'}
                className="w-full h-10 px-3 bg-[#f1f5f9] border border-[#d6deeb] rounded-xl font-bold text-[#64748b] cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Part Name *
              </label>
              <input
                type="text"
                required
                disabled={isSavingPart}
                value={partForm.partName}
                onChange={(e) => {
                  setPartForm({ ...partForm, partName: e.target.value });
                  setPartFormError('');
                }}
                placeholder="Enter spare part name..."
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Available Stock *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                disabled={isSavingPart}
                value={partForm.availableStock}
                onChange={(e) => {
                  setPartForm({ ...partForm, availableStock: e.target.value });
                  setPartFormError('');
                }}
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Min Stock *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                disabled={isSavingPart}
                value={partForm.minStockLevel}
                onChange={(e) => {
                  setPartForm({ ...partForm, minStockLevel: e.target.value });
                  setPartFormError('');
                }}
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Max Stock *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                disabled={isSavingPart}
                value={partForm.maxStockLevel}
                onChange={(e) => {
                  setPartForm({ ...partForm, maxStockLevel: e.target.value });
                  setPartFormError('');
                }}
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Status *
            </label>
            <select
              required
              disabled={isSavingPart}
              value={partForm.status}
              onChange={(e) => {
                setPartForm({ ...partForm, status: e.target.value });
                setPartFormError('');
              }}
              className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer disabled:opacity-60"
            >
              {SPARE_PART_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isSavingPart}
              onClick={() => setIsFormModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingPart}
              className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSavingPart && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {isSavingPart
                  ? 'Saving...'
                  : isEditMode
                    ? 'Save Changes'
                    : 'Save Spare Part'}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Delete Spare Part Confirmation */}
      <Modal
        isOpen={Boolean(deletingPart)}
        onClose={() => {
          if (isDeletingPart) return;
          setDeletingPart(null);
          setDeleteError('');
        }}
        maxWidth="max-w-md"
        title="Delete Spare Part"
        subtitle="This action permanently deletes the spare part from the server"
      >
        {deletingPart && (
          <div className="p-6 space-y-4 text-xs">
            {deleteError && (
              <div className="p-3 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}
            <p className="text-[#334155] leading-relaxed">
              Are you sure you want to delete{' '}
              <strong className="text-[#0f172a]">
                #{deletingPart.partId} — {deletingPart.partName}
              </strong>
              ?
            </p>
            <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
              <button
                type="button"
                disabled={isDeletingPart}
                onClick={() => {
                  setDeletingPart(null);
                  setDeleteError('');
                }}
                className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingPart}
                onClick={handleConfirmDeletePart}
                className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {isDeletingPart && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{isDeletingPart ? 'Deleting...' : 'Delete Spare Part'}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal 3: Minimal Professional Stock Alert Popup (Critical & Out of Stock) */}
      <Modal
        isOpen={isStockAlertModalOpen}
        onClose={() => handleRemindLaterAlerts(modalAlertParts)}
        maxWidth="max-w-xl"
        scrollable
        title={`Stock Alerts (${modalAlertParts.length})`}
        subtitle="Parts currently marked Critical or Out of Stock"
      >
        <div className="p-5 overflow-y-auto space-y-3 text-xs">
          <div className="divide-y divide-[#e2e8f0] border border-[#e2e8f0] rounded-xl overflow-hidden bg-white">
            {modalAlertParts.map((part) => {
              const entry = reorderAlertState[String(part.partId)];
              const isAlreadyAck =
                Boolean(entry?.acknowledged) &&
                (SEVERITY_RANK[entry.acknowledgedSeverity] || 0) >=
                  (SEVERITY_RANK[part.stockStatus] || 0);

              return (
                <div
                  key={part.partId}
                  className="p-3.5 bg-white hover:bg-[#f8fafc] transition-colors space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] font-bold text-[#0c1bd6] bg-[#f1f5f9] px-2 py-0.5 rounded">
                        #{part.partId}
                      </span>
                      <span className="font-semibold text-[#0f172a] truncate">
                        {part.partName}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusBadge
                        status={part.stockStatus}
                        variant={
                          STOCK_STATUS_VARIANTS[part.stockStatus] || 'slate'
                        }
                        showDot
                      />
                      {isAlreadyAck && (
                        <span className="px-2 py-0.5 rounded-md bg-[#f1f5f9] text-[#475569] text-[10.5px] font-semibold">
                          Reviewed
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748b]">
                    <div className="flex flex-wrap items-center gap-4">
                      <span>
                        Available:{' '}
                        <strong className="text-[#0f172a]">
                          {part.availableStock}
                        </strong>
                      </span>
                      <span>
                        Min:{' '}
                        <strong className="text-[#334155]">
                          {part.minStockLevel}
                        </strong>
                      </span>
                      <span>
                        Max:{' '}
                        <strong className="text-[#334155]">
                          {part.maxStockLevel}
                        </strong>
                      </span>
                    </div>

                    {modalAlertParts.length > 1 && !isAlreadyAck && (
                      <button
                        type="button"
                        onClick={() => handleAcknowledgeAlerts([part])}
                        className="text-[#0c1bd6] hover:underline font-semibold cursor-pointer"
                      >
                        Acknowledge
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => handleRemindLaterAlerts(modalAlertParts)}
              className="px-3.5 py-2 rounded-lg border border-[#d6deeb] font-semibold text-[#475569] hover:bg-[#f8fafc] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Remind Later</span>
            </button>
            <button
              type="button"
              onClick={() => handleAcknowledgeAlerts(modalAlertParts)}
              className="px-4 py-2 rounded-lg bg-[#0f172a] hover:bg-[#1e293b] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {modalAlertParts.length > 1 ? 'Acknowledge All' : 'Acknowledge'}
              </span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SparePartsInventory;
