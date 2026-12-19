export const SPARE_PART_STATUSES = ['Critical', 'In Stock', 'Out of Stock'];

export const STOCK_STATUS_VARIANTS = {
  'In Stock': 'green',
  Critical: 'orange',
  'Out of Stock': 'red',
};

export const getStockStatus = (availableStock, minStockLevel) => {
  const qty = Number(availableStock);
  const min = Number(minStockLevel);
  if (qty <= 0) return 'Out of Stock';
  if (qty <= min) return 'Critical';
  return 'In Stock';
};

export const normalizeStockStatus = (status, availableStock, minStockLevel) => {
  if (SPARE_PART_STATUSES.includes(status)) return status;
  const lowered = String(status || '').trim().toLowerCase();
  if (lowered === 'in stock') return 'In Stock';
  if (lowered === 'out of stock') return 'Out of Stock';
  if (
    lowered === 'low stock' ||
    lowered === 'critical' ||
    lowered === 'critical stock' ||
    lowered === 'reorder required'
  ) {
    return 'Critical';
  }
  return getStockStatus(availableStock, minStockLevel);
};
