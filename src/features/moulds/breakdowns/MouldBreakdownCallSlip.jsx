import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import sankoLogo from '../../../assets/images/login-logo.png';
import { MOULD_MINOR_THRESHOLD_MINUTES } from '../services/mouldBreakdownsApi';

/**
 * Pixel-accurate mirror of Maintenance BreakdownCallSlip (DO.NO- STD / TR / F07),
 * supporting all Moulds workflow stages in the exact same sheet:
 *   - mode="create"          (Stage 1: Report Breakdown)
 *   - mode="engineer_update" (Stage 2: Engineer Repair Update + Mould Spare Parts)
 *   - mode="prod_signoff"    (Stage 3: Prod Eng Sign-off + Start Mould Time)
 *   - mode="edit"            (Admin full administrative edit)
 *   - mode="view"            (Read-only / Print)
 */
const MouldBreakdownCallSlip = ({
  value = {},
  onChange,
  moulds = [],
  spareParts = [],
  mode = 'create',
  role = '',
  disabled = false,
}) => {
  const [mouldFilterText, setMouldFilterText] = useState('');

  const isCreate = mode === 'create';
  const isEngineerStep = mode === 'engineer_update';
  const isProdSignoffStep = mode === 'prod_signoff';
  const isEditMode = mode === 'edit';
  const isProductionEngineer =
    String(role || '').trim().toLowerCase() === 'production engineer';

  const editable = {
    mould: !disabled && (isCreate || isEditMode),
    date: !disabled && (isCreate || isEditMode),
    time: !disabled && (isCreate || isEditMode),
    problemDescription: !disabled && (isCreate || isEditMode),
    complainBy: !disabled && (isCreate || isEditMode),
    correctiveAction: !disabled && (isEngineerStep || isEditMode),
    rootCause: !disabled && (isEngineerStep || isEditMode),
    preventiveAction: !disabled && (isEngineerStep || isEditMode),
    handoverAt: !disabled && (isEngineerStep || isEditMode),
    spareParts: !disabled && isEngineerStep,
    startMouldTime: !disabled && isProdSignoffStep && isProductionEngineer,
    attendedBy: !disabled && (isEngineerStep || isEditMode),
    maintenanceInchargeSig: !disabled && (isEngineerStep || isEditMode),
    productionInchargeSig: !disabled && (isProdSignoffStep || isEditMode),
  };

  const filteredMoulds = useMemo(() => {
    const q = mouldFilterText.trim().toLowerCase();
    if (!q) return moulds;
    return moulds.filter(
      (m) =>
        String(m.partNo || '').toLowerCase().includes(q) ||
        String(m.mouldName || '').toLowerCase().includes(q) ||
        String(m.id).includes(q)
    );
  }, [moulds, mouldFilterText]);

  const handleFieldChange = (field, nextVal) => {
    if (typeof onChange !== 'function') return;
    onChange({
      ...value,
      [field]: nextVal,
    });
  };

  const getCellBg = (isFieldEditable) => {
    if (mode === 'view') return 'bg-white';
    return isFieldEditable
      ? 'bg-white focus-within:bg-[#ecfdf5]/45'
      : 'bg-[#f1f5f9]/70 print:bg-white';
  };

  const handoverRaw = String(value.handoverAt || '');
  const handoverDatePart = handoverRaw.includes('T')
    ? handoverRaw.split('T')[0]
    : '';
  const handoverTimePart = handoverRaw.includes('T')
    ? handoverRaw.split('T')[1].slice(0, 5)
    : '';

  const startMouldTimePart = String(value.startMouldTime || '').includes('T')
    ? String(value.startMouldTime).split('T')[1].slice(0, 5)
    : String(value.startMouldTime || '').slice(0, 5);

  const handleHandoverPartChange = (part, nextPartVal) => {
    if (part === 'date') {
      handleFieldChange(
        'handoverAt',
        nextPartVal ? `${nextPartVal}T${handoverTimePart || '00:00'}` : ''
      );
      return;
    }
    handleFieldChange(
      'handoverAt',
      handoverDatePart
        ? `${handoverDatePart}T${nextPartVal}`
        : `${value.breakdownDate || ''}T${nextPartVal}`
    );
  };

  // Live 45-minute Moulds downtime calculation preview for Stage 2
  const computedDowntimeMinutes = useMemo(() => {
    if (!handoverDatePart || !handoverTimePart) return null;
    const startIso =
      value.raisedAt ||
      (value.breakdownDate && value.breakdownTime
        ? `${value.breakdownDate}T${value.breakdownTime}:00`
        : null);
    if (!startIso) return null;
    const startMs = new Date(startIso).getTime();
    const endMs = new Date(`${handoverDatePart}T${handoverTimePart}:00`).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;
    return Math.max(0, Math.round((endMs - startMs) / 60000));
  }, [
    handoverDatePart,
    handoverTimePart,
    value.raisedAt,
    value.breakdownDate,
    value.breakdownTime,
  ]);

  const sparePartsRows = Array.isArray(value.sparePartsUsed)
    ? value.sparePartsUsed
    : [];

  return (
    <div
      data-mode={mode}
      className="w-full overflow-x-auto bg-white print:overflow-visible"
    >
      <div className="min-w-[840px] bg-white text-black border-2 border-black shadow-sm print:shadow-none">
        {/* 1. Header Section */}
        <div className="grid grid-cols-12 border-b border-black">
          <div className="col-span-2 border-r border-black p-2.5 flex items-center justify-center bg-white">
            <img
              src={sankoLogo}
              alt="Sanko Gosei Logo"
              className="max-h-14 w-auto object-contain"
            />
          </div>

          <div className="col-span-7 border-r border-black flex flex-col justify-center text-center">
            <div className="px-3 py-2 border-b border-black">
              <h2 className="text-sm sm:text-base font-extrabold tracking-wide uppercase text-black">
                SANKO GOSEI TECHNOLOGY (I) PVT.LTD.
              </h2>
            </div>
            <div className="px-3 py-2 bg-[#f8fafc] print:bg-white">
              <h3 className="text-sm sm:text-base font-black tracking-wider uppercase text-black">
                BREAKDOWN CALL SLIP
              </h3>
            </div>
          </div>

          <div className="col-span-3 flex flex-col justify-between text-[11px] font-bold text-black">
            <div className="px-2.5 py-1.5 border-b border-black flex items-center">
              <span>DO.NO- STD / TR / F07</span>
            </div>
            <div className="px-2.5 py-1.5 border-b border-black flex items-center">
              <span>ISSUE NO - 01</span>
            </div>
            <div className="px-2.5 py-1.5 flex items-center">
              <span>ISSUE DATE - 01-07-2017</span>
            </div>
          </div>
        </div>

        {/* 2. Mould Identifier Row (Single horizontal bar, bound strictly to mould_id) */}
        <div
          className={`flex flex-col sm:flex-row sm:items-center border-b border-black ${getCellBg(editable.mould)}`}
        >
          <label
            htmlFor="mould-callslip-select"
            className="px-3 py-2.5 text-xs font-extrabold uppercase tracking-wide text-black sm:border-r border-black shrink-0 bg-[#f8fafc] print:bg-white"
          >
            MOULD NAME / NO :
          </label>
          <div className="flex-1 px-2.5 py-1.5 flex flex-wrap items-center gap-2">
            {editable.mould ? (
              <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={mouldFilterText}
                  onChange={(e) => setMouldFilterText(e.target.value)}
                  placeholder="Filter by Part No / Mould Name..."
                  aria-label="Filter Moulds"
                  className="md:col-span-4 h-8 px-2.5 bg-[#f8fafc] border border-[#cbd5e1] rounded-lg text-xs font-medium text-black focus:outline-none focus:border-[#059669]"
                />
                <select
                  id="mould-callslip-select"
                  required
                  value={value.mouldId || ''}
                  onChange={(e) => handleFieldChange('mouldId', e.target.value)}
                  aria-label="Mould Name / No"
                  className="md:col-span-8 h-8 px-2.5 bg-[#f8fafc] border border-[#cbd5e1] rounded-lg text-xs font-bold text-black focus:outline-none focus:border-[#059669] cursor-pointer"
                >
                  <option value="">
                    Select Mould ({filteredMoulds.length} available)
                  </option>
                  {filteredMoulds.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.partNo} — {m.mouldName} (#{m.id})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <input
                type="text"
                disabled
                value={
                  value.mouldLabel ||
                  (value.partNo || value.mouldName
                    ? `${value.partNo || ''} — ${value.mouldName || ''}`
                    : value.mouldId
                      ? `Mould #${value.mouldId}`
                      : '')
                }
                className="flex-1 h-8 px-2 bg-transparent text-xs font-bold text-black disabled:text-black disabled:cursor-not-allowed"
              />
            )}

            {value.breakdownCode && (
              <span className="shrink-0 px-2 py-0.5 border border-black text-[10px] font-extrabold uppercase tracking-wider bg-[#f8fafc] print:bg-white">
                {value.breakdownCode}
              </span>
            )}
          </div>
        </div>

        {/* 3. Main Table Grid (6 Columns — exact Maintenance order & widths) */}
        <table className="w-full border-collapse table-fixed border-b border-black text-xs text-black">
          <thead>
            <tr className="bg-[#f8fafc] print:bg-white border-b border-black text-[11px] font-extrabold uppercase tracking-wide text-center">
              <th className="w-[11%] py-2.5 px-2 border-r border-black">
                DATE
              </th>
              <th className="w-[9%] py-2.5 px-2 border-r border-black">
                TIME
              </th>
              <th className="w-[20%] py-2.5 px-2 border-r border-black">
                PROBLEM DESCRIPTION
              </th>
              <th className="w-[24%] py-2.5 px-2 border-r border-black">
                CORRECTIVE ACTION / ROOT CAUSE
              </th>
              <th className="w-[17%] py-2.5 px-2 border-r border-black">
                PREVENTIVE ACTION
              </th>
              <th className="w-[19%] py-2.5 px-2">HAND OVER DATE / TIME</th>
            </tr>
          </thead>
          <tbody>
            <tr className="align-top">
              {/* DATE */}
              <td
                className={`p-2 border-r border-black h-44 ${getCellBg(editable.date)}`}
              >
                <input
                  type="date"
                  required={editable.date}
                  disabled={!editable.date}
                  value={value.breakdownDate || ''}
                  onChange={(e) =>
                    handleFieldChange('breakdownDate', e.target.value)
                  }
                  className="w-full px-1 py-1 bg-transparent text-xs font-bold text-black focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                />
              </td>

              {/* TIME */}
              <td
                className={`p-2 border-r border-black h-44 ${getCellBg(editable.time)}`}
              >
                <input
                  type="time"
                  required={editable.time}
                  disabled={!editable.time}
                  value={value.breakdownTime || ''}
                  onChange={(e) =>
                    handleFieldChange('breakdownTime', e.target.value)
                  }
                  className="w-full px-1 py-1 bg-transparent text-xs font-bold text-black focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                />
              </td>

              {/* PROBLEM DESCRIPTION */}
              <td
                className={`p-2 border-r border-black h-44 ${getCellBg(editable.problemDescription)}`}
              >
                <textarea
                  required={editable.problemDescription}
                  disabled={!editable.problemDescription}
                  rows={7}
                  value={value.problemDescription || ''}
                  onChange={(e) =>
                    handleFieldChange('problemDescription', e.target.value)
                  }
                  placeholder={
                    editable.problemDescription
                      ? 'Describe mould breakdown issue, alarm, or symptom...'
                      : ''
                  }
                  className="w-full h-full min-h-[148px] p-1.5 bg-transparent text-xs leading-relaxed text-black placeholder-[#94a3b8] resize-none focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                />
              </td>

              {/* CORRECTIVE ACTION / ROOT CAUSE */}
              <td
                className={`p-2 border-r border-black h-44 ${getCellBg(editable.correctiveAction || editable.rootCause)}`}
              >
                <div className="space-y-2.5">
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wide text-[#334155] mb-0.5">
                      CORRECTIVE ACTION
                    </div>
                    <textarea
                      rows={3}
                      required={isEngineerStep}
                      disabled={!editable.correctiveAction}
                      value={value.correctiveAction || ''}
                      onChange={(e) =>
                        handleFieldChange('correctiveAction', e.target.value)
                      }
                      placeholder={
                        editable.correctiveAction
                          ? 'Enter corrective action...'
                          : 'Filled by Engineer'
                      }
                      className="w-full p-1 bg-transparent text-xs leading-snug text-black placeholder-[#94a3b8] resize-none focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wide text-[#334155] mb-0.5">
                      ROOT CAUSE
                    </div>
                    <textarea
                      rows={2}
                      disabled={!editable.rootCause}
                      value={value.rootCause || ''}
                      onChange={(e) =>
                        handleFieldChange('rootCause', e.target.value)
                      }
                      placeholder={
                        editable.rootCause
                          ? 'Enter root cause...'
                          : 'Filled by Engineer'
                      }
                      className="w-full p-1 bg-transparent text-xs leading-snug text-black placeholder-[#94a3b8] resize-none focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              </td>

              {/* PREVENTIVE ACTION */}
              <td
                className={`p-2 border-r border-black h-44 ${getCellBg(editable.preventiveAction)}`}
              >
                <textarea
                  rows={7}
                  disabled={!editable.preventiveAction}
                  value={value.preventiveAction || ''}
                  onChange={(e) =>
                    handleFieldChange('preventiveAction', e.target.value)
                  }
                  placeholder={
                    editable.preventiveAction
                      ? 'Enter preventive action...'
                      : 'Filled by Engineer'
                  }
                  className="w-full h-full min-h-[148px] p-1 bg-transparent text-xs leading-relaxed text-black placeholder-[#94a3b8] resize-none focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                />
              </td>

              {/* HAND OVER DATE / TIME (DATE + TIME + START MOULD TIME) */}
              <td
                className={`p-2 h-44 ${getCellBg(editable.handoverAt || editable.startMouldTime)}`}
              >
                <div className="space-y-2">
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wide text-[#334155]">
                      DATE
                    </div>
                    <input
                      type="date"
                      required={isEngineerStep}
                      disabled={!editable.handoverAt}
                      value={handoverDatePart}
                      onChange={(e) =>
                        handleHandoverPartChange('date', e.target.value)
                      }
                      className="w-full px-1 py-0.5 bg-transparent text-xs font-bold text-black focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wide text-[#334155]">
                      TIME
                    </div>
                    <input
                      type="time"
                      required={isEngineerStep}
                      disabled={!editable.handoverAt}
                      value={handoverTimePart}
                      onChange={(e) =>
                        handleHandoverPartChange('time', e.target.value)
                      }
                      className="w-full px-1 py-0.5 bg-transparent text-xs font-bold text-black focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                    {!editable.handoverAt && !handoverTimePart && (
                      <div className="text-[10px] text-[#94a3b8] px-1">
                        Filled by Engineer
                      </div>
                    )}
                    {isEngineerStep && computedDowntimeMinutes !== null && (
                      <div
                        className={`mt-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                          computedDowntimeMinutes >
                          MOULD_MINOR_THRESHOLD_MINUTES
                            ? 'bg-[#fee2e2] text-[#b91c1c]'
                            : 'bg-[#ecfdf5] text-[#047857]'
                        }`}
                      >
                        {computedDowntimeMinutes} min (
                        {computedDowntimeMinutes > MOULD_MINOR_THRESHOLD_MINUTES
                          ? `Major > ${MOULD_MINOR_THRESHOLD_MINUTES}m`
                          : `Minor <= ${MOULD_MINOR_THRESHOLD_MINUTES}m`}
                        )
                      </div>
                    )}
                  </div>
                  <div className="pt-1 border-t border-[#e2e8f0]">
                    <div className="text-[10px] font-extrabold uppercase tracking-wide text-[#334155]">
                      START MOULD TIME
                    </div>
                    <input
                      type="time"
                      required={editable.startMouldTime}
                      disabled={!editable.startMouldTime}
                      value={startMouldTimePart}
                      onChange={(e) =>
                        handleFieldChange('startMouldTime', e.target.value)
                      }
                      className="w-full px-1 py-0.5 bg-transparent text-xs font-bold text-black focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                    {!editable.startMouldTime && !startMouldTimePart && (
                      <div className="text-[10px] text-[#94a3b8] px-1">
                        Prod. Engineer (Sign-off)
                      </div>
                    )}
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* 4. Spare Parts Used Row (Editable live picker in Stage 2, summary otherwise) */}
        <div
          className={`flex flex-col sm:flex-row sm:items-start border-b border-black text-xs ${getCellBg(editable.spareParts)}`}
        >
          <div className="px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-black sm:border-r border-black shrink-0 sm:w-[22%] bg-[#f8fafc] print:bg-white self-stretch flex items-center">
            SPARE PARTS USED :
          </div>
          <div className="flex-1 px-3 py-2">
            {editable.spareParts ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#475569]">
                    Select Mould Spare Parts consumed during repair (auto-deducts
                    stock):
                  </span>
                  <button
                    type="button"
                    disabled={spareParts.length === 0}
                    onClick={() =>
                      handleFieldChange('sparePartsUsed', [
                        ...sparePartsRows,
                        { part_id: '', quantity_used: '1' },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ecfdf5] hover:bg-[#d1fae5] disabled:opacity-50 text-[#059669] text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Part</span>
                  </button>
                </div>

                {sparePartsRows.length === 0 ? (
                  <p className="text-[11px] text-[#64748b] italic">
                    {spareParts.length === 0
                      ? 'No mould spare parts registered in inventory.'
                      : 'No spare parts added (optional).'}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {sparePartsRows.map((row, idx) => (
                      <div
                        key={`slip-sp-${idx}`}
                        className="flex items-center gap-2"
                      >
                        <select
                          value={row.part_id}
                          onChange={(e) =>
                            handleFieldChange(
                              'sparePartsUsed',
                              sparePartsRows.map((r, i) =>
                                i === idx
                                  ? { ...r, part_id: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="flex-1 h-8 px-2 rounded-lg border border-[#cbd5e1] bg-white text-xs font-semibold"
                        >
                          <option value="">Select Mould Spare Part...</option>
                          {spareParts.map((sp) => (
                            <option key={sp.part_id} value={sp.part_id}>
                              {sp.partCode} — {sp.partName} (Avail:{' '}
                              {sp.availableStock})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="1"
                          value={row.quantity_used}
                          onChange={(e) =>
                            handleFieldChange(
                              'sparePartsUsed',
                              sparePartsRows.map((r, i) =>
                                i === idx
                                  ? { ...r, quantity_used: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="w-20 h-8 px-2 rounded-lg border border-[#cbd5e1] bg-white text-xs font-bold text-center"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleFieldChange(
                              'sparePartsUsed',
                              sparePartsRows.filter((_, i) => i !== idx)
                            )
                          }
                          className="h-8 px-2 rounded-lg border border-[#fecaca] text-[#b91c1c] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <span className="text-xs text-[#334155] font-medium">
                {value.sparePartsSummary
                  ? value.sparePartsSummary
                  : isCreate
                    ? 'Filled by Engineer during repair update'
                    : 'None'}
              </span>
            )}
          </div>
        </div>

        {/* 5. Signatures Row (4 Columns — Exact Maintenance Order) */}
        <div className="grid grid-cols-4 text-xs">
          {/* COMPLAIN BY */}
          <div
            className={`border-r border-black flex flex-col ${getCellBg(editable.complainBy)}`}
          >
            <div className="px-2.5 py-1.5 border-b border-black bg-[#f8fafc] print:bg-white text-[11px] font-extrabold uppercase text-center">
              COMPLAIN BY
            </div>
            <div className="p-2 min-h-[54px] flex items-end">
              <input
                type="text"
                required={editable.complainBy}
                disabled={!editable.complainBy}
                value={value.complainBy || ''}
                onChange={(e) =>
                  handleFieldChange('complainBy', e.target.value)
                }
                placeholder={editable.complainBy ? 'Name / Sign' : '—'}
                className="w-full px-1.5 py-1 bg-transparent text-xs font-semibold text-center text-black placeholder-[#94a3b8] focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* ATTENDED BY */}
          <div
            className={`border-r border-black flex flex-col ${getCellBg(editable.attendedBy)}`}
          >
            <div className="px-2.5 py-1.5 border-b border-black bg-[#f8fafc] print:bg-white text-[11px] font-extrabold uppercase text-center">
              ATTENDED BY
            </div>
            <div className="p-2 min-h-[54px] flex items-end">
              <input
                type="text"
                required={isEngineerStep}
                disabled={!editable.attendedBy}
                value={value.attendedBy || ''}
                onChange={(e) =>
                  handleFieldChange('attendedBy', e.target.value)
                }
                placeholder={
                  editable.attendedBy
                    ? 'Enter Engineer Name'
                    : isCreate
                      ? 'Filled by Engineer'
                      : '—'
                }
                className="w-full px-1.5 py-1 bg-transparent text-xs font-semibold text-center text-black placeholder-[#94a3b8] focus:outline-none disabled:text-[#64748b] disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* PRODUCTION INCHARGE SIG */}
          <div
            className={`border-r border-black flex flex-col ${getCellBg(editable.productionInchargeSig)}`}
          >
            <div className="px-2.5 py-1.5 border-b border-black bg-[#f8fafc] print:bg-white text-[11px] font-extrabold uppercase text-center">
              PRODUCTION INCHARGE SIG
            </div>
            <div className="p-2 min-h-[54px] flex items-end">
              <input
                type="text"
                required={isProdSignoffStep}
                disabled={!editable.productionInchargeSig}
                value={value.productionInchargeSig || ''}
                onChange={(e) =>
                  handleFieldChange('productionInchargeSig', e.target.value)
                }
                placeholder={
                  editable.productionInchargeSig
                    ? 'Enter Production Sign'
                    : 'Locked (Prod Sign-off)'
                }
                className="w-full px-1.5 py-1 bg-transparent text-xs font-semibold text-center text-black placeholder-[#94a3b8] focus:outline-none disabled:text-[#64748b] disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* MAINTENANCE INCHARGE SIG */}
          <div
            className={`flex flex-col ${getCellBg(editable.maintenanceInchargeSig)}`}
          >
            <div className="px-2.5 py-1.5 border-b border-black bg-[#f8fafc] print:bg-white text-[11px] font-extrabold uppercase text-center">
              MAINTENANCE INCHARGE SIG
            </div>
            <div className="p-2 min-h-[54px] flex items-end">
              <input
                type="text"
                required={isEngineerStep}
                disabled={!editable.maintenanceInchargeSig}
                value={value.maintenanceInchargeSig || ''}
                onChange={(e) =>
                  handleFieldChange('maintenanceInchargeSig', e.target.value)
                }
                placeholder={
                  editable.maintenanceInchargeSig
                    ? 'Enter Maintenance Sign'
                    : 'Locked (Engineer Step)'
                }
                className="w-full px-1.5 py-1 bg-transparent text-xs font-semibold text-center text-black placeholder-[#94a3b8] focus:outline-none disabled:text-[#64748b] disabled:cursor-not-allowed"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MouldBreakdownCallSlip;
