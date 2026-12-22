export const SPARE_PART_STATUSES = ['In Stock', 'Out of Stock'];

export const SPARE_PART_CATEGORIES = ['Critical', 'Non-Critical'];

export const CATEGORY_BADGE_VARIANTS = {
  Critical: 'orange',
  'Non-Critical': 'slate',
};

export const STOCK_STATUS_VARIANTS = {
  'In Stock': 'green',
  'Out of Stock': 'red',
};

export const getSparePartCategory = (availableStock, minStockLevel) => {
  const qty = Number(availableStock) || 0;
  const min = Number(minStockLevel) || 0;
  return qty < min ? 'Critical' : 'Non-Critical';
};

export const normalizeSparePartCategory = (
  category,
  availableStock,
  minStockLevel
) => {
  if (availableStock !== undefined && minStockLevel !== undefined) {
    return getSparePartCategory(availableStock, minStockLevel);
  }
  const cleaned = String(category || '').trim();
  if (!cleaned) return 'Non-Critical';
  const lowered = cleaned.toLowerCase();
  if (lowered === 'critical') return 'Critical';
  if (
    lowered === 'non-critical' ||
    lowered === 'non critical' ||
    lowered === 'noncritical'
  ) {
    return 'Non-Critical';
  }
  return cleaned;
};

export const getStockStatus = (availableStock) => {
  const qty = Number(availableStock) || 0;
  return qty > 0 ? 'In Stock' : 'Out of Stock';
};

export const getReorderStatus = (availableStock, reorderLevel) => {
  const reorder = Number(reorderLevel);
  if (!Number.isFinite(reorder) || reorder <= 0) return null;
  const available = Number(availableStock) || 0;
  if (available <= 0) return 'Out of Stock — Urgent Refill';
  if (available <= reorder) return 'Reorder Required';
  return null;
};

export const needsReorder = (part) =>
  Boolean(getReorderStatus(part?.availableStock, part?.reorderLevel));

export const normalizeStockStatus = (status, availableStock) => {
  if (availableStock !== undefined && availableStock !== null) {
    return getStockStatus(availableStock);
  }
  const lowered = String(status || '').trim().toLowerCase();
  if (lowered === 'out of stock') return 'Out of Stock';
  return 'In Stock';
};
