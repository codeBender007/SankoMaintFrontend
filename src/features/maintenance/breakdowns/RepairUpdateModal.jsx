import { useState } from 'react';
import { Wrench, Plus, Trash2, AlertCircle } from 'lucide-react';
import Modal from '../../../components/common/Modal';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

const toDateTimeLocal = (val) => {
  if (!val) return '';
  const str = String(val).trim().replace(' ', 'T');
  return str.slice(0, 16);
};

const RepairUpdateModal = ({
  isOpen,
  onClose,
  breakdown,
  defaultTechnicianName = '',
  spareParts = [],
  onSubmitRepair,
}) => {
  const existing = breakdown?.repairUpdate || null;

  const [technicianName, setTechnicianName] = useState(
    () => existing?.technicianName || defaultTechnicianName
  );
  const [issue, setIssue] = useState(() => existing?.issue || '');
  const [correctiveAction, setCorrectiveAction] = useState(
    () => existing?.correctiveAction || ''
  );
  const [startTime, setStartTime] = useState(() =>
    toDateTimeLocal(existing?.startTime || breakdown?.breakdownStartTime)
  );
  const [completedTime, setCompletedTime] = useState(() =>
    toDateTimeLocal(
      existing?.completedTime || breakdown?.actualRepairCompletionTime
    )
  );
  const [spareRows, setSpareRows] = useState(() =>
    Array.isArray(existing?.sparePartsUsed) && existing.sparePartsUsed.length > 0
      ? existing.sparePartsUsed.map((s) => ({
          partCode: s.partCode || '',
          quantityUsed: String(s.quantityUsed ?? ''),
        }))
      : []
  );
  const [error, setError] = useState('');

  const handleAddSpareRow = () => {
    const firstAvailable = spareParts.find((p) => Number(p.availableStock) > 0);
    setSpareRows((prev) => [
      ...prev,
      {
        partCode: firstAvailable?.partCode || spareParts[0]?.partCode || '',
        quantityUsed: '1',
      },
    ]);
  };

  const handleRemoveSpareRow = (index) => {
    setSpareRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSpareRowChange = (index, field, value) => {
    setSpareRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!technicianName.trim()) {
      setError('Technician Name is required.');
      return;
    }
    if (!issue.trim()) {
      setError('Issue / Problem Found is required.');
      return;
    }
    if (!correctiveAction.trim()) {
      setError('Corrective Action Taken is required.');
      return;
    }
    if (!startTime || !completedTime) {
      setError('Both Repair Start Time and Repair Completed Time are required.');
      return;
    }
    if (new Date(completedTime).getTime() < new Date(startTime).getTime()) {
      setError('Repair Completed Time cannot be earlier than Repair Start Time.');
      return;
    }

    // Validate spare parts quantities against available stock
    const totalsByPart = {};
    const normalizedSpares = [];
    for (const row of spareRows) {
      if (!row.partCode) continue;
      const qty = Number(row.quantityUsed);
      if (!Number.isFinite(qty) || qty <= 0) {
        setError('Spare part quantity must be greater than 0.');
        return;
      }
      totalsByPart[row.partCode] = (totalsByPart[row.partCode] || 0) + qty;
      const partMeta = spareParts.find((p) => p.partCode === row.partCode);
      if (partMeta && totalsByPart[row.partCode] > Number(partMeta.availableStock || 0)) {
        setError(
          `Quantity for ${partMeta.partCode} (${partMeta.description}) exceeds available stock (${partMeta.availableStock}).`
        );
        return;
      }
      normalizedSpares.push({
        partCode: row.partCode,
        description: partMeta?.description || row.partCode,
        unit: partMeta?.unit || '',
        quantityUsed: qty,
      });
    }

    onSubmitRepair({
      technicianName: technicianName.trim(),
      issue: issue.trim(),
      correctiveAction: correctiveAction.trim(),
      startTime,
      completedTime,
      sparePartsUsed: normalizedSpares,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Technician Repair Update"
      subtitle={
        breakdown
          ? `${breakdown.breakdownId} — ${breakdown.machineId} (${breakdown.machineName})`
          : ''
      }
      maxWidth="max-w-2xl"
      scrollable
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs overflow-y-auto">
        {error && (
          <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block font-bold text-[#334155] mb-1.5">
            Technician Name *
          </label>
          <input
            type="text"
            required
            value={technicianName}
            onChange={(e) => setTechnicianName(e.target.value)}
            placeholder="Enter technician name"
            className={inputCls}
          />
        </div>

        <div>
          <label className="block font-bold text-[#334155] mb-1.5">
            Issue / Problem Found *
          </label>
          <textarea
            rows={2}
            required
            value={issue}
            onChange={(e) => setIssue(e.target.value)}
            placeholder="Describe the root symptom or fault observed during inspection..."
            className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
          />
        </div>

        <div>
          <label className="block font-bold text-[#334155] mb-1.5">
            Corrective Action Taken *
          </label>
          <textarea
            rows={2}
            required
            value={correctiveAction}
            onChange={(e) => setCorrectiveAction(e.target.value)}
            placeholder="Describe the repair steps, replacements, or adjustments performed..."
            className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Repair Start Time *
            </label>
            <input
              type="datetime-local"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Repair Completed Time *
            </label>
            <input
              type="datetime-local"
              required
              value={completedTime}
              onChange={(e) => setCompletedTime(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        {/* Optional Spare Parts Used */}
        <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7] space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-extrabold text-[#0f172a]">
                Spare Parts Used (Optional)
              </p>
              <p className="text-[11px] text-[#64748b]">
                Used quantities will be deducted from Inventory stock.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddSpareRow}
              disabled={spareParts.length === 0}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Spare Part</span>
            </button>
          </div>

          {spareRows.length === 0 ? (
            <p className="text-[11px] text-[#64748b] italic">
              No spare parts added. Click &ldquo;Add Spare Part&rdquo; if parts were consumed.
            </p>
          ) : (
            <div className="space-y-2">
              {spareRows.map((row, idx) => {
                const selectedPart = spareParts.find(
                  (p) => p.partCode === row.partCode
                );
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center"
                  >
                    <div className="col-span-7">
                      <select
                        value={row.partCode}
                        onChange={(e) =>
                          handleSpareRowChange(idx, 'partCode', e.target.value)
                        }
                        className="w-full h-9 px-2.5 bg-white border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
                      >
                        {spareParts.map((part) => (
                          <option key={part.partCode} value={part.partCode}>
                            {part.partCode} — {part.description} (Stock:{' '}
                            {part.availableStock} {part.unit || ''})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-3">
                      <input
                        type="number"
                        min="1"
                        max={selectedPart?.availableStock || undefined}
                        value={row.quantityUsed}
                        onChange={(e) =>
                          handleSpareRowChange(
                            idx,
                            'quantityUsed',
                            e.target.value
                          )
                        }
                        placeholder="Qty"
                        className="w-full h-9 px-2.5 bg-white border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
                      />
                    </div>
                    <div className="col-span-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveSpareRow(idx)}
                        aria-label="Remove spare part"
                        className="p-2 rounded-lg text-[#b91c1c] hover:bg-[#feeceb] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Save Repair Update</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default RepairUpdateModal;
