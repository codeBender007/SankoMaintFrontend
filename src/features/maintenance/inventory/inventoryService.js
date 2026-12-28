import apiClient from '../../../services/api';
import {
  normalizeStockStatus,
  normalizeSparePartCategory,
} from './inventoryData';

const buildQueryString = (params = {}) => {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      searchParams.set(key, String(value).trim());
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
};

export const extractSparePartApiError = (
  err,
  fallbackMessage = 'Unable to complete spare parts request.'
) => {
  if (err?.statusCode === 401) {
    return 'Your session has expired or you are not authorized. Please sign in again.';
  }
  if (err?.statusCode === 403) {
    return 'You do not have permission to perform this spare parts action.';
  }
  const detail = err?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail.trim();
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = detail
      .map((item) => {
        if (typeof item === 'string') return item;
        const field = Array.isArray(item?.loc)
          ? item.loc[item.loc.length - 1]
          : '';
        return field ? `${field}: ${item?.msg || 'Invalid value'}` : item?.msg;
      })
      .filter(Boolean);
    if (messages.length > 0) return messages.join(' • ');
  }
  if (err?.data?.message) return String(err.data.message);
  if (err?.message) return String(err.message);
  return fallbackMessage;
};

export const normalizeSparePart = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const numericId = raw.PartId ?? raw.partId ?? raw.part_id ?? raw.id;
  const partId =
    numericId !== undefined && numericId !== null && numericId !== ''
      ? Number(numericId)
      : null;
  const partCode = partId !== null && !Number.isNaN(partId) ? String(partId) : '';
  const partName = String(
    raw.PartName ?? raw.partName ?? raw.part_name ?? raw.description ?? ''
  ).trim();
  const availableStock = Math.max(
    0,
    Number(
      raw.AvailableStock ?? raw.availableStock ?? raw.available_stock ?? 0
    ) || 0
  );
  const minStockLevel = Math.max(
    0,
    Number(
      raw.MinStock ??
        raw.minStockLevel ??
        raw.min_stock ??
        raw.minThreshold ??
        0
    ) || 0
  );
  const maxStockLevel = Math.max(
    minStockLevel,
    Number(
      raw.MaxStock ?? raw.maxStockLevel ?? raw.max_stock ?? minStockLevel
    ) || 0
  );
  const status = normalizeStockStatus(raw.Status ?? raw.status, availableStock);
  const category = normalizeSparePartCategory(
    raw.Category ?? raw.category,
    availableStock,
    minStockLevel
  );
  const uom = String(
    raw.UOM ?? raw.uom ?? raw.unit_of_measurement ?? raw.unitOfMeasurement ?? ''
  ).trim();
  const rawReorderLevel =
    raw.ReorderLevel ?? raw.reorder_level ?? raw.reorderLevel ?? null;
  const reorderLevel =
    rawReorderLevel !== null &&
    rawReorderLevel !== undefined &&
    String(rawReorderLevel).trim() !== '' &&
    !Number.isNaN(Number(rawReorderLevel))
      ? Number(rawReorderLevel)
      : null;
  const leadTime = String(
    raw.LeadTime ?? raw.lead_time ?? raw.leadTime ?? ''
  ).trim();
  const storageLocation = String(
    raw.StorageLocation ?? raw.storage_location ?? raw.storageLocation ?? ''
  ).trim();
  const remark = String(
    raw.Remark ?? raw.remark ?? raw.remarks ?? ''
  ).trim();

  return {
    PartId: partId,
    partId,
    partCode,
    PartName: partName,
    partName,
    description: partName,
    Category: category,
    category,
    UOM: uom,
    uom,
    ReorderLevel: reorderLevel,
    reorderLevel,
    LeadTime: leadTime,
    leadTime,
    StorageLocation: storageLocation,
    storageLocation,
    Remark: remark,
    remark,
    AvailableStock: availableStock,
    availableStock,
    MinStock: minStockLevel,
    minStockLevel,
    minThreshold: minStockLevel,
    MaxStock: maxStockLevel,
    maxStockLevel,
    Status: status,
    status,
    unit: uom || raw.unit || 'pcs',
    createdAt: raw.CreatedAt ?? raw.createdAt ?? null,
    updatedAt: raw.UpdatedAt ?? raw.updatedAt ?? null,
    lastUpdated: raw.UpdatedAt
      ? String(raw.UpdatedAt).slice(0, 10)
      : raw.CreatedAt
        ? String(raw.CreatedAt).slice(0, 10)
        : '',
  };
};

export const normalizeSparePartTransaction = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const rawType = String(
    raw.transaction_type ?? raw.transactionType ?? ''
  ).trim();
  const displayType =
    raw.transactionType ||
    (['ADD', 'RETURN', 'STOCK IN'].includes(rawType.toUpperCase())
      ? 'Stock In'
      : 'Stock Out');
  const partId = raw.partId ?? raw.PartId ?? raw.part_id ?? null;
  const partName = String(raw.partName ?? raw.part_name ?? '').trim();
  const txCode = String(
    raw.transactionId ??
      raw.transaction_code ??
      (raw.transaction_id != null ? `TXN-${raw.transaction_id}` : '')
  ).trim();
  const dateLabel =
    raw.transactionDate ||
    (raw.transaction_date
      ? String(raw.transaction_date).replace('T', ' ').slice(0, 16)
      : '');

  return {
    transaction_id: raw.transaction_id ?? null,
    transactionId: txCode,
    partId,
    partCode: partId != null ? String(partId) : '',
    partName,
    description: partName,
    transaction_type: rawType,
    transactionType: displayType,
    quantity: Number(raw.quantity ?? 0) || 0,
    previousStock: Number(raw.previousStock ?? raw.previous_stock ?? 0) || 0,
    updatedStock: Number(raw.updatedStock ?? raw.updated_stock ?? 0) || 0,
    machineId: raw.machine_id ?? null,
    machine: raw.machine || raw.machine_name || '—',
    breakdownId: raw.breakdown_id ?? null,
    party: raw.party || raw.issued_to_reference || raw.updated_by_name || '—',
    purpose: raw.purpose || '—',
    rawTransactionDate:
      raw.transaction_date ?? raw.created_at ?? raw.transactionDate ?? null,
    createdAt: raw.created_at ?? raw.createdAt ?? null,
    transactionDate: dateLabel,
    dateTime: dateLabel,
    updatedBy: raw.updatedBy || raw.updated_by_name || '—',
  };
};

const buildSparePartPayload = (data = {}) => {
  const payload = {};
  if (data.partName !== undefined || data.PartName !== undefined) {
    payload.PartName = String(data.PartName ?? data.partName ?? '').trim();
  }
  if (data.availableStock !== undefined || data.AvailableStock !== undefined) {
    payload.AvailableStock = Number(
      data.AvailableStock ?? data.availableStock
    );
  }
  if (
    data.minStockLevel !== undefined ||
    data.MinStock !== undefined ||
    data.minStock !== undefined
  ) {
    payload.MinStock = Number(
      data.MinStock ?? data.minStockLevel ?? data.minStock
    );
  }
  if (
    data.maxStockLevel !== undefined ||
    data.MaxStock !== undefined ||
    data.maxStock !== undefined
  ) {
    payload.MaxStock = Number(
      data.MaxStock ?? data.maxStockLevel ?? data.maxStock
    );
  }
  if (data.status !== undefined || data.Status !== undefined) {
    const rawStatus = String(data.Status ?? data.status ?? '').trim();
    if (rawStatus) {
      payload.Status = rawStatus;
    }
  }
  if (data.category !== undefined || data.Category !== undefined) {
    const rawCategory = String(data.Category ?? data.category ?? '').trim();
    if (rawCategory) {
      payload.Category = rawCategory;
    }
  }
  if (data.uom !== undefined || data.UOM !== undefined) {
    payload.UOM = String(data.UOM ?? data.uom ?? '').trim();
  }
  if (
    data.reorderLevel !== undefined ||
    data.ReorderLevel !== undefined ||
    data.reorder_level !== undefined
  ) {
    const rawReorder =
      data.ReorderLevel ?? data.reorderLevel ?? data.reorder_level;
    if (rawReorder !== '' && rawReorder !== null && rawReorder !== undefined) {
      payload.ReorderLevel = Number(rawReorder);
    } else {
      payload.ReorderLevel = null;
    }
  }
  if (
    data.leadTime !== undefined ||
    data.LeadTime !== undefined ||
    data.lead_time !== undefined
  ) {
    payload.LeadTime = String(
      data.LeadTime ?? data.leadTime ?? data.lead_time ?? ''
    ).trim();
  }
  if (
    data.storageLocation !== undefined ||
    data.StorageLocation !== undefined ||
    data.storage_location !== undefined
  ) {
    payload.StorageLocation = String(
      data.StorageLocation ??
        data.storageLocation ??
        data.storage_location ??
        ''
    ).trim();
  }
  if (data.remark !== undefined || data.Remark !== undefined) {
    payload.Remark = String(data.Remark ?? data.remark ?? '').trim();
  }
  return payload;
};

export const inventoryService = {
  // GET /api/spare-parts
  async fetchSpareParts(params = {}) {
    const pageSize = params.page_size ?? 200;
    const firstQuery = buildQueryString({
      search: params.search,
      status: params.status,
      page: params.page ?? 1,
      page_size: pageSize,
    });
    const firstRes = await apiClient.get(`/api/spare-parts${firstQuery}`);
    const firstItems = Array.isArray(firstRes?.items)
      ? firstRes.items
      : Array.isArray(firstRes)
        ? firstRes
        : [];
    const totalPages = Number(firstRes?.total_pages || 1);

    let allRaw = [...firstItems];
    if (!params.page && totalPages > 1) {
      const pagePromises = [];
      for (let p = 2; p <= totalPages; p += 1) {
        const qs = buildQueryString({
          search: params.search,
          status: params.status,
          page: p,
          page_size: pageSize,
        });
        pagePromises.push(apiClient.get(`/api/spare-parts${qs}`));
      }
      const restPages = await Promise.all(pagePromises);
      restPages.forEach((res) => {
        if (Array.isArray(res?.items)) {
          allRaw = allRaw.concat(res.items);
        }
      });
    }

    return {
      spareParts: allRaw.map(normalizeSparePart).filter(Boolean),
      total: Number(firstRes?.total ?? allRaw.length),
      page: Number(firstRes?.page ?? 1),
      totalPages,
    };
  },

  // GET /api/spare-parts/transactions
  async fetchSparePartTransactions(params = {}) {
    const pageSize = params.page_size ?? 200;
    const fromDate = params.from_date ?? params.start_date;
    const toDate = params.to_date ?? params.end_date;
    const firstQuery = buildQueryString({
      search: params.search,
      transaction_type: params.transaction_type,
      part_id: params.part_id,
      from_date: fromDate,
      to_date: toDate,
      page: params.page ?? 1,
      page_size: pageSize,
    });
    const firstRes = await apiClient.get(
      `/api/spare-parts/transactions${firstQuery}`
    );
    const firstItems = Array.isArray(firstRes?.items)
      ? firstRes.items
      : Array.isArray(firstRes)
        ? firstRes
        : [];
    const totalPages = Number(firstRes?.total_pages || 1);

    let allRaw = [...firstItems];
    if (!params.page && totalPages > 1) {
      const pagePromises = [];
      for (let p = 2; p <= totalPages; p += 1) {
        const qs = buildQueryString({
          search: params.search,
          transaction_type: params.transaction_type,
          part_id: params.part_id,
          from_date: fromDate,
          to_date: toDate,
          page: p,
          page_size: pageSize,
        });
        pagePromises.push(
          apiClient.get(`/api/spare-parts/transactions${qs}`)
        );
      }
      const restPages = await Promise.all(pagePromises);
      restPages.forEach((res) => {
        if (Array.isArray(res?.items)) {
          allRaw = allRaw.concat(res.items);
        }
      });
    }

    return {
      transactions: allRaw
        .map(normalizeSparePartTransaction)
        .filter(Boolean),
      total: Number(firstRes?.total ?? allRaw.length),
      page: Number(firstRes?.page ?? 1),
      totalPages,
    };
  },

  // GET /api/spare-parts/{part_id}
  async fetchSparePartById(partId) {
    const res = await apiClient.get(
      `/api/spare-parts/${encodeURIComponent(partId)}`
    );
    return normalizeSparePart(res?.spare_part ?? res);
  },

  // POST /api/spare-parts
  async createSparePart(data) {
    const payload = buildSparePartPayload(data);
    const res = await apiClient.post('/api/spare-parts', payload);
    return {
      success: Boolean(res?.success ?? true),
      message: res?.message || 'Spare part added successfully.',
      sparePart: normalizeSparePart(res?.spare_part ?? res),
    };
  },

  // PATCH /api/spare-parts/{part_id} (with PUT fallback if needed)
  async updateSparePart(partId, data, { usePut = false } = {}) {
    const payload = buildSparePartPayload(data);
    const endpoint = `/api/spare-parts/${encodeURIComponent(partId)}`;
    let res;
    if (usePut) {
      res = await apiClient.put(endpoint, payload);
    } else {
      try {
        res = await apiClient.patch(endpoint, payload);
      } catch (err) {
        if (err?.statusCode === 405) {
          res = await apiClient.put(endpoint, payload);
        } else {
          throw err;
        }
      }
    }
    return {
      success: Boolean(res?.success ?? true),
      message: res?.message || 'Spare part updated successfully.',
      sparePart: normalizeSparePart(res?.spare_part ?? res),
    };
  },

  // PUT /api/spare-parts/{part_id}
  async replaceSparePart(partId, data) {
    return this.updateSparePart(partId, data, { usePut: true });
  },

  // DELETE /api/spare-parts/{part_id}
  async deleteSparePart(partId) {
    const res = await apiClient.delete(
      `/api/spare-parts/${encodeURIComponent(partId)}`
    );
    return {
      success: Boolean(res?.success ?? true),
      message: res?.message || 'Spare part deleted successfully.',
      deletedPartId: res?.deletedPartId ?? partId,
    };
  },
};
