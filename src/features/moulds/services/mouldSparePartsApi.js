import apiClient from '../../../services/api';
import { extractMouldApiError } from './mouldsApi';

const SPARE_PARTS_BASE = '/api/moulds/spare-parts';

export { extractMouldApiError };

export const derivePartCategory = (availableStock, minStockLevel) => {
  const avail = Number(availableStock ?? 0);
  const min = Number(minStockLevel ?? 0);
  return avail < min ? 'Critical' : 'Non-Critical';
};

export const derivePartStatus = (availableStock, minStockLevel) => {
  const avail = Number(availableStock ?? 0);
  const min = Number(minStockLevel ?? 0);
  if (avail <= 0) return 'Out of Stock';
  if (avail < min) return 'Low Stock';
  return 'In Stock';
};

export const normalizeMouldSparePart = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const partId = raw.part_id ?? raw.PartId ?? raw.partId ?? raw.id;
  const partCode =
    raw.part_code ?? raw.PartCode ?? raw.partCode ?? (partId ? `MSP-${partId}` : '');
  const partName = raw.part_name ?? raw.PartName ?? raw.partName ?? '';
  const uom = raw.uom ?? raw.UOM ?? raw.unit ?? 'Nos';
  const minStockLevel = Number(
    raw.min_stock_level ?? raw.MinStockLevel ?? raw.minStockLevel ?? 0
  );
  const maxStockLevel = Number(
    raw.max_stock_level ?? raw.MaxStockLevel ?? raw.maxStockLevel ?? 0
  );
  const availableStock = Number(
    raw.available_stock ??
      raw.present_stock ??
      raw.AvailableStock ??
      raw.availableStock ??
      0
  );
  const reorderLevel =
    raw.reorder_level ?? raw.ReorderLevel ?? raw.reorderLevel ?? null;
  const unitPrice = Number(raw.unit_price ?? raw.unitPrice ?? 0);

  return {
    id: partId,
    part_id: partId,
    partId,
    part_code: partCode,
    partCode,
    part_name: partName,
    partName,
    category:
      raw.category ?? derivePartCategory(availableStock, minStockLevel),
    uom,
    min_stock_level: minStockLevel,
    minStockLevel,
    max_stock_level: maxStockLevel,
    maxStockLevel,
    available_stock: availableStock,
    availableStock,
    reorder_level: reorderLevel !== null && reorderLevel !== '' ? Number(reorderLevel) : null,
    reorderLevel: reorderLevel !== null && reorderLevel !== '' ? Number(reorderLevel) : null,
    lead_time: raw.lead_time ?? raw.LeadTime ?? raw.leadTime ?? '',
    leadTime: raw.lead_time ?? raw.LeadTime ?? raw.leadTime ?? '',
    storage_location:
      raw.storage_location ?? raw.StorageLocation ?? raw.storageLocation ?? '',
    storageLocation:
      raw.storage_location ?? raw.StorageLocation ?? raw.storageLocation ?? '',
    unit_price: unitPrice,
    unitPrice,
    status: derivePartStatus(availableStock, minStockLevel),
    is_active: raw.is_active ?? raw.isActive ?? true,
    created_at: raw.created_at ?? raw.CreatedAt ?? null,
    updated_at: raw.updated_at ?? raw.UpdatedAt ?? null,
  };
};

export const normalizeMouldStockTransaction = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const transactionId =
    raw.transaction_id ?? raw.transactionId ?? raw.id;
  const partId = raw.part_id ?? raw.PartId ?? raw.partId ?? null;
  const mouldId = raw.mould_id ?? raw.mouldId ?? null;
  const partNo = raw.part_no ?? raw.mould_part_no ?? '';
  const mouldName = raw.mould_name ?? raw.mouldName ?? '';

  return {
    id: transactionId,
    transaction_id: transactionId,
    transaction_code:
      raw.transaction_code ??
      raw.transactionCode ??
      (transactionId ? `MTXN-${transactionId}` : ''),
    part_id: partId,
    part_name: raw.part_name ?? raw.partName ?? (partId ? `Part #${partId}` : '—'),
    transaction_type: String(
      raw.transaction_type ?? raw.transactionType ?? raw.type ?? 'ADJUSTMENT'
    ).toUpperCase(),
    quantity: Number(raw.quantity ?? 0),
    previous_stock: Number(raw.previous_stock ?? raw.previousStock ?? 0),
    updated_stock: Number(raw.updated_stock ?? raw.updatedStock ?? 0),
    mould_id: mouldId,
    mould_label:
      partNo && mouldName
        ? `${partNo} — ${mouldName}`
        : mouldName || partNo || (mouldId ? `Mould #${mouldId}` : '—'),
    issued_to_reference:
      raw.issued_to_reference ?? raw.issuedToReference ?? raw.reference ?? '—',
    purpose: raw.purpose ?? raw.remarks ?? '—',
    transaction_date:
      raw.transaction_date ??
      raw.transactionDate ??
      raw.created_at ??
      raw.createdAt ??
      '',
    updated_by:
      raw.updated_by_name ??
      raw.performed_by_name ??
      raw.updated_by ??
      raw.performed_by ??
      '—',
  };
};

// ============================================================================
// Spare Parts CRUD & Stock Adjustment (/api/moulds/spare-parts)
// ============================================================================

export const listMouldSpareParts = async ({
  search = '',
  category = '',
  status = '',
  page = 1,
  pageSize = 500,
  signal,
} = {}) => {
  const params = new URLSearchParams();
  if (search && search.trim()) params.set('search', search.trim());
  if (category) params.set('category', category);
  if (status) params.set('status', status);
  if (page) params.set('page', String(page));
  if (pageSize) params.set('page_size', String(pageSize));

  const qs = params.toString();
  const response = await apiClient.get(
    qs ? `${SPARE_PARTS_BASE}?${qs}` : SPARE_PARTS_BASE,
    { signal }
  );

  const rawItems = Array.isArray(response?.items)
    ? response.items
    : Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response)
        ? response
        : [];

  const items = rawItems.map(normalizeMouldSparePart).filter(Boolean);
  return {
    items,
    total: typeof response?.total === 'number' ? response.total : items.length,
  };
};

export const getMouldSparePartById = async (partId, { signal } = {}) => {
  const response = await apiClient.get(
    `${SPARE_PARTS_BASE}/${encodeURIComponent(partId)}`,
    { signal }
  );
  return normalizeMouldSparePart(response?.data ?? response);
};

export const createMouldSparePart = async (payload) => {
  const response = await apiClient.post(SPARE_PARTS_BASE, payload);
  return {
    part: normalizeMouldSparePart(response?.data ?? response),
    message: response?.message || 'Mould spare part added successfully.',
  };
};

export const updateMouldSparePart = async (partId, payload) => {
  const response = await apiClient.put(
    `${SPARE_PARTS_BASE}/${encodeURIComponent(partId)}`,
    payload
  );
  return {
    part: normalizeMouldSparePart(response?.data ?? response),
    message: response?.message || 'Mould spare part updated successfully.',
  };
};

export const patchMouldSparePart = async (partId, payload) => {
  const response = await apiClient.patch(
    `${SPARE_PARTS_BASE}/${encodeURIComponent(partId)}`,
    payload
  );
  return {
    part: normalizeMouldSparePart(response?.data ?? response),
    message: response?.message || 'Mould spare part updated successfully.',
  };
};

export const createMouldStockTransaction = async (partId, payload) => {
  const response = await apiClient.post(
    `${SPARE_PARTS_BASE}/${encodeURIComponent(partId)}/transactions`,
    payload
  );
  return {
    data: response?.data ?? response,
    part: response?.part ? normalizeMouldSparePart(response.part) : null,
    message: response?.message || 'Stock transaction recorded successfully.',
  };
};

export const adjustMouldSparePartStock = async (partId, payload) => {
  const response = await apiClient.post(
    `${SPARE_PARTS_BASE}/${encodeURIComponent(partId)}/adjust`,
    payload
  );
  return {
    data: response?.data ?? response,
    part: response?.part ? normalizeMouldSparePart(response.part) : null,
    message: response?.message || 'Stock adjusted successfully.',
  };
};

export const deleteMouldSparePart = async (partId) => {
  const response = await apiClient.delete(
    `${SPARE_PARTS_BASE}/${encodeURIComponent(partId)}`
  );
  return {
    success: Boolean(response?.success ?? true),
    message: response?.message || 'Mould spare part deleted successfully.',
  };
};

// ============================================================================
// Stock History Transactions (/api/moulds/spare-parts/transactions)
// ============================================================================

export const listMouldStockTransactions = async ({
  partId = '',
  search = '',
  transactionType = '',
  fromDate = '',
  toDate = '',
  updatedBy = '',
  page = 1,
  pageSize = 200,
  signal,
} = {}) => {
  const params = new URLSearchParams();
  if (partId) params.set('part_id', String(partId));
  if (search && search.trim()) params.set('search', search.trim());
  if (transactionType) params.set('transaction_type', transactionType);
  if (fromDate) params.set('from_date', fromDate);
  if (toDate) params.set('to_date', toDate);
  if (updatedBy && updatedBy.trim()) params.set('updated_by', updatedBy.trim());
  if (page) params.set('page', String(page));
  if (pageSize) params.set('page_size', String(pageSize));

  const qs = params.toString();
  const response = await apiClient.get(
    qs
      ? `${SPARE_PARTS_BASE}/transactions?${qs}`
      : `${SPARE_PARTS_BASE}/transactions`,
    { signal }
  );

  const rawItems = Array.isArray(response?.items)
    ? response.items
    : Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response)
        ? response
        : [];

  const items = rawItems.map(normalizeMouldStockTransaction).filter(Boolean);
  return {
    items,
    total: typeof response?.total === 'number' ? response.total : items.length,
  };
};
