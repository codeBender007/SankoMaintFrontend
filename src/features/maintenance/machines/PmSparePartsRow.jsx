import { Package, Plus, Trash2 } from 'lucide-react';
import { normalizePmSparePartsList } from './pmSparePartsUtils';

const PmSparePartsRow = ({
  spareParts = [],
  value = [],
  committedValue = [],
  isEditable = false,
  onChange,
  isLockedFuture = false,
}) => {
  const rows = Array.isArray(value) ? value : [];
  const committedByKey = new Map();
  normalizePmSparePartsList(committedValue).forEach((sp) => {
    const key = String(sp.partId ?? sp.partCode ?? '').trim();
    if (key) {
      committedByKey.set(key, (committedByKey.get(key) || 0) + sp.quantityUsed);
    }
  });

  const handleAddRow = () => {
    if (!isEditable || typeof onChange !== 'function') return;
    onChange([
      ...rows,
      { partId: '', partCode: '', partName: '', quantityUsed: 1, unit: 'pcs' },
    ]);
  };

  const handleRemoveRow = (idx) => {
    if (!isEditable || typeof onChange !== 'function') return;
    onChange(rows.filter((_, i) => i !== idx));
  };

  const handlePartSelect = (idx, selectedPartId) => {
    if (!isEditable || typeof onChange !== 'function') return;
    const matched = (spareParts || []).find(
      (p) => String(p.partId) === String(selectedPartId)
    );
    const next = rows.map((r, i) =>
      i === idx
        ? {
            ...r,
            partId: matched ? matched.partId : '',
            partCode: matched ? matched.partCode : '',
            partName: matched ? matched.partName : '',
            unit: matched ? matched.unit || matched.uom || 'pcs' : 'pcs',
            quantityUsed: r.quantityUsed > 0 ? r.quantityUsed : 1,
          }
        : r
    );
    onChange(next);
  };

  const handleQtyChange = (idx, rawQty) => {
    if (!isEditable || typeof onChange !== 'function') return;
    const parsed = rawQty === '' ? '' : Math.max(0, Number(rawQty));
    const next = rows.map((r, i) =>
      i === idx ? { ...r, quantityUsed: parsed } : r
    );
    onChange(next);
  };

  const displayNormalized = normalizePmSparePartsList(rows);

  return (
    <div className="border-x border-b border-[#1e293b] bg-white px-3 py-2.5 text-[11px] text-[#0f172a]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 font-extrabold uppercase tracking-wide text-[#0f172a]">
          <Package className="w-3.5 h-3.5 text-[#0c1bd6] shrink-0 print:hidden" />
          <span>Spare Parts Used</span>
          {displayNormalized.length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded bg-[#eef4ff] text-[#0c1bd6] text-[10px] font-bold">
              {displayNormalized.length}
            </span>
          )}
        </div>

        {isEditable && (
          <button
            type="button"
            onClick={handleAddRow}
            className="h-7 px-2.5 rounded-lg bg-[#eef4ff] hover:bg-[#dce8ff] text-[#0c1bd6] text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer print:hidden"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Spare Part</span>
          </button>
        )}
      </div>

      {isEditable ? (
        rows.length === 0 ? (
          <p className="text-[11px] text-[#64748b] italic">
            No spare parts added. Click &ldquo;Add Spare Part&rdquo; if any parts were consumed during this PM.
          </p>
        ) : (
          <div className="space-y-2">
            {rows.map((row, idx) => {
              const key = String(row.partId ?? row.partCode ?? '').trim();
              const matchedPart = (spareParts || []).find(
                (p) => String(p.partId) === key || String(p.partCode) === key
              );
              const availableStock =
                matchedPart != null ? Number(matchedPart.availableStock || 0) : null;
              const committedQty = committedByKey.get(key) || 0;
              const maxAllowed =
                availableStock != null ? availableStock + committedQty : undefined;
              const qtyNum = Number(row.quantityUsed || 0);
              const isOverStock =
                maxAllowed !== undefined && qtyNum > maxAllowed;

              return (
                <div
                  key={`pm-sp-${idx}`}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                >
                  <select
                    aria-label={`Spare part ${idx + 1}`}
                    value={row.partId != null ? String(row.partId) : ''}
                    onChange={(e) => handlePartSelect(idx, e.target.value)}
                    className="flex-1 min-w-[220px] h-8 px-2.5 bg-[#f8fafc] border border-[#cbd5e1] rounded-lg text-[11px] font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
                  >
                    <option value="">-- Select Spare Part --</option>
                    {(spareParts || []).map((part) => (
                      <option key={part.partId} value={String(part.partId)}>
                        {part.partName}
                        {part.partCode ? ` (${part.partCode})` : ''} — Stock:{' '}
                        {part.availableStock} {part.unit || part.uom || 'pcs'}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10.5px] font-bold text-[#64748b]">
                      Qty:
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={maxAllowed}
                      value={row.quantityUsed}
                      onChange={(e) => handleQtyChange(idx, e.target.value)}
                      aria-label={`Spare part ${idx + 1} quantity`}
                      className={`w-20 h-8 px-2 rounded-lg border text-center text-[11px] font-bold focus:outline-none ${
                        isOverStock
                          ? 'border-[#dc2626] bg-[#feeceb] text-[#b91c1c]'
                          : 'border-[#cbd5e1] bg-[#f8fafc] text-[#0f172a] focus:border-[#0c1bd6]'
                      }`}
                    />
                    <span className="text-[10.5px] font-semibold text-[#64748b] min-w-[28px]">
                      {row.unit || 'pcs'}
                    </span>
                  </div>

                  {isOverStock && (
                    <span className="text-[10px] font-bold text-[#dc2626] whitespace-nowrap">
                      Max {maxAllowed}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemoveRow(idx)}
                    title="Remove spare part"
                    aria-label={`Remove spare part ${idx + 1}`}
                    className="h-8 w-8 rounded-lg bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 print:hidden"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : displayNormalized.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {displayNormalized.map((sp, idx) => (
            <span
              key={`ro-sp-${sp.partId ?? sp.partCode ?? idx}`}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#f3f6fb] border border-[#d6deeb] text-[11px] font-semibold text-[#0f172a]"
            >
              <span>{sp.partName}</span>
              {sp.partCode && (
                <span className="text-[#64748b]">({sp.partCode})</span>
              )}
              <span className="font-extrabold text-[#0c1bd6]">
                × {sp.quantityUsed} {sp.unit}
              </span>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-[#64748b]">
          {isLockedFuture
            ? 'Locked — future-dated checksheet.'
            : '— (No spare parts used)'}
        </p>
      )}
    </div>
  );
};

export default PmSparePartsRow;
