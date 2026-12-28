const PM_SPARE_PARTS_MARKER = '\n__PM_SPARE_PARTS__:';

export const normalizePmSparePartsList = (list = []) => {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const partId = item.partId ?? item.PartId ?? item.part_id ?? null;
      const partCode = String(
        item.partCode ?? item.PartCode ?? item.part_code ?? ''
      ).trim();
      const partName = String(
        item.partName ?? item.PartName ?? item.part_name ?? item.name ?? ''
      ).trim();
      const quantityUsed = Number(
        item.quantityUsed ?? item.quantity_used ?? item.quantity ?? item.qty ?? 0
      );
      const unit = String(item.unit ?? item.uom ?? item.UOM ?? 'pcs').trim();
      if (
        (!partId && !partCode && !partName) ||
        !Number.isFinite(quantityUsed) ||
        quantityUsed <= 0
      ) {
        return null;
      }
      return {
        partId: partId != null && String(partId).trim() !== '' ? partId : null,
        partCode,
        partName: partName || partCode || `Part #${partId}`,
        quantityUsed,
        unit: unit || 'pcs',
      };
    })
    .filter(Boolean);
};

export const encodeTextWithPmSpareParts = (baseText, sparePartsUsed = []) => {
  const clean = String(baseText || '').trim();
  const rows = normalizePmSparePartsList(sparePartsUsed);
  if (rows.length === 0) return clean || '';
  return `${clean}${PM_SPARE_PARTS_MARKER}${JSON.stringify(rows)}`;
};

export const extractTextAndPmSpareParts = (rawText) => {
  const text = String(rawText || '');
  const idx = text.indexOf('__PM_SPARE_PARTS__:');
  if (idx === -1) {
    return { cleanText: text, sparePartsUsed: [] };
  }
  const cleanText = text.slice(0, idx).trim();
  const jsonPart = text.slice(idx + '__PM_SPARE_PARTS__:'.length).trim();
  try {
    const parsed = JSON.parse(jsonPart);
    return {
      cleanText,
      sparePartsUsed: normalizePmSparePartsList(parsed),
    };
  } catch {
    return { cleanText, sparePartsUsed: [] };
  }
};

export const formatSparePartsSummary = (sparePartsUsed = []) => {
  const normalized = normalizePmSparePartsList(sparePartsUsed);
  if (normalized.length === 0) return '';
  return normalized
    .map((sp) => {
      const unitPart = sp.unit ? ` ${sp.unit}` : '';
      return `${sp.partName} (${sp.quantityUsed}${unitPart})`;
    })
    .join(', ');
};

export const normalizeSparePartsByDayMap = (rawMap = {}) => {
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
    return {};
  }

  const normalized = {};
  Object.entries(rawMap).forEach(([dayKey, list]) => {
    const rawKey = String(dayKey).trim();
    if (!rawKey) return;
    let cleanDay = '';
    if (/^\d+$/.test(rawKey)) {
      cleanDay = String(Number(rawKey));
    } else {
      const isoMatch = rawKey.match(/^\d{4}-\d{2}-(\d{2})$/);
      if (isoMatch) {
        cleanDay = String(Number(isoMatch[1]));
      }
    }
    if (!cleanDay) return;
    normalized[cleanDay] = normalizePmSparePartsList(list);
  });
  return normalized;
};

/**
 * Aggregates per-day spare parts lists ({ "1": [...], "2": [...] }) into a single
 * sheet-level list by summing quantities per partId/partCode so saving Day 2 with
 * 0 parts never returns Day 1's deducted inventory stock.
 */
export const aggregateSparePartsByDay = (sparePartsByDay = {}) => {
  const cleanMap = normalizeSparePartsByDayMap(sparePartsByDay);
  const byKey = new Map();
  Object.values(cleanMap).forEach((dayList) => {
    dayList.forEach((sp) => {
      const key = String(sp.partId ?? sp.partCode ?? sp.partName).trim();
      if (!key) return;
      const existing = byKey.get(key);
      if (existing) {
        existing.quantityUsed += Number(sp.quantityUsed || 0);
      } else {
        byKey.set(key, { ...sp, quantityUsed: Number(sp.quantityUsed || 0) });
      }
    });
  });
  return Array.from(byKey.values()).filter(
    (sp) => Number.isFinite(sp.quantityUsed) && sp.quantityUsed > 0
  );
};

/**
 * Validates draft spare-parts rows against live inventory stock while accounting
 * for already-committed quantities on this checksheet (prevents double-deduction
 * on draft re-saves).
 * Returns { error, normalized, deltaToDeduct }.
 */
export const validateAndComputeSparePartsDelta = (
  draftRows = [],
  committedRows = [],
  liveSpareParts = []
) => {
  const committedByKey = new Map();
  normalizePmSparePartsList(committedRows).forEach((sp) => {
    const key = String(sp.partId ?? sp.partCode ?? sp.partName).trim();
    if (key) {
      committedByKey.set(key, (committedByKey.get(key) || 0) + sp.quantityUsed);
    }
  });

  const activeRows = (Array.isArray(draftRows) ? draftRows : []).filter(
    (r) =>
      r &&
      (String(r.partId ?? '').trim() !== '' ||
        String(r.partCode ?? '').trim() !== '' ||
        String(r.quantityUsed ?? '').trim() !== '')
  );

  const aggregated = new Map();
  for (let i = 0; i < activeRows.length; i += 1) {
    const row = activeRows[i];
    const key = String(row.partId ?? row.partCode ?? '').trim();
    if (!key) {
      return {
        error: `Please select a spare part for Spare Parts Used row ${i + 1}.`,
        normalized: [],
        deltaToDeduct: [],
      };
    }
    const qty = Number(row.quantityUsed);
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        error: `Please enter a valid quantity (> 0) for Spare Parts Used row ${i + 1}.`,
        normalized: [],
        deltaToDeduct: [],
      };
    }
    const matchedPart = (liveSpareParts || []).find(
      (p) => String(p.partId) === key || String(p.partCode) === key
    );
    const existing = aggregated.get(key);
    const nextQty = (existing?.quantityUsed || 0) + qty;
    aggregated.set(key, {
      partId: matchedPart?.partId ?? row.partId ?? null,
      partCode: matchedPart?.partCode ?? row.partCode ?? '',
      partName: matchedPart?.partName ?? row.partName ?? key,
      quantityUsed: nextQty,
      unit: matchedPart?.unit ?? matchedPart?.uom ?? row.unit ?? 'pcs',
      availableStock:
        matchedPart != null ? Number(matchedPart.availableStock || 0) : null,
    });
  }

  const normalized = [];
  const deltaToDeduct = [];

  for (const [key, item] of aggregated.entries()) {
    const alreadyCommitted = committedByKey.get(key) || 0;
    const delta = Math.max(0, item.quantityUsed - alreadyCommitted);
    if (item.availableStock != null && delta > item.availableStock) {
      return {
        error: `Insufficient stock for "${item.partName}": requested ${delta} additional ${item.unit}, but only ${item.availableStock} ${item.unit} available.`,
        normalized: [],
        deltaToDeduct: [],
      };
    }
    normalized.push({
      partId: item.partId,
      partCode: item.partCode,
      partName: item.partName,
      quantityUsed: item.quantityUsed,
      unit: item.unit,
    });
    if (delta > 0) {
      deltaToDeduct.push({
        partId: item.partId,
        partCode: item.partCode,
        partName: item.partName,
        quantityUsed: delta,
        unit: item.unit,
      });
    }
  }

  return { error: '', normalized, deltaToDeduct };
};
