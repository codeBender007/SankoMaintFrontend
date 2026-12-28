import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Clock,
  Plus,
  Edit3,
  Trash2,
  RotateCcw,
  RefreshCw,
  Loader2,
  History,
  Check,
  X,
  FileText,
  FileSpreadsheet,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useInventory } from '../../../context/InventoryContext';
import { useNotifications } from '../../../context/NotificationContext';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import { extractSparePartApiError } from './inventoryService';
import {
  exportSparePartsExcel,
  exportSparePartsPdf,
} from './sparePartsExport';
import {
  SPARE_PART_STATUSES,
  SPARE_PART_CATEGORIES,
  CATEGORY_BADGE_VARIANTS,
  STOCK_STATUS_VARIANTS,
  getSparePartCategory,
  getStockStatus,
  getReorderStatus,
} from './inventoryData';

const REMIND_LATER_MS = 30 * 60 * 1000;
const getCurrentTimestampMs = () => Date.now();

const SEVERITY_RANK = {
  Critical: 1,
  'Out of Stock': 2,
};

const stripLeadingPartIdPrefix = (name) => {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/^#?\d+\s*[-—–:]\s*/u, '')
    .replace(/^#\d+\s+/u, '')
    .trim();
};

const parseLocalDateBoundaryMs = (dateStr, endOfDay = false) => {
  if (!dateStr) return null;
  const match = String(dateStr)
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const [, y, m, d] = match;
  return endOfDay
    ? new Date(Number(y), Number(m) - 1, Number(d), 23, 59, 59, 999).getTime()
    : new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0, 0).getTime();
};

const parseTransactionDateMs = (txn) => {
  const raw =
    txn?.rawTransactionDate || txn?.transactionDate || txn?.dateTime || '';
  if (!raw) return null;
  const str = String(raw).trim();

  const dateOnly = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    return new Date(
      Number(dateOnly[1]),
      Number(dateOnly[2]) - 1,
      Number(dateOnly[3]),
      0,
      0,
      0,
      0
    ).getTime();
  }

  const naiveDt = str.match(
    /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/
  );
  if (naiveDt) {
    return new Date(
      Number(naiveDt[1]),
      Number(naiveDt[2]) - 1,
      Number(naiveDt[3]),
      Number(naiveDt[4]),
      Number(naiveDt[5]),
      Number(naiveDt[6] || 0),
      0
    ).getTime();
  }

  const parsed = new Date(str).getTime();
  return Number.isNaN(parsed) ? null : parsed;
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
  const [searchParams, setSearchParams] = useSearchParams();

  const [reorderAlertState, setReorderAlertState] = useState({});
  const [isManualAlertOpen, setIsManualAlertOpen] = useState(false);
  const [nowMs, setNowMs] = useState(getCurrentTimestampMs);

  // Active tab: 'parts' (Spare Parts List) | 'history' (Stock History)
  const [activeTab, setActiveTab] = useState('parts');

  // Spare parts filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const showReorderOnly = searchParams.get('reorder') === '1';

  const toggleShowReorderOnly = () => {
    const nextParams = new URLSearchParams(searchParams);
    if (showReorderOnly) {
      nextParams.delete('reorder');
    } else {
      nextParams.set('reorder', '1');
      setActiveTab('parts');
    }
    setSearchParams(nextParams, { replace: true });
  };

  // Transaction history filters
  const [txnSearch, setTxnSearch] = useState('');
  const [txnTypeFilter, setTxnTypeFilter] = useState('All Types');
  const [txnPartFilter, setTxnPartFilter] = useState('All Parts');
  const [txnFromDate, setTxnFromDate] = useState('');
  const [txnToDate, setTxnToDate] = useState('');

  // Add / Edit / Delete Spare Part Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState('');
  const [exportError, setExportError] = useState('');
  const [isEditMode, setIsEditMode] = useState(false);
  const [isSavingPart, setIsSavingPart] = useState(false);
  const [partFormError, setPartFormError] = useState('');
  const [deletingPart, setDeletingPart] = useState(null);
  const [isDeletingPart, setIsDeletingPart] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const isSavingPartRef = useRef(false);
  const isDeletingPartRef = useRef(false);
  const [partForm, setPartForm] = useState({
    partId: '',
    partName: '',
    uom: '',
    minStockLevel: 5,
    maxStockLevel: 20,
    availableStock: 10,
    reorderLevel: '',
    leadTime: '',
    storageLocation: '',
  });

  const currentUserName = user?.fullName || user?.name || 'Admin';
  const isTechnician = activeRole === 'Technician';

  const canAddPart = hasPermission('inventory.add_spare_parts');
  const canEditPart = hasPermission('inventory.edit_spare_parts');
  const canReceiveStockAlerts = canAddPart || canEditPart;

  // Derive Category (Available < Min => Critical, else Non-Critical),
  // Status (Available > 0 => In Stock, else Out of Stock),
  // and Reorder Alert (Reorder Level > 0 && Available <= Reorder Level) strictly from live API values
  const partsWithStatus = spareParts.map((part) => {
    const derivedCategory = getSparePartCategory(
      part.availableStock,
      part.minStockLevel
    );
    const derivedStatus = getStockStatus(part.availableStock);
    const reorderAlert = getReorderStatus(
      part.availableStock,
      part.reorderLevel
    );
    return {
      ...part,
      derivedCategory,
      stockStatus: derivedStatus,
      reorderAlert,
      isUrgentRefill: Boolean(reorderAlert) && Number(part.availableStock) <= 0,
      alertSeverity:
        derivedStatus === 'Out of Stock'
          ? 'Out of Stock'
          : derivedCategory === 'Critical'
            ? 'Critical'
            : null,
    };
  });

  // Live parts needing reorder / refill (Available <= Reorder Level where Reorder Level > 0)
  const reorderParts = partsWithStatus.filter((p) => Boolean(p.reorderAlert));

  // Summary counts
  const inStockCount = partsWithStatus.filter(
    (p) => p.stockStatus === 'In Stock'
  ).length;
  const criticalCount = partsWithStatus.filter(
    (p) => p.derivedCategory === 'Critical'
  ).length;
  const outOfStockCount = partsWithStatus.filter(
    (p) => p.stockStatus === 'Out of Stock'
  ).length;

  // Alert items (Out of Stock or Critical where Available < Min)
  const alertParts = partsWithStatus.filter((p) => Boolean(p.alertSeverity));

  const pendingAutoAlertParts = canReceiveStockAlerts
    ? alertParts.filter((part) => {
        const entry = reorderAlertState[String(part.partId)];
        const currentRank = SEVERITY_RANK[part.alertSeverity] || 0;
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
    const nextStatus = getStockStatus(part.availableStock);
    const nextCat = getSparePartCategory(
      part.availableStock,
      part.minStockLevel
    );
    const nextSeverity =
      nextStatus === 'Out of Stock'
        ? 'Out of Stock'
        : nextCat === 'Critical'
          ? 'Critical'
          : null;
    const nextRank = SEVERITY_RANK[nextSeverity] || 0;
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
          acknowledgedSeverity: part.alertSeverity,
          remindUntil: null,
          lastSeverity: part.alertSeverity,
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
              (SEVERITY_RANK[part.alertSeverity] || 0)
          ) {
            return;
          }
          next[key] = {
            acknowledged: false,
            acknowledgedSeverity: null,
            remindUntil,
            lastSeverity: part.alertSeverity,
          };
        });
        return next;
      });
    }
    setIsManualAlertOpen(false);
  };

  // Lookup map from live GET /api/spare-parts response (for resolving Part Name when only part_id is present)
  const sparePartNameById = new Map(
    spareParts
      .filter((p) => p?.partId != null)
      .map((p) => [String(p.partId), p.partName || ''])
  );

  const getStockHistoryPartName = (txn) => {
    const rawName =
      txn?.partName ||
      (txn?.partId != null ? sparePartNameById.get(String(txn.partId)) : '') ||
      '';
    return stripLeadingPartIdPrefix(rawName) || '-';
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
        .includes(q) ||
      String(part.derivedCategory || '')
        .toLowerCase()
        .includes(q) ||
      String(part.uom || '')
        .toLowerCase()
        .includes(q) ||
      String(part.leadTime || '')
        .toLowerCase()
        .includes(q) ||
      String(part.storageLocation || '')
        .toLowerCase()
        .includes(q);
    const matchesStatus =
      statusFilter === 'All Status' || part.stockStatus === statusFilter;
    const matchesCategory =
      categoryFilter === 'All Categories' ||
      part.derivedCategory === categoryFilter;
    const matchesReorder = !showReorderOnly || Boolean(part.reorderAlert);
    return matchesSearch && matchesStatus && matchesCategory && matchesReorder;
  });

  // Role-scoped & filtered transactions
  const hasTxnDateFilter = Boolean(txnFromDate || txnToDate);
  const txnFromDateMs = parseLocalDateBoundaryMs(txnFromDate, false);
  const txnToDateMs = parseLocalDateBoundaryMs(txnToDate, true);

  const visibleTransactions = transactions
    .filter((txn) => {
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

      let matchesDateRange = true;
      if (txnFromDateMs !== null || txnToDateMs !== null) {
        const txnMs = parseTransactionDateMs(txn);
        if (txnMs === null) {
          matchesDateRange = false;
        } else {
          if (txnFromDateMs !== null && txnMs < txnFromDateMs) {
            matchesDateRange = false;
          }
          if (txnToDateMs !== null && txnMs > txnToDateMs) {
            matchesDateRange = false;
          }
        }
      }

      return matchesSearch && matchesType && matchesPart && matchesDateRange;
    })
    .sort((a, b) => {
      const aCreated = parseTransactionDateMs({
        rawTransactionDate: a.createdAt,
      });
      const bCreated = parseTransactionDateMs({
        rawTransactionDate: b.createdAt,
      });
      if (aCreated !== null && bCreated !== null && bCreated !== aCreated) {
        return bCreated - aCreated;
      }
      const aId = Number(a.transaction_id ?? 0) || 0;
      const bId = Number(b.transaction_id ?? 0) || 0;
      if (bId !== aId) return bId - aId;
      const aTxnMs = parseTransactionDateMs(a) ?? 0;
      const bTxnMs = parseTransactionDateMs(b) ?? 0;
      return bTxnMs - aTxnMs;
    });

  const partsPagination = usePagination(
    filteredParts,
    10,
    `${activeRole}|${searchQuery}|${statusFilter}|${categoryFilter}|${showReorderOnly}`
  );

  const latestTxnKey =
    visibleTransactions[0]?.transaction_id ??
    visibleTransactions[0]?.transactionId ??
    '';
  const txnPagination = usePagination(
    visibleTransactions,
    10,
    `${activeRole}|${txnSearch}|${txnTypeFilter}|${txnPartFilter}|${txnFromDate}|${txnToDate}|${latestTxnKey}`
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All Status');
    setCategoryFilter('All Categories');
    setExportError('');
    if (searchParams.get('reorder')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('reorder');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const handleExportSpareParts = async (format) => {
    if (exportingFormat) return;
    if (filteredParts.length === 0) {
      setExportError('No spare parts available to export for the current filters.');
      return;
    }
    setExportError('');
    setExportingFormat(format);
    try {
      const exportFilters = {
        searchQuery,
        categoryFilter,
        statusFilter,
        showReorderOnly,
      };
      if (format === 'pdf') {
        await exportSparePartsPdf({
          parts: filteredParts,
          filters: exportFilters,
        });
      } else {
        await exportSparePartsExcel({
          parts: filteredParts,
          filters: exportFilters,
        });
      }
    } catch (err) {
      setExportError(
        err?.message ||
          `Failed to export Spare Parts List as ${format.toUpperCase()}.`
      );
    } finally {
      setExportingFormat('');
    }
  };

  const handleOpenAddModal = () => {
    if (!canAddPart) return;
    setIsEditMode(false);
    setPartFormError('');
    setPartForm({
      partId: '',
      partName: '',
      uom: 'Nos',
      minStockLevel: 5,
      maxStockLevel: 20,
      availableStock: 10,
      reorderLevel: '',
      leadTime: '',
      storageLocation: '',
    });
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = async (part) => {
    if (!canEditPart) return;
    setIsEditMode(true);
    setPartFormError('');
    setPartForm({
      partId: part.partId,
      partName: part.partName || '',
      uom: part.uom || '',
      minStockLevel: part.minStockLevel ?? 0,
      maxStockLevel: part.maxStockLevel ?? 0,
      availableStock: part.availableStock ?? 0,
      reorderLevel:
        part.reorderLevel !== null && part.reorderLevel !== undefined
          ? String(part.reorderLevel)
          : '',
      leadTime: part.leadTime || '',
      storageLocation: part.storageLocation || '',
    });
    setIsFormModalOpen(true);

    // Sync latest server record via GET /api/spare-parts/{part_id}
    try {
      const fresh = await fetchSparePartById(part.partId);
      if (fresh) {
        setPartForm({
          partId: fresh.partId,
          partName: fresh.partName || '',
          uom: fresh.uom || '',
          minStockLevel: fresh.minStockLevel ?? 0,
          maxStockLevel: fresh.maxStockLevel ?? 0,
          availableStock: fresh.availableStock ?? 0,
          reorderLevel:
            fresh.reorderLevel !== null && fresh.reorderLevel !== undefined
              ? String(fresh.reorderLevel)
              : '',
          leadTime: fresh.leadTime || '',
          storageLocation: fresh.storageLocation || '',
        });
      }
    } catch {
      // Keep row values if background single-item refresh fails
    }
  };

  // Sync Stock History with backend date-range query params when History tab is active
  useEffect(() => {
    if (activeTab !== 'history') return;
    if (txnFromDate && txnToDate && txnFromDate > txnToDate) return;
    refreshTransactions({
      from_date: txnFromDate || undefined,
      to_date: txnToDate || undefined,
    });
  }, [activeTab, txnFromDate, txnToDate, refreshTransactions]);

  const handleConfirmDeletePart = async () => {
    if (isDeletingPartRef.current || !deletingPart || isDeletingPart || !canEditPart) {
      return;
    }
    const removed = deletingPart;
    isDeletingPartRef.current = true;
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
      isDeletingPartRef.current = false;
      setIsDeletingPart(false);
    }
  };

  const handlePartSubmit = async (e) => {
    e.preventDefault();
    if (isSavingPartRef.current || isSavingPart) return;
    if (isEditMode && !canEditPart) return;
    if (!isEditMode && !canAddPart) return;

    const partName = partForm.partName.trim();
    const uom = partForm.uom.trim();
    const minStockLevel = Number(partForm.minStockLevel);
    const maxStockLevel = Number(partForm.maxStockLevel);
    const availableStock = Number(partForm.availableStock);
    const rawReorder = String(partForm.reorderLevel ?? '').trim();
    const reorderLevel = rawReorder === '' ? null : Number(rawReorder);
    const leadTime = partForm.leadTime.trim();
    const storageLocation = partForm.storageLocation.trim();

    if (!partName) {
      setPartFormError('Part Name is required.');
      return;
    }
    if (
      partForm.minStockLevel === '' ||
      Number.isNaN(minStockLevel) ||
      minStockLevel < 0 ||
      !Number.isInteger(minStockLevel)
    ) {
      setPartFormError('Min (A) must be a whole number (0 or greater).');
      return;
    }
    if (
      partForm.maxStockLevel === '' ||
      Number.isNaN(maxStockLevel) ||
      maxStockLevel < minStockLevel ||
      !Number.isInteger(maxStockLevel)
    ) {
      setPartFormError(
        'Max (B) must be a whole number greater than or equal to Min (A).'
      );
      return;
    }
    if (
      partForm.availableStock === '' ||
      Number.isNaN(availableStock) ||
      availableStock < 0 ||
      !Number.isInteger(availableStock)
    ) {
      setPartFormError('Available (C) must be a whole number (0 or greater).');
      return;
    }
    if (
      reorderLevel !== null &&
      (Number.isNaN(reorderLevel) ||
        reorderLevel < 0 ||
        !Number.isInteger(reorderLevel))
    ) {
      setPartFormError('Reorder Level must be a whole number (0 or greater).');
      return;
    }

    const derivedCategory = getSparePartCategory(availableStock, minStockLevel);
    const derivedStatus = getStockStatus(availableStock);

    isSavingPartRef.current = true;
    setIsSavingPart(true);
    setPartFormError('');
    try {
      const payload = {
        PartName: partName,
        Category: derivedCategory,
        UOM: uom,
        MinStock: minStockLevel,
        MaxStock: maxStockLevel,
        AvailableStock: availableStock,
        ReorderLevel: reorderLevel,
        LeadTime: leadTime,
        StorageLocation: storageLocation,
        Status: derivedStatus,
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
      isSavingPartRef.current = false;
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
                setCategoryFilter(
                  categoryFilter === 'Critical' ? 'All Categories' : 'Critical'
                );
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                categoryFilter === 'Critical'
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
            onClick={() => setActiveTab('history')}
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
              refreshTransactions({
                from_date: txnFromDate || undefined,
                to_date: txnToDate || undefined,
              });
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
          {/* Search, Category & Status Filter */}
          <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 flex-1 max-w-3xl">
                <div>
                  <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                    Search Spare Part
                  </label>
                  <SearchInput
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search by Part ID, Name, Location..."
                    variant="bordered"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                    Category
                  </label>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
                  >
                    <option value="All Categories">All Categories</option>
                    {SPARE_PART_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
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

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(showReorderOnly || reorderParts.length > 0) && (
                  <button
                    type="button"
                    onClick={toggleShowReorderOnly}
                    className={`h-10 px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      showReorderOnly
                        ? 'bg-[#0c1bd6] text-white hover:bg-[#0915ad]'
                        : 'bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6]'
                    }`}
                  >
                    <span>
                      {showReorderOnly
                        ? `Reorder Only (${reorderParts.length})`
                        : `Reorder Only (${reorderParts.length})`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              </div>
            </div>
          </section>

          {/* Spare Parts List Table (11 Data Columns + Actions, 2-Row Spreadsheet Header) */}
          <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
            {exportError && (
              <div className="mx-6 mt-5 p-3 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-xs font-semibold flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {exportError}
                </span>
                <button
                  type="button"
                  onClick={() => setExportError('')}
                  className="text-[#b91c1c] hover:text-[#7f1d1d] cursor-pointer"
                  aria-label="Dismiss export error"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="p-6 border-b border-[#f1f5f9] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#0f172a]">
                  Spare Parts List
                </h3>
                <p className="text-xs font-medium text-[#64748b] mt-0.5">
                  Live inventory thresholds (Min A / Max B / Available C), auto-derived category, and stock status
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
                <button
                  type="button"
                  disabled={
                    isSparePartsLoading ||
                    Boolean(exportingFormat) ||
                    filteredParts.length === 0
                  }
                  title={
                    filteredParts.length === 0
                      ? 'No spare parts available to export'
                      : 'Download filtered Spare Parts List as PDF'
                  }
                  onClick={() => handleExportSpareParts('pdf')}
                  className="h-9 px-3.5 rounded-xl bg-white hover:bg-[#fef2f2] border border-[#d6deeb] hover:border-[#fecaca] text-[#334155] hover:text-[#b91c1c] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {exportingFormat === 'pdf' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {exportingFormat === 'pdf' ? 'Exporting...' : 'Download PDF'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={
                    isSparePartsLoading ||
                    Boolean(exportingFormat) ||
                    filteredParts.length === 0
                  }
                  title={
                    filteredParts.length === 0
                      ? 'No spare parts available to export'
                      : 'Download filtered Spare Parts List as Excel (.xlsx)'
                  }
                  onClick={() => handleExportSpareParts('excel')}
                  className="h-9 px-3.5 rounded-xl bg-white hover:bg-[#f0fdf4] border border-[#d6deeb] hover:border-[#bbf7d0] text-[#334155] hover:text-[#15803d] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {exportingFormat === 'excel' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {exportingFormat === 'excel'
                      ? 'Exporting...'
                      : 'Download Excel'}
                  </span>
                </button>

                <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-xs font-bold">
                  {filteredParts.length} Parts Listed
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#e2e8f0] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                    <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]">
                      PART ID
                    </th>
                    <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]">
                      PART NAME
                    </th>
                    <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]">
                      CATEGORY
                    </th>
                    <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]">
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
                    <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]">
                      REORDER LEVEL
                    </th>
                    <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]">
                      LEAD TIME
                    </th>
                    <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]">
                      STORAGE LOCATION
                    </th>
                    <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-[#f1f5f9]">
                      STATUS
                    </th>
                    <th rowSpan={2} className="py-3 px-4 text-right whitespace-nowrap align-middle">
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
                <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                  {isSparePartsLoading && partsWithStatus.length === 0 ? (
                    <tr>
                      <td
                        colSpan={12}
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
                      {partsPagination.paginatedItems.map((part) => {
                        const isLowOrEmpty =
                          part.availableStock <= 0 ||
                          part.availableStock < part.minStockLevel ||
                          Boolean(part.reorderAlert);
                        return (
                          <tr
                            key={part.partId}
                            className="hover:bg-[#f8fafc]/80 transition-colors"
                          >
                            <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                              {part.partId}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-[#0f172a] whitespace-nowrap">
                              {part.partName || '-'}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <StatusBadge
                                status={part.derivedCategory}
                                variant={
                                  CATEGORY_BADGE_VARIANTS[
                                    part.derivedCategory
                                  ] || 'slate'
                                }
                                showDot
                              />
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-[#334155] whitespace-nowrap">
                              {part.uom || '-'}
                            </td>
                            <td className="py-3.5 px-3 text-center font-semibold text-[#475569] whitespace-nowrap">
                              {part.minStockLevel}
                            </td>
                            <td className="py-3.5 px-3 text-center font-semibold text-[#475569] whitespace-nowrap">
                              {part.maxStockLevel}
                            </td>
                            <td
                              title={
                                part.reorderAlert
                                  ? `${part.reorderAlert} (Available: ${part.availableStock}, Reorder Level: ${part.reorderLevel})`
                                  : undefined
                              }
                              className={`py-3.5 px-3 text-center font-extrabold whitespace-nowrap ${
                                isLowOrEmpty
                                  ? 'bg-[#fef2f2] text-[#b91c1c]'
                                  : 'bg-[#f0fdf4] text-[#15803d]'
                              }`}
                            >
                              {part.availableStock}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-[#0f172a] whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <span>
                                  {part.reorderLevel !== null &&
                                  part.reorderLevel !== undefined
                                    ? part.reorderLevel
                                    : '-'}
                                </span>
                                {part.reorderAlert && (
                                  <span
                                    title={`${part.reorderAlert} (Available: ${part.availableStock} ≤ Reorder Level: ${part.reorderLevel})`}
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${
                                      part.isUrgentRefill
                                        ? 'bg-[#fee2e2] text-[#b91c1c]'
                                        : 'bg-[#fef3c7] text-[#b45309]'
                                    }`}
                                  >
                                    {part.isUrgentRefill
                                      ? 'Urgent Refill'
                                      : 'Reorder'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-medium text-[#475569] whitespace-nowrap">
                              {part.leadTime || '-'}
                            </td>
                            <td className="py-3.5 px-4 font-medium text-[#334155] whitespace-nowrap">
                              {part.storageLocation || '-'}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <StatusBadge
                                status={part.stockStatus}
                                variant={
                                  STOCK_STATUS_VARIANTS[part.stockStatus] ||
                                  'green'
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
                                <span className="text-xs text-[#94a3b8]">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredParts.length === 0 && (
                        <tr>
                          <td
                            colSpan={12}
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
                onClick={() =>
                  refreshTransactions({
                    from_date: txnFromDate || undefined,
                    to_date: txnToDate || undefined,
                  })
                }
                className="px-3 py-1 rounded-lg bg-white border border-[#fecaca] hover:bg-[#fee2e2] text-[#b91c1c] font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Date Range Filter & Export Bar */}
          <div className="px-6 py-4 bg-[#f8fafc] border-b border-[#f1f5f9] flex flex-wrap items-end justify-between gap-3.5">
            <div className="flex flex-wrap items-end gap-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#334155] pb-2.5">
                <Calendar className="w-4 h-4 text-[#0c1bd6] shrink-0" />
                <span>Date Range</span>
              </div>

              <div className="w-full sm:w-44">
                <label
                  htmlFor="stock-history-from-date"
                  className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1"
                >
                  From Date
                </label>
                <input
                  id="stock-history-from-date"
                  type="date"
                  value={txnFromDate}
                  max={txnToDate || undefined}
                  onChange={(e) => setTxnFromDate(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
                />
              </div>

              <div className="w-full sm:w-44">
                <label
                  htmlFor="stock-history-to-date"
                  className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1"
                >
                  To Date
                </label>
                <input
                  id="stock-history-to-date"
                  type="date"
                  value={txnToDate}
                  min={txnFromDate || undefined}
                  onChange={(e) => setTxnToDate(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
                />
              </div>

              {hasTxnDateFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setTxnFromDate('');
                    setTxnToDate('');
                  }}
                  className="h-10 px-3.5 rounded-xl bg-white hover:bg-[#fee2e2] border border-[#d6deeb] hover:border-[#fecaca] text-[#475569] hover:text-[#b91c1c] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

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
                          {getStockHistoryPartName(txn)}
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
                            : hasTxnDateFilter
                              ? 'No stock history found for the selected date range.'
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
                Min (A) *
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
                Max (B) *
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

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Available (C) *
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                UOM (Unit of Measurement)
              </label>
              <input
                type="text"
                disabled={isSavingPart}
                value={partForm.uom}
                onChange={(e) => {
                  setPartForm({ ...partForm, uom: e.target.value });
                  setPartFormError('');
                }}
                placeholder="e.g., Nos, Pcs, Kg, Ltr..."
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Reorder Level
              </label>
              <input
                type="number"
                min="0"
                step="1"
                disabled={isSavingPart}
                value={partForm.reorderLevel}
                onChange={(e) => {
                  setPartForm({ ...partForm, reorderLevel: e.target.value });
                  setPartFormError('');
                }}
                placeholder="e.g., 5"
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Lead Time
              </label>
              <input
                type="text"
                disabled={isSavingPart}
                value={partForm.leadTime}
                onChange={(e) => {
                  setPartForm({ ...partForm, leadTime: e.target.value });
                  setPartFormError('');
                }}
                placeholder="e.g., 7 Days"
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Storage Location
              </label>
              <input
                type="text"
                disabled={isSavingPart}
                value={partForm.storageLocation}
                onChange={(e) => {
                  setPartForm({ ...partForm, storageLocation: e.target.value });
                  setPartFormError('');
                }}
                placeholder="e.g., A2/R1/BIN1"
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] disabled:opacity-60"
              />
            </div>
          </div>

          {/* Live Auto-Derived Category & Status Preview */}
          <div className="p-3 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
              Auto-Derived
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-[#475569]">
                Category:
              </span>
              <StatusBadge
                status={getSparePartCategory(
                  partForm.availableStock,
                  partForm.minStockLevel
                )}
                variant={
                  CATEGORY_BADGE_VARIANTS[
                    getSparePartCategory(
                      partForm.availableStock,
                      partForm.minStockLevel
                    )
                  ] || 'slate'
                }
                showDot
              />
              <span className="text-[11px] font-semibold text-[#475569] ml-1">
                Status:
              </span>
              <StatusBadge
                status={getStockStatus(partForm.availableStock)}
                variant={
                  STOCK_STATUS_VARIANTS[
                    getStockStatus(partForm.availableStock)
                  ] || 'green'
                }
                showDot
              />
            </div>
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
                  (SEVERITY_RANK[part.alertSeverity] || 0);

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
                        status={part.derivedCategory}
                        variant={
                          CATEGORY_BADGE_VARIANTS[part.derivedCategory] ||
                          'slate'
                        }
                        showDot
                      />
                      <StatusBadge
                        status={part.stockStatus}
                        variant={
                          STOCK_STATUS_VARIANTS[part.stockStatus] || 'green'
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
