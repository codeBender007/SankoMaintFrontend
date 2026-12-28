import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { useAuth } from './AuthContext';
import {
  inventoryService,
  extractSparePartApiError,
} from '../features/maintenance/inventory/inventoryService';
import { getStockStatus } from '../features/maintenance/inventory/inventoryData';

const InventoryContext = createContext(null);

export const InventoryProvider = ({ children }) => {
  const { isAuthenticated, activeRole, user, hasPermission } = useAuth();
  const normRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const canViewSpareParts =
    hasPermission('inventory.view_spare_parts') ||
    normRole === 'admin' ||
    normRole === 'engineer' ||
    normRole === 'technician';

  const [spareParts, setSpareParts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [isSparePartsLoading, setIsSparePartsLoading] = useState(false);
  const [sparePartsError, setSparePartsError] = useState('');
  const [isTransactionsLoading, setIsTransactionsLoading] = useState(false);
  const [transactionsError, setTransactionsError] = useState('');

  const upsertLocalPart = useCallback((part) => {
    if (!part || part.partId == null) return;
    setSpareParts((prev) => {
      const exists = prev.some((p) => String(p.partId) === String(part.partId));
      if (exists) {
        return prev.map((p) =>
          String(p.partId) === String(part.partId) ? part : p
        );
      }
      return [part, ...prev];
    });
  }, []);

  const refreshSpareParts = useCallback(
    async (params = {}) => {
      if (!isAuthenticated || !canViewSpareParts) {
        return [];
      }

      setIsSparePartsLoading(true);
      setSparePartsError('');
      try {
        const res = await inventoryService.fetchSpareParts(params);
        setSpareParts(res.spareParts);
        return res.spareParts;
      } catch (err) {
        const msg = extractSparePartApiError(
          err,
          'Unable to load spare parts from server.'
        );
        setSparePartsError(msg);
        return [];
      } finally {
        setIsSparePartsLoading(false);
      }
    },
    [isAuthenticated, canViewSpareParts]
  );

  const refreshTransactions = useCallback(
    async (params = {}) => {
      if (!isAuthenticated || !canViewSpareParts) {
        return [];
      }

      setIsTransactionsLoading(true);
      setTransactionsError('');
      try {
        const res = await inventoryService.fetchSparePartTransactions(params);
        setTransactions(res.transactions);
        return res.transactions;
      } catch (err) {
        const msg = extractSparePartApiError(
          err,
          'Unable to load spare part stock history from server.'
        );
        setTransactionsError(msg);
        return [];
      } finally {
        setIsTransactionsLoading(false);
      }
    },
    [isAuthenticated, canViewSpareParts]
  );

  useEffect(() => {
    if (!isAuthenticated || !canViewSpareParts) {
      return undefined;
    }

    let isMounted = true;
    const loadInitial = async () => {
      setIsSparePartsLoading(true);
      setIsTransactionsLoading(true);
      setSparePartsError('');
      setTransactionsError('');

      const [partsRes, txnsRes] = await Promise.allSettled([
        inventoryService.fetchSpareParts(),
        inventoryService.fetchSparePartTransactions(),
      ]);

      if (!isMounted) return;

      if (partsRes.status === 'fulfilled') {
        setSpareParts(partsRes.value.spareParts);
      } else {
        setSparePartsError(
          extractSparePartApiError(
            partsRes.reason,
            'Unable to load spare parts from server.'
          )
        );
      }

      if (txnsRes.status === 'fulfilled') {
        setTransactions(txnsRes.value.transactions);
      } else {
        setTransactionsError(
          extractSparePartApiError(
            txnsRes.reason,
            'Unable to load spare part stock history from server.'
          )
        );
      }

      setIsSparePartsLoading(false);
      setIsTransactionsLoading(false);
    };

    loadInitial();
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, canViewSpareParts]);

  // GET /api/spare-parts/{part_id}
  const fetchSparePartById = useCallback(
    async (partId) => {
      const part = await inventoryService.fetchSparePartById(partId);
      if (part) {
        upsertLocalPart(part);
      }
      return part;
    },
    [upsertLocalPart]
  );

  // POST /api/spare-parts
  const createSparePart = useCallback(
    async (partData) => {
      const result = await inventoryService.createSparePart(partData);
      if (result.sparePart) {
        upsertLocalPart(result.sparePart);
      }
      await Promise.all([refreshSpareParts(), refreshTransactions()]);
      return result;
    },
    [upsertLocalPart, refreshSpareParts, refreshTransactions]
  );

  // PATCH /api/spare-parts/{part_id} (with PUT fallback)
  const updateSparePart = useCallback(
    async (partId, partData, options = {}) => {
      const result = await inventoryService.updateSparePart(
        partId,
        partData,
        options
      );
      if (result.sparePart) {
        upsertLocalPart(result.sparePart);
      }
      await Promise.all([refreshSpareParts(), refreshTransactions()]);
      return result;
    },
    [upsertLocalPart, refreshSpareParts, refreshTransactions]
  );

  // DELETE /api/spare-parts/{part_id}
  const deleteSparePart = useCallback(
    async (partId) => {
      const result = await inventoryService.deleteSparePart(partId);
      setSpareParts((prev) =>
        prev.filter((p) => String(p.partId) !== String(partId))
      );
      await Promise.all([refreshSpareParts(), refreshTransactions()]);
      return result;
    },
    [refreshSpareParts, refreshTransactions]
  );

  const saveSparePart = useCallback(
    async (partData, isEditMode = false) => {
      if (isEditMode) {
        return updateSparePart(partData.partId ?? partData.PartId, partData);
      }
      return createSparePart(partData);
    },
    [createSparePart, updateSparePart]
  );

  // Deduct spare parts via PATCH /api/spare-parts/{part_id} and re-fetch live list & history
  const deductSpareParts = useCallback(
    async ({ sparePartsUsed = [] }) => {
      if (!sparePartsUsed || sparePartsUsed.length === 0) return;

      const usageByKey = new Map();
      sparePartsUsed.forEach((u) => {
        const key = String(u?.partId ?? u?.partCode ?? '').trim();
        const qty = Number(u?.quantityUsed ?? u?.quantity ?? 0);
        if (key && qty > 0) {
          usageByKey.set(key, (usageByKey.get(key) || 0) + qty);
        }
      });

      if (usageByKey.size === 0) return;

      let currentList = spareParts;
      if (currentList.length === 0) {
        currentList = await refreshSpareParts();
      }

      const patchPromises = [];
      usageByKey.forEach((totalUsed, key) => {
        const part = currentList.find(
          (p) => String(p.partId) === key || String(p.partCode) === key
        );
        if (!part || part.partId == null) return;

        const previousStock = Number(part.availableStock || 0);
        const newStock = Math.max(0, previousStock - totalUsed);
        const nextStatus = getStockStatus(newStock, part.minStockLevel);

        patchPromises.push(
          inventoryService.updateSparePart(part.partId, {
            AvailableStock: newStock,
            Status: nextStatus,
          })
        );
      });

      if (patchPromises.length > 0) {
        await Promise.allSettled(patchPromises);
        await Promise.all([refreshSpareParts(), refreshTransactions()]);
      }
    },
    [spareParts, refreshSpareParts, refreshTransactions]
  );

  const deductSparePartsForPm = useCallback(
    ({ sparePartsUsed = [] }) => deductSpareParts({ sparePartsUsed }),
    [deductSpareParts]
  );

  const deductSparePartsForBreakdown = useCallback(
    ({ sparePartsUsed = [] }) => deductSpareParts({ sparePartsUsed }),
    [deductSpareParts]
  );

  const visibleSpareParts =
    isAuthenticated && canViewSpareParts ? spareParts : [];
  const visibleTransactions =
    isAuthenticated && canViewSpareParts ? transactions : [];

  return (
    <InventoryContext.Provider
      value={{
        spareParts: visibleSpareParts,
        transactions: visibleTransactions,
        stockLedger: visibleTransactions,
        isSparePartsLoading,
        sparePartsError:
          isAuthenticated && canViewSpareParts ? sparePartsError : '',
        isTransactionsLoading,
        transactionsError:
          isAuthenticated && canViewSpareParts ? transactionsError : '',
        refreshSpareParts,
        refreshTransactions,
        fetchSparePartById,
        createSparePart,
        updateSparePart,
        saveSparePart,
        deleteSparePart,
        deductSparePartsForPm,
        deductSparePartsForBreakdown,
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useInventory = () => {
  const context = useContext(InventoryContext);
  if (!context) {
    throw new Error('useInventory must be used within an InventoryProvider');
  }
  return context;
};
