import { createContext, useContext, useState, useEffect } from 'react';
import { loadFromStorage, saveToStorage } from '../utils/storage';
import {
  initialSpareParts,
  initialStockTransactions,
  getStockStatus,
  normalizeStockStatus,
} from '../features/inventory/inventoryData';

const InventoryContext = createContext(null);

const SPARE_PARTS_STORAGE_KEY = 'sanko_gosei_spare_parts_v2';
const STOCK_TXNS_STORAGE_KEY = 'sanko_gosei_stock_txns_v2';

const formatTodayDate = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const normalizeSparePart = (raw) => {
  const partId = String(raw?.partId || raw?.partCode || '').trim();
  const partName = String(raw?.partName || raw?.description || '').trim();
  const availableStock = Math.max(0, Number(raw?.availableStock ?? 0) || 0);
  const minStockLevel = Math.max(
    0,
    Number(raw?.minStockLevel ?? raw?.minThreshold ?? 0) || 0
  );
  const maxStockLevel = Math.max(
    minStockLevel,
    Number(raw?.maxStockLevel ?? Math.max(minStockLevel, availableStock)) || 0
  );
  const quantity = Math.max(
    0,
    Number(raw?.quantity ?? availableStock) || 0
  );
  const status = normalizeStockStatus(
    raw?.status,
    availableStock,
    minStockLevel
  );
  const unit = raw?.unit || 'pcs';

  return {
    ...raw,
    partId,
    partCode: partId,
    partName,
    description: partName,
    availableStock,
    minStockLevel,
    minThreshold: minStockLevel,
    maxStockLevel,
    quantity,
    status,
    unit,
    lastUpdated: raw?.lastUpdated || formatTodayDate(),
  };
};

const loadInitialSpareParts = () => {
  const stored = loadFromStorage(SPARE_PARTS_STORAGE_KEY, null);
  if (!Array.isArray(stored) || stored.length === 0) {
    return initialSpareParts.map(normalizeSparePart);
  }
  const valid = stored
    .filter(
      (p) =>
        p &&
        typeof p === 'object' &&
        (p.partId || p.partCode) &&
        (p.partName || p.description)
    )
    .map(normalizeSparePart);
  return valid.length > 0
    ? valid
    : initialSpareParts.map(normalizeSparePart);
};

const loadInitialTransactions = () => {
  const stored = loadFromStorage(STOCK_TXNS_STORAGE_KEY, null);
  if (!Array.isArray(stored)) {
    return initialStockTransactions;
  }
  return stored.filter((t) => t && typeof t === 'object' && t.transactionId);
};

export const InventoryProvider = ({ children }) => {
  const [spareParts, setSpareParts] = useState(loadInitialSpareParts);
  const [transactions, setTransactions] = useState(loadInitialTransactions);

  useEffect(() => {
    saveToStorage(SPARE_PARTS_STORAGE_KEY, spareParts);
  }, [spareParts]);

  useEffect(() => {
    saveToStorage(STOCK_TXNS_STORAGE_KEY, transactions);
  }, [transactions]);

  // Add or edit a spare part and log initial stock transaction
  const saveSparePart = (partData, isEditMode = false, updatedBy = 'Admin') => {
    const normalized = normalizeSparePart(partData);
    const todayStr = formatTodayDate();

    if (isEditMode) {
      setSpareParts((prev) =>
        prev.map((p) =>
          p.partId.toLowerCase() === normalized.partId.toLowerCase()
            ? normalized
            : p
        )
      );
      return normalized;
    }

    setSpareParts((prev) => [normalized, ...prev]);

    if (normalized.availableStock > 0) {
      const newTxn = {
        transactionId: `TXN-2026-${901 + transactions.length}`,
        partId: normalized.partId,
        partCode: normalized.partId,
        partName: normalized.partName,
        description: normalized.partName,
        transactionType: 'Stock In',
        quantity: normalized.availableStock,
        previousStock: 0,
        updatedStock: normalized.availableStock,
        machine: '—',
        party: updatedBy,
        purpose: 'Initial Stock Entry',
        transactionDate: todayStr,
        dateTime: todayStr,
        updatedBy,
        remarks: 'New spare part added to inventory catalog.',
      };
      setTransactions((prev) => [newTxn, ...prev]);
    }

    return normalized;
  };

  const deleteSparePart = (partId) => {
    const key = String(partId || '').trim().toLowerCase();
    if (!key) return;
    setSpareParts((prev) =>
      prev.filter(
        (p) =>
          p.partId.toLowerCase() !== key && p.partCode.toLowerCase() !== key
      )
    );
  };

  // Shared helper to deduct spare parts from React state and log history entries
  const deductSpareParts = ({
    referenceId,
    machineId,
    completionDate,
    sparePartsUsed = [],
    purpose = 'Breakdown',
    updatedBy = 'Engineer',
  }) => {
    if (!sparePartsUsed || sparePartsUsed.length === 0) return;

    const newTxns = [];
    const dateStr =
      (completionDate && String(completionDate).slice(0, 10)) ||
      formatTodayDate();

    const updatedParts = spareParts.map((part) => {
      const matchingUses = sparePartsUsed.filter(
        (u) => u.partCode === part.partCode || u.partId === part.partId
      );
      if (matchingUses.length === 0) return part;

      const totalUsed = matchingUses.reduce(
        (sum, u) => sum + Number(u.quantityUsed || u.quantity || 0),
        0
      );
      const previousStock = Number(part.availableStock || 0);
      const actualDeducted = Math.min(previousStock, totalUsed);
      const newStock = Math.max(0, previousStock - totalUsed);
      const nextStatus = getStockStatus(newStock, part.minStockLevel);

      if (actualDeducted > 0) {
        newTxns.push({
          transactionId: `TXN-2026-${901 + transactions.length + newTxns.length}`,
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

      return {
        ...part,
        availableStock: newStock,
        status: nextStatus,
        lastUpdated: dateStr,
      };
    });

    setSpareParts(updatedParts);

    if (newTxns.length > 0) {
      setTransactions((prev) => [...newTxns, ...prev]);
    }
  };

  const deductSparePartsForPm = ({
    pmId,
    machineId,
    completionDate,
    sparePartsUsed = [],
  }) =>
    deductSpareParts({
      referenceId: pmId,
      machineId,
      completionDate,
      sparePartsUsed,
      purpose: 'Preventive Maintenance',
      updatedBy: 'Engineer',
    });

  const deductSparePartsForBreakdown = ({
    breakdownId,
    machineId,
    completionDate,
    sparePartsUsed = [],
  }) =>
    deductSpareParts({
      referenceId: breakdownId,
      machineId,
      completionDate,
      sparePartsUsed,
      purpose: 'Breakdown',
      updatedBy: 'Engineer',
    });

  return (
    <InventoryContext.Provider
      value={{
        spareParts,
        transactions,
        stockLedger: transactions,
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
