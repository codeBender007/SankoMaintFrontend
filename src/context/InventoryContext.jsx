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
} from '../features/inventory/inventoryService';
import { getStockStatus } from '../features/inventory/inventoryData';

const InventoryContext = createContext(null);

const formatTodayDate = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const InventoryProvider = ({ children }) => {
  const { isAuthenticated, hasPermission } = useAuth();
  const canViewSpareParts = hasPermission('inventory.view_spare_parts');

  const [spareParts, setSpareParts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [isSparePartsLoading, setIsSparePartsLoading] = useState(false);
  const [sparePartsError, setSparePartsError] = useState('');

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
        setSpareParts([]);
        setSparePartsError('');
        setIsSparePartsLoading(false);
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

  useEffect(() => {
    if (!isAuthenticated || !canViewSpareParts) {
      return undefined;
    }

    let isMounted = true;
    const loadInitial = async () => {
      setIsSparePartsLoading(true);
      setSparePartsError('');
      try {
        const res = await inventoryService.fetchSpareParts();
        if (isMounted) {
          setSpareParts(res.spareParts);
        }
      } catch (err) {
        if (isMounted) {
          setSparePartsError(
            extractSparePartApiError(
              err,
              'Unable to load spare parts from server.'
            )
          );
        }
      } finally {
        if (isMounted) {
          setIsSparePartsLoading(false);
        }
      }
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
    async (partData, updatedBy = 'Admin') => {
      const result = await inventoryService.createSparePart(partData);
      if (result.sparePart) {
        upsertLocalPart(result.sparePart);
        if (result.sparePart.availableStock > 0) {
          const todayStr = formatTodayDate();
          setTransactions((prev) => [
            {
              transactionId: `TXN-${Date.now()}`,
              partId: result.sparePart.partId,
              partCode: result.sparePart.partCode,
              partName: result.sparePart.partName,
              description: result.sparePart.partName,
              transactionType: 'Stock In',
              quantity: result.sparePart.availableStock,
              previousStock: 0,
              updatedStock: result.sparePart.availableStock,
              machine: '—',
              party: updatedBy,
              purpose: 'Initial Stock Entry',
              transactionDate: todayStr,
              dateTime: todayStr,
              updatedBy,
              remarks: 'New spare part created.',
            },
            ...prev,
          ]);
        }
      }
      await refreshSpareParts();
      return result;
    },
    [upsertLocalPart, refreshSpareParts]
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
      await refreshSpareParts();
      return result;
    },
    [upsertLocalPart, refreshSpareParts]
  );

  // DELETE /api/spare-parts/{part_id}
  const deleteSparePart = useCallback(
    async (partId) => {
      const result = await inventoryService.deleteSparePart(partId);
      setSpareParts((prev) =>
        prev.filter((p) => String(p.partId) !== String(partId))
      );
      await refreshSpareParts();
      return result;
    },
    [refreshSpareParts]
  );

  const saveSparePart = useCallback(
    async (partData, isEditMode = false, updatedBy = 'Admin') => {
      if (isEditMode) {
        return updateSparePart(partData.partId ?? partData.PartId, partData);
      }
      return createSparePart(partData, updatedBy);
    },
    [createSparePart, updateSparePart]
  );

  // Deduct spare parts via PATCH /api/spare-parts/{part_id} and re-fetch live list
  const deductSpareParts = useCallback(
    async ({
      referenceId,
      machineId,
      completionDate,
      sparePartsUsed = [],
      purpose = 'Breakdown',
      updatedBy = 'Engineer',
    }) => {
      if (!sparePartsUsed || sparePartsUsed.length === 0) return;

      const dateStr =
        (completionDate && String(completionDate).slice(0, 10)) ||
        formatTodayDate();

      // Aggregate requested usage per partId / partCode
      const usageByKey = new Map();
      sparePartsUsed.forEach((u) => {
        const key = String(u?.partId ?? u?.partCode ?? '').trim();
        const qty = Number(u?.quantityUsed ?? u?.quantity ?? 0);
        if (key && qty > 0) {
          usageByKey.set(key, (usageByKey.get(key) || 0) + qty);
        }
      });

      if (usageByKey.size === 0) return;

      // Ensure we deduct against latest server stock
      let currentList = spareParts;
      if (currentList.length === 0) {
        currentList = await refreshSpareParts();
      }

      const newTxns = [];
      const patchPromises = [];

      usageByKey.forEach((totalUsed, key) => {
        const part = currentList.find(
          (p) => String(p.partId) === key || String(p.partCode) === key
        );
        if (!part || part.partId == null) return;

        const previousStock = Number(part.availableStock || 0);
        const actualDeducted = Math.min(previousStock, totalUsed);
        const newStock = Math.max(0, previousStock - totalUsed);
        const nextStatus = getStockStatus(newStock, part.minStockLevel);

        patchPromises.push(
          inventoryService.updateSparePart(part.partId, {
            AvailableStock: newStock,
            Status: nextStatus,
          })
        );

        if (actualDeducted > 0) {
          newTxns.push({
            transactionId: `TXN-${Date.now()}-${part.partId}`,
            partId: part.partId,
            partCode: part.partCode,
            partName: part.partName,
            description: part.partName,
            transactionType: 'Stock Out',
            quantity: actualDeducted,
            previousStock,
            updatedStock: newStock,
            machine: machineId ? String(machineId) : '—',
            party: `${referenceId} (${machineId || 'Machine'})`,
            purpose,
            transactionDate: dateStr,
            dateTime: completionDate || dateStr,
            updatedBy,
            remarks: `Auto-deducted for ${referenceId}.`,
          });
        }
      });

      if (patchPromises.length > 0) {
        await Promise.allSettled(patchPromises);
        if (newTxns.length > 0) {
          setTransactions((prev) => [...newTxns, ...prev]);
        }
        await refreshSpareParts();
      }
    },
    [spareParts, refreshSpareParts]
  );

  const deductSparePartsForPm = useCallback(
    ({ pmId, machineId, completionDate, sparePartsUsed = [] }) =>
      deductSpareParts({
        referenceId: pmId,
        machineId,
        completionDate,
        sparePartsUsed,
        purpose: 'Preventive Maintenance',
        updatedBy: 'Engineer',
      }),
    [deductSpareParts]
  );

  const deductSparePartsForBreakdown = useCallback(
    ({ breakdownId, machineId, completionDate, sparePartsUsed = [] }) =>
      deductSpareParts({
        referenceId: breakdownId,
        machineId,
        completionDate,
        sparePartsUsed,
        purpose: 'Breakdown',
        updatedBy: 'Engineer',
      }),
    [deductSpareParts]
  );

  const visibleSpareParts =
    isAuthenticated && canViewSpareParts ? spareParts : [];

  return (
    <InventoryContext.Provider
      value={{
        spareParts: visibleSpareParts,
        transactions,
        stockLedger: transactions,
        isSparePartsLoading,
        sparePartsError:
          isAuthenticated && canViewSpareParts ? sparePartsError : '',
        refreshSpareParts,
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
