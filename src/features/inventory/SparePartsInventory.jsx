import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Plus,
  Edit3,
  Trash2,
  RotateCcw,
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
import { loadFromStorage, saveToStorage } from '../../utils/storage';
import {
  SPARE_PART_STATUSES,
  STOCK_STATUS_VARIANTS,
  normalizeStockStatus,
} from './inventoryData';

const REORDER_ALERTS_STORAGE_KEY = 'sanko_gosei_reorder_alerts_v1';
const REMIND_LATER_MS = 30 * 60 * 1000;
const getCurrentTimestampMs = () => Date.now();

const SEVERITY_RANK = {
  Critical: 1,
  'Out of Stock': 2,
};

const loadInitialReorderAlerts = () => {
  const stored = loadFromStorage(REORDER_ALERTS_STORAGE_KEY, null);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return {};
  }
  return stored;
};

const SparePartsInventory = () => {
  const { activeRole, user, hasPermission } = useAuth();
  const { spareParts, transactions, saveSparePart, deleteSparePart } =
    useInventory();
  const { notify } = useNotifications();

  const [reorderAlertState, setReorderAlertState] = useState(
    loadInitialReorderAlerts
  );
  const [isManualAlertOpen, setIsManualAlertOpen] = useState(false);
  const [nowMs, setNowMs] = useState(getCurrentTimestampMs);

  useEffect(() => {
    saveToStorage(REORDER_ALERTS_STORAGE_KEY, reorderAlertState);
  }, [reorderAlertState]);

  // Active tab: 'parts' (Spare Parts List) | 'history' (Stock History)
  const [activeTab, setActiveTab] = useState('parts');

  // Spare parts filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');

  // Transaction history filters
  const [txnSearch, setTxnSearch] = useState('');
  const [txnTypeFilter, setTxnTypeFilter] = useState('All Types');

  // Add / Edit / Delete Spare Part Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [partFormError, setPartFormError] = useState('');
  const [deletingPart, setDeletingPart] = useState(null);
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
        const entry = reorderAlertState[part.partId];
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
    (pendingAutoAlertParts.length > 0 ||
      (isManualAlertOpen && alertParts.length > 0));

  const modalAlertParts =
    pendingAutoAlertParts.length > 0 ? pendingAutoAlertParts : alertParts;

  const reconcileAlertForPart = (part) => {
    const nextStatus = normalizeStockStatus(
      part.status,
      part.availableStock,
      part.minStockLevel
    );
    const nextRank = SEVERITY_RANK[nextStatus] || 0;
    setNowMs(getCurrentTimestampMs());
    setReorderAlertState((prev) => {
      const existing = prev[part.partId];
      if (nextRank === 0) {
        if (!existing) return prev;
        const next = { ...prev };
        delete next[part.partId];
        return next;
      }
      const prevRank = SEVERITY_RANK[existing?.lastSeverity] || 0;
      if (existing && nextRank > prevRank) {
        const next = { ...prev };
        delete next[part.partId];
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
        next[part.partId] = {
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
          const existing = prev[part.partId];
          if (
            existing?.acknowledged &&
            (SEVERITY_RANK[existing.acknowledgedSeverity] || 0) >=
              (SEVERITY_RANK[part.stockStatus] || 0)
          ) {
            return;
          }
          next[part.partId] = {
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
      part.partId.toLowerCase().includes(q) ||
      part.partName.toLowerCase().includes(q);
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
      String(txn.partName || '').toLowerCase().includes(q) ||
      String(txn.party || '').toLowerCase().includes(q) ||
      String(txn.machine || '').toLowerCase().includes(q);
    const matchesType =
      txnTypeFilter === 'All Types' || txn.transactionType === txnTypeFilter;

    return matchesSearch && matchesType;
  });

  const partsPagination = usePagination(
    filteredParts,
    10,
    `${activeRole}|${searchQuery}|${statusFilter}`
  );

  const txnPagination = usePagination(
    visibleTransactions,
    10,
    `${activeRole}|${txnSearch}|${txnTypeFilter}`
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
      partId: `SP-${101 + spareParts.length}`,
      partName: '',
      availableStock: 10,
      minStockLevel: 5,
      maxStockLevel: 20,
      status: 'In Stock',
    });
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (part) => {
    if (!canEditPart && !canAddPart) return;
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
  };

  const handleConfirmDeletePart = () => {
    if (!deletingPart) return;
    const removed = deletingPart;
    deleteSparePart(removed.partId);
    setReorderAlertState((prev) => {
      if (!prev[removed.partId]) return prev;
      const next = { ...prev };
      delete next[removed.partId];
      return next;
    });
    setDeletingPart(null);
    notify({
      type: 'info',
      title: 'Spare Part Deleted',
      message: `${removed.partId} (${removed.partName}) removed from inventory.`,
      roles: ['Admin', 'Engineer'],
      route: '/inventory/spare-parts',
    });
  };

  const handlePartSubmit = (e) => {
    e.preventDefault();
    if (isEditMode && !canEditPart && !canAddPart) return;
    if (!isEditMode && !canAddPart) return;

    const partId = partForm.partId.trim();
    const partName = partForm.partName.trim();
    const availableStock = Number(partForm.availableStock);
    const minStockLevel = Number(partForm.minStockLevel);
    const maxStockLevel = Number(partForm.maxStockLevel);

    if (!partId) {
      setPartFormError('Part ID is required.');
      return;
    }
    if (!partName) {
      setPartFormError('Part Name is required.');
      return;
    }
    if (
      partForm.availableStock === '' ||
      Number.isNaN(availableStock) ||
      availableStock < 0
    ) {
      setPartFormError('Available Stock must be 0 or greater.');
      return;
    }
    if (
      partForm.minStockLevel === '' ||
      Number.isNaN(minStockLevel) ||
      minStockLevel < 0
    ) {
      setPartFormError('Min Stock must be 0 or greater.');
      return;
    }
    if (
      partForm.maxStockLevel === '' ||
      Number.isNaN(maxStockLevel) ||
      maxStockLevel < minStockLevel
    ) {
      setPartFormError('Max Stock must be greater than or equal to Min Stock.');
      return;
    }
    if (!SPARE_PART_STATUSES.includes(partForm.status)) {
      setPartFormError('Please select a valid Status.');
      return;
    }

    if (!isEditMode) {
      const duplicateExists = spareParts.some(
        (p) => p.partId.toLowerCase() === partId.toLowerCase()
      );
      if (duplicateExists) {
        setPartFormError(
          `Part ID "${partId}" already exists. Please enter a unique Part ID.`
        );
        return;
      }
    }

    const saved = saveSparePart(
      {
        partId,
        partName,
        availableStock,
        minStockLevel,
        maxStockLevel,
        status: partForm.status,
        unit: 'pcs',
      },
      isEditMode,
      currentUserName
    );

    reconcileAlertForPart(saved);
    setPartFormError('');
    setIsFormModalOpen(false);
    notify({
      type: 'success',
      title: isEditMode ? 'Spare Part Updated' : 'Spare Part Added',
      message: `${saved.partId} (${saved.partName}) ${
        isEditMode ? 'updated' : 'added to inventory'
      }.`,
      roles: ['Admin', 'Engineer'],
      route: '/inventory/spare-parts',
    });
  };

  return (
    <div className="space-y-5">
      {/* Clean Minimal Inventory Status Summary & Alert Bar (3 Statuses Only) */}
      <section className="bg-white border border-[#e2e8f0] rounded-xl px-4 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0f172a]">
            <span className="w-1.5 h-4 rounded-full bg-[#0b57d0]" />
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

      {/* Tab Switcher + Add Spare Part Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center bg-white border border-[#edf1f7] p-1 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.03)] gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('parts')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'parts'
                ? 'bg-[#0b57d0] text-white shadow-[0_4px_12px_rgba(11,87,208,0.22)]'
                : 'text-[#475569] hover:text-[#0b57d0] hover:bg-[#f3f6fb]'
            }`}
          >
            <span>Spare Parts List</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                activeTab === 'parts'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#eef4ff] text-[#0b57d0]'
              }`}
            >
              {partsWithStatus.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'history'
                ? 'bg-[#0b57d0] text-white shadow-[0_4px_12px_rgba(11,87,208,0.22)]'
                : 'text-[#475569] hover:text-[#0b57d0] hover:bg-[#f3f6fb]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Stock History</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                activeTab === 'history'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#eef4ff] text-[#0b57d0]'
              }`}
            >
              {visibleTransactions.length}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAddPart && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="h-10 px-4 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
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
                    className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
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
                className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0b57d0] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            </div>
          </section>

          {/* 6-Column Spare Parts List Table */}
          <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
            <div className="p-6 border-b border-[#f1f5f9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#0f172a]">
                  Spare Parts List
                </h3>
                <p className="text-xs font-medium text-[#64748b] mt-0.5">
                  Current stock levels, thresholds, and availability status
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0b57d0] text-xs font-bold self-start sm:self-auto">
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
                  {partsPagination.paginatedItems.map((part) => (
                    <tr
                      key={part.partId}
                      className="hover:bg-[#f8fafc]/80 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-bold text-[#0b57d0] whitespace-nowrap">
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
                        {(canEditPart || canAddPart) ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(part)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#eef4ff] hover:bg-[#0b57d0] text-[#0b57d0] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingPart(part)}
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
                        No spare parts match your current search or filters.
                      </td>
                    </tr>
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
          <div className="p-6 border-b border-[#f1f5f9] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <History className="w-5 h-5 text-[#0b57d0] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-lg font-extrabold text-[#0f172a]">
                  Inventory Transaction History
                </h3>
                <p className="text-xs font-medium text-[#64748b] mt-0.5">
                  {isTechnician
                    ? `Showing your own stock records (${currentUserName})`
                    : 'Immutable ledger of spare part additions and breakdown deductions'}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="w-full sm:w-60">
                <SearchInput
                  value={txnSearch}
                  onChange={setTxnSearch}
                  placeholder="Search txn ID, part, machine..."
                  variant="bordered"
                />
              </div>
              <select
                value={txnTypeFilter}
                onChange={(e) => setTxnTypeFilter(e.target.value)}
                className="h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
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
                  <th className="py-3.5 px-4">Part Name</th>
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
                {txnPagination.paginatedItems.map((txn) => (
                  <tr
                    key={txn.transactionId}
                    className="hover:bg-[#f8fafc]/80 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-bold text-[#0b57d0] whitespace-nowrap">
                      {txn.transactionId}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#0f172a] whitespace-nowrap">
                      {txn.partName}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge
                        status={txn.transactionType}
                        variant={
                          txn.transactionType === 'Stock In' ? 'green' : 'orange'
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
                      No stock transactions found for the current filters.
                    </td>
                  </tr>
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
          setIsFormModalOpen(false);
          setPartFormError('');
        }}
        title={isEditMode ? `Edit Spare Part (${partForm.partId})` : 'Add Spare Part'}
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
                Part ID *
              </label>
              <input
                type="text"
                required
                disabled={isEditMode}
                value={partForm.partId}
                onChange={(e) => {
                  setPartForm({ ...partForm, partId: e.target.value });
                  setPartFormError('');
                }}
                placeholder="e.g. SP-109"
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0b57d0]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Part Name *
              </label>
              <input
                type="text"
                required
                value={partForm.partName}
                onChange={(e) => {
                  setPartForm({ ...partForm, partName: e.target.value });
                  setPartFormError('');
                }}
                placeholder="Enter spare part name..."
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0b57d0]"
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
                required
                value={partForm.availableStock}
                onChange={(e) => {
                  setPartForm({ ...partForm, availableStock: e.target.value });
                  setPartFormError('');
                }}
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Min Stock *
              </label>
              <input
                type="number"
                min="0"
                required
                value={partForm.minStockLevel}
                onChange={(e) => {
                  setPartForm({ ...partForm, minStockLevel: e.target.value });
                  setPartFormError('');
                }}
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Max Stock *
              </label>
              <input
                type="number"
                min="0"
                required
                value={partForm.maxStockLevel}
                onChange={(e) => {
                  setPartForm({ ...partForm, maxStockLevel: e.target.value });
                  setPartFormError('');
                }}
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0]"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Status *
            </label>
            <select
              required
              value={partForm.status}
              onChange={(e) => {
                setPartForm({ ...partForm, status: e.target.value });
                setPartFormError('');
              }}
              className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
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
              onClick={() => setIsFormModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] cursor-pointer"
            >
              {isEditMode ? 'Save Changes' : 'Save Spare Part'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Delete Spare Part Confirmation */}
      <Modal
        isOpen={Boolean(deletingPart)}
        onClose={() => setDeletingPart(null)}
        maxWidth="max-w-md"
        title="Delete Spare Part"
        subtitle="Confirm removal from frontend inventory list"
      >
        {deletingPart && (
          <div className="p-6 space-y-4 text-xs">
            <p className="text-[#334155] leading-relaxed">
              Are you sure you want to delete{' '}
              <strong className="text-[#0f172a]">
                {deletingPart.partId} — {deletingPart.partName}
              </strong>
              ? This action removes the item from the Spare Parts List.
            </p>
            <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
              <button
                type="button"
                onClick={() => setDeletingPart(null)}
                className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePart}
                className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold cursor-pointer"
              >
                Delete Spare Part
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal 2: Minimal Professional Stock Alert Popup (Critical & Out of Stock) */}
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
              const entry = reorderAlertState[part.partId];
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
                      <span className="font-mono text-[11px] font-bold text-[#0b57d0] bg-[#f1f5f9] px-2 py-0.5 rounded">
                        {part.partId}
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
                        className="text-[#0b57d0] hover:underline font-semibold cursor-pointer"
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
