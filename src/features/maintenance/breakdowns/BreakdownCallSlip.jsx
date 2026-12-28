import { Plus, Trash2 } from 'lucide-react';
import sankoLogo from '../../../assets/images/login-logo.png';
import {
  useMachineCascadeFilters,
  getMachineSrNo,
} from '../machines/useMachineCascadeFilters';

const splitDateTimeLocal = (val) => {
  if (!val) return { datePart: '', timePart: '' };
  const normalized = String(val).trim().replace(' ', 'T');
  const [rawDate = '', rawTime = ''] = normalized.split('T');
  return {
    datePart: rawDate.slice(0, 10),
    timePart: rawTime.slice(0, 5),
  };
};

const extractTimePart = (val) => {
  if (!val) return '';
  const text = String(val).trim();
  if (/^\d{2}:\d{2}/.test(text)) return text.slice(0, 5);
  const { timePart } = splitDateTimeLocal(text);
  return timePart;
};

const resolveEditableMap = (mode = 'create', role = '', fieldLocks = {}) => {
  const isProductionEngineer =
    String(role || '').trim().toLowerCase() === 'production engineer';

  if (mode === 'view') {
    return {
      machine: false,
      date: false,
      time: false,
      problemDescription: false,
      correctiveAction: false,
      rootCause: false,
      preventiveAction: false,
      handoverDateTime: false,
      startMachineTime: false,
      spareParts: false,
      complainBy: false,
      attendedBy: false,
      productionInchargeSig: false,
      maintenanceInchargeSig: false,
      ...fieldLocks,
    };
  }

  // Step 1: Production Engineer / Admin creates Breakdown Call Slip
  if (mode === 'create') {
    return {
      machine: true,
      date: true,
      time: true,
      problemDescription: true,
      complainBy: true,
      attendedBy: false,
      correctiveAction: false,
      rootCause: false,
      preventiveAction: false,
      handoverDateTime: false,
      startMachineTime: false,
      spareParts: false,
      productionInchargeSig: false,
      maintenanceInchargeSig: false,
      ...fieldLocks,
    };
  }

  // Step 2: Engineer fills Attended By, Corrective Action, Root Cause, Preventive Action, Spare Parts, Handover Date/Time & Maintenance Incharge Sig
  if (mode === 'engineer_update') {
    return {
      machine: false,
      date: false,
      time: false,
      problemDescription: false,
      complainBy: false,
      attendedBy: true,
      correctiveAction: true,
      rootCause: true,
      preventiveAction: true,
      handoverDateTime: true,
      startMachineTime: false,
      spareParts: true,
      maintenanceInchargeSig: true,
      productionInchargeSig: false,
      ...fieldLocks,
    };
  }

  // Step 3: Production Engineer (or Admin) signs off Production Incharge Sig; Start Machine Time is strictly Production Engineer only
  if (mode === 'prod_signoff') {
    return {
      machine: false,
      date: false,
      time: false,
      problemDescription: false,
      complainBy: false,
      attendedBy: false,
      correctiveAction: false,
      rootCause: false,
      preventiveAction: false,
      handoverDateTime: false,
      startMachineTime: isProductionEngineer,
      spareParts: false,
      maintenanceInchargeSig: false,
      productionInchargeSig: true,
      ...fieldLocks,
    };
  }

  // Admin 'edit' mode allows full administrative editing (Start Machine Time remains Production Engineer final sign-off only)
  return {
    machine: true,
    date: true,
    time: true,
    problemDescription: true,
    correctiveAction: true,
    rootCause: true,
    preventiveAction: true,
    handoverDateTime: true,
    startMachineTime: false,
    spareParts: true,
    complainBy: true,
    attendedBy: true,
    productionInchargeSig: true,
    maintenanceInchargeSig: true,
    ...fieldLocks,
  };
};

const getCellBg = (isEditable, mode) => {
  if (mode === 'view') return 'bg-white';
  return isEditable
    ? 'bg-white focus-within:bg-[#eef4ff]/45'
    : 'bg-[#f1f5f9]/70 print:bg-white';
};

const BreakdownCallSlip = ({
  value = {},
  onChange,
  machines = [],
  engineerOptions = [],
  spareParts = [],
  mode = 'create',
  role = '',
  fieldLocks,
}) => {
  const editable = resolveEditableMap(mode, role, fieldLocks);
  const isEngineerStep = mode === 'engineer_update';
  const isProdSignoffStep = mode === 'prod_signoff';

  const initialMatchedMachine = value.machineId
    ? machines.find((m) => String(m.id) === String(value.machineId)) || null
    : null;

  const {
    filter1MainMachine,
    setFilter1MainMachine,
    filter2MachineId,
    setFilter2MachineId,
    filter3SubMachineId,
    setFilter3SubMachineId,
    mainGroupFilterOptions,
    machinesForFilter1,
    matchingAuxiliaryMachines,
    selectedFilter2Machine,
    isImmSelected,
    isFilter1Loading,
    isSubLoading,
  } = useMachineCascadeFilters({
    initialMainMachine:
      initialMatchedMachine?.equipmentType ||
      initialMatchedMachine?.MainMachine ||
      '',
    initialMachineId: value.machineId ? String(value.machineId) : '',
    enabled: editable.machine,
  });

  const handleFieldChange = (field, nextVal) => {
    if (typeof onChange !== 'function') return;
    onChange({
      ...value,
      [field]: nextVal,
    });
  };

  const handleFilter1Change = (nextMainMachine) => {
    setFilter1MainMachine(nextMainMachine);
    setFilter2MachineId('');
    setFilter3SubMachineId('');
    if (typeof onChange !== 'function') return;
    onChange({
      ...value,
      machineId: '',
      machineName: '',
      machineNameNo: '',
      subMachineId: null,
      auxiliaryMachineName: '',
    });
  };

  const handleFilter2Change = (selectedMachineId) => {
    setFilter2MachineId(selectedMachineId);
    setFilter3SubMachineId('');
    if (typeof onChange !== 'function') return;
    const matched =
      machinesForFilter1.find((m) => String(m.id) === String(selectedMachineId)) ||
      machines.find((m) => String(m.id) === String(selectedMachineId)) ||
      null;
    if (matched) {
      const srNo = getMachineSrNo(matched);
      const srSuffix = srNo ? ` (SR No: ${srNo})` : '';
      onChange({
        ...value,
        machineId: matched.id,
        machineName: matched.name,
        machineNameNo: `${matched.id} — ${matched.name}${srSuffix}`,
        subMachineId: null,
        auxiliaryMachineName: '',
      });
    } else {
      onChange({
        ...value,
        machineId: selectedMachineId,
        machineName: '',
        machineNameNo: selectedMachineId,
        subMachineId: null,
        auxiliaryMachineName: '',
      });
    }
  };

  const handleFilter3Change = (selectedAuxKey) => {
    setFilter3SubMachineId(selectedAuxKey);
    if (typeof onChange !== 'function' || !selectedFilter2Machine) return;
    const primarySrNo = getMachineSrNo(selectedFilter2Machine);
    const primarySrSuffix = primarySrNo ? ` (SR No: ${primarySrNo})` : '';
    const matchedAux =
      matchingAuxiliaryMachines.find((a) => a.filterKey === selectedAuxKey) ||
      null;

    if (matchedAux) {
      onChange({
        ...value,
        machineId: selectedFilter2Machine.id,
        machineName: selectedFilter2Machine.name,
        machineNameNo: `${selectedFilter2Machine.id} — ${selectedFilter2Machine.name}${primarySrSuffix} / ${matchedAux.name}`,
        subMachineId: matchedAux.isSubMachine
          ? (matchedAux.subMachineId ?? matchedAux.id)
          : null,
        auxiliaryMachineName: matchedAux.name || '',
      });
    } else {
      onChange({
        ...value,
        machineId: selectedFilter2Machine.id,
        machineName: selectedFilter2Machine.name,
        machineNameNo: `${selectedFilter2Machine.id} — ${selectedFilter2Machine.name}${primarySrSuffix}`,
        subMachineId: null,
        auxiliaryMachineName: '',
      });
    }
  };

  const datalistId = `call-slip-engineers-${value.id || 'new'}`;
  const { datePart: handoverDatePart, timePart: handoverTimePart } =
    splitDateTimeLocal(value.handoverDateTime);

  const sparePartRows =
    Array.isArray(value.sparePartsUsed) && value.sparePartsUsed.length > 0
      ? value.sparePartsUsed
      : [{ partCode: '', partName: '', unit: '', quantityUsed: '' }];

  const handleSpareRowChange = (index, field, nextVal) => {
    if (typeof onChange !== 'function') return;
    const nextRows = sparePartRows.map((row, idx) => {
      if (idx !== index) return row;
      if (field === 'partCode') {
        const matchedPart = spareParts.find((p) => p.partCode === nextVal);
        return {
          ...row,
          partCode: nextVal,
          partName: matchedPart?.description || '',
          unit: matchedPart?.unit || 'pcs',
          quantityUsed: nextVal ? row.quantityUsed || '1' : '',
        };
      }
      return {
        ...row,
        [field]: nextVal,
      };
    });
    handleFieldChange('sparePartsUsed', nextRows);
  };

  const handleAddSpareRow = () => {
    if (typeof onChange !== 'function') return;
    handleFieldChange('sparePartsUsed', [
      ...sparePartRows,
      { partCode: '', partName: '', unit: '', quantityUsed: '' },
    ]);
  };

  const handleRemoveSpareRow = (index) => {
    if (typeof onChange !== 'function') return;
    if (sparePartRows.length <= 1) {
      handleFieldChange('sparePartsUsed', [
        { partCode: '', partName: '', unit: '', quantityUsed: '' },
      ]);
      return;
    }
    handleFieldChange(
      'sparePartsUsed',
      sparePartRows.filter((_, idx) => idx !== index)
    );
  };

  const handleHandoverPartChange = (part, nextPartVal) => {
    if (part === 'date') {
      if (!nextPartVal) {
        handleFieldChange(
          'handoverDateTime',
          handoverTimePart ? `T${handoverTimePart}` : ''
        );
        return;
      }
      handleFieldChange(
        'handoverDateTime',
        handoverTimePart ? `${nextPartVal}T${handoverTimePart}` : `${nextPartVal}T`
      );
      return;
    }

    if (!nextPartVal) {
      handleFieldChange(
        'handoverDateTime',
        handoverDatePart ? `${handoverDatePart}T` : ''
      );
      return;
    }
    handleFieldChange(
      'handoverDateTime',
      handoverDatePart ? `${handoverDatePart}T${nextPartVal}` : `T${nextPartVal}`
    );
  };

  return (
    <div
      data-mode={mode}
      data-role={role}
      className="w-full overflow-x-auto bg-white print:overflow-visible"
    >
      <div className="min-w-[840px] bg-white text-black border-2 border-black shadow-sm print:shadow-none">
        {/* 1. Header Section */}
        <div className="grid grid-cols-12 border-b border-black">
          {/* Left: Company Logo */}
          <div className="col-span-2 border-r border-black p-2.5 flex items-center justify-center bg-white">
            <img
              src={sankoLogo}
              alt="Sanko Gosei Logo"
              className="max-h-14 w-auto object-contain"
            />
          </div>

          {/* Center: Company Name & Form Title */}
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

          {/* Right: Document Metadata Box */}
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

        {/* 2. Machine Identifier Row */}
        <div
          className={`flex flex-col sm:flex-row sm:items-center border-b border-black ${getCellBg(
            editable.machine,
            mode
          )}`}
        >
          <label className="px-3 py-2.5 text-xs font-extrabold uppercase tracking-wide text-black sm:border-r border-black shrink-0 bg-[#f8fafc] print:bg-white">
            MACHINE NAME OR MOULD NAME / No :
          </label>
          <div className="flex-1 px-2.5 py-1.5 flex flex-wrap items-center gap-2">
            {editable.machine ? (
              mainGroupFilterOptions.length > 0 || machines.length > 0 ? (
                <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-2">
                  {/* 1st Filter: Select Main Machine */}
                  <select
                    required
                    value={filter1MainMachine}
                    onChange={(e) => handleFilter1Change(e.target.value)}
                    aria-label="Main Machine"
                    className="h-8 px-2.5 bg-[#f8fafc] border border-[#cbd5e1] rounded-lg text-xs font-bold text-black focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
                  >
                    <option value="">Select Main Machine</option>
                    {mainGroupFilterOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  {/* 2nd Filter: Machine in Selected Main Machine Group */}
                  <select
                    required
                    value={filter2MachineId}
                    onChange={(e) => handleFilter2Change(e.target.value)}
                    disabled={!filter1MainMachine || isFilter1Loading}
                    aria-label="Machine"
                    className="h-8 px-2.5 bg-[#f8fafc] border border-[#cbd5e1] rounded-lg text-xs font-bold text-black focus:outline-none focus:border-[#0c1bd6] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {!filter1MainMachine ? (
                      <option value="">Select Main Machine First</option>
                    ) : isFilter1Loading ? (
                      <option value="">Loading machines...</option>
                    ) : (
                      <>
                        <option value="">
                          {isImmSelected
                            ? `Select Injection Moulding Machine (${machinesForFilter1.length})`
                            : `Select Machine (${machinesForFilter1.length})`}
                        </option>
                        {machinesForFilter1.map((machine) => {
                          const srNo = getMachineSrNo(machine);
                          return (
                            <option key={machine.id} value={String(machine.id)}>
                              {machine.name}
                              {srNo ? ` (SR No: ${srNo})` : ''}
                            </option>
                          );
                        })}
                      </>
                    )}
                  </select>

                  {/* 3rd Filter: Auxiliary Machine matching SR No (Injection Moulding only) */}
                  <select
                    value={filter3SubMachineId}
                    onChange={(e) => handleFilter3Change(e.target.value)}
                    disabled={
                      !isImmSelected ||
                      !selectedFilter2Machine ||
                      isSubLoading ||
                      matchingAuxiliaryMachines.length === 0
                    }
                    aria-label="Auxiliary Machine"
                    className="h-8 px-2.5 bg-[#f8fafc] border border-[#cbd5e1] rounded-lg text-xs font-bold text-black focus:outline-none focus:border-[#0c1bd6] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {filter1MainMachine && !isImmSelected ? (
                      <option value="">Not Applicable</option>
                    ) : !isImmSelected || !selectedFilter2Machine ? (
                      <option value="">Auxiliary Machine</option>
                    ) : isSubLoading ? (
                      <option value="">Loading auxiliary machines...</option>
                    ) : matchingAuxiliaryMachines.length === 0 ? (
                      <option value="">No matching auxiliary machines</option>
                    ) : (
                      <>
                        <option value="">
                          Select Auxiliary Machine (
                          {matchingAuxiliaryMachines.length} matching SR No:{' '}
                          {getMachineSrNo(selectedFilter2Machine)})
                        </option>
                        {matchingAuxiliaryMachines.map((item) => (
                          <option key={item.filterKey} value={item.filterKey}>
                            {item.name}
                            {item.equipmentType
                              ? ` — ${item.equipmentType}`
                              : ''}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </div>
              ) : (
                <span className="text-xs font-semibold text-[#b91c1c] px-2">
                  No machines loaded from server. Please check Machine Status master data.
                </span>
              )
            ) : (
              <input
                type="text"
                required={editable.machine}
                disabled={!editable.machine}
                value={
                  value.machineNameNo ||
                  (value.machineId && value.machineName
                    ? `${value.machineId} — ${value.machineName}`
                    : value.machineName || value.machineId || '')
                }
                onChange={(e) =>
                  handleFieldChange('machineNameNo', e.target.value)
                }
                placeholder="Enter Machine Name or Mould Name / No"
                className="w-full h-8 px-2 bg-transparent text-xs font-bold text-black focus:outline-none focus:bg-[#eef4ff]/60 disabled:text-black disabled:cursor-not-allowed"
              />
            )}

            {value.id && (
              <span className="shrink-0 px-2 py-0.5 border border-black text-[10px] font-extrabold uppercase tracking-wider bg-[#f8fafc] print:bg-white">
                {value.id}
              </span>
            )}
          </div>
        </div>

        {/* 3. Main Table Grid (6 Columns) */}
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
                className={`p-2 border-r border-black h-44 ${getCellBg(
                  editable.date,
                  mode
                )}`}
              >
                <input
                  type="date"
                  required={editable.date}
                  disabled={!editable.date}
                  value={value.date || ''}
                  onChange={(e) => handleFieldChange('date', e.target.value)}
                  className="w-full px-1.5 py-1 bg-transparent text-xs font-bold text-black focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                />
              </td>

              {/* TIME */}
              <td
                className={`p-2 border-r border-black h-44 ${getCellBg(
                  editable.time,
                  mode
                )}`}
              >
                <input
                  type="time"
                  required={editable.time}
                  disabled={!editable.time}
                  value={value.time || ''}
                  onChange={(e) => handleFieldChange('time', e.target.value)}
                  className="w-full px-1.5 py-1 bg-transparent text-xs font-bold text-black focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                />
              </td>

              {/* PROBLEM DESCRIPTION */}
              <td
                className={`p-2 border-r border-black h-44 ${getCellBg(
                  editable.problemDescription,
                  mode
                )}`}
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
                      ? 'Describe machine / mould breakdown issue, alarm, or symptom...'
                      : ''
                  }
                  className="w-full h-full min-h-[148px] p-1.5 bg-transparent text-xs leading-relaxed text-black placeholder-[#94a3b8] resize-none focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                />
              </td>

              {/* CORRECTIVE ACTION / ROOT CAUSE (Two Separate Inputs in One Column) */}
              <td
                className={`p-2 border-r border-black h-44 ${getCellBg(
                  editable.correctiveAction || editable.rootCause,
                  mode
                )}`}
              >
                <div className="space-y-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#475569] mb-0.5">
                      Corrective Action
                    </label>
                    <textarea
                      aria-label="Corrective Action"
                      required={isEngineerStep}
                      disabled={!editable.correctiveAction}
                      rows={3}
                      value={value.correctiveAction || ''}
                      onChange={(e) =>
                        handleFieldChange('correctiveAction', e.target.value)
                      }
                      placeholder={
                        editable.correctiveAction
                          ? 'Enter corrective action taken...'
                          : 'Filled by Engineer'
                      }
                      className="w-full p-1.5 bg-transparent border border-[#cbd5e1] rounded text-xs leading-relaxed text-black placeholder-[#94a3b8] resize-none focus:outline-none focus:border-[#0c1bd6] disabled:border-transparent disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#475569] mb-0.5">
                      Root Cause
                    </label>
                    <textarea
                      aria-label="Root Cause"
                      disabled={!editable.rootCause}
                      rows={3}
                      value={value.rootCause || ''}
                      onChange={(e) =>
                        handleFieldChange('rootCause', e.target.value)
                      }
                      placeholder={
                        editable.rootCause
                          ? 'Enter root cause identified...'
                          : 'Filled by Engineer'
                      }
                      className="w-full p-1.5 bg-transparent border border-[#cbd5e1] rounded text-xs leading-relaxed text-black placeholder-[#94a3b8] resize-none focus:outline-none focus:border-[#0c1bd6] disabled:border-transparent disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              </td>

              {/* PREVENTIVE ACTION */}
              <td
                className={`p-2 border-r border-black h-44 ${getCellBg(
                  editable.preventiveAction,
                  mode
                )}`}
              >
                <textarea
                  aria-label="Preventive Action"
                  disabled={!editable.preventiveAction}
                  rows={7}
                  value={value.preventiveAction || ''}
                  onChange={(e) =>
                    handleFieldChange('preventiveAction', e.target.value)
                  }
                  placeholder={
                    editable.preventiveAction
                      ? 'Enter preventive action to avoid recurrence...'
                      : 'Filled by Engineer'
                  }
                  className="w-full h-full min-h-[148px] p-1.5 bg-transparent border border-[#cbd5e1] rounded text-xs leading-relaxed text-black placeholder-[#94a3b8] resize-none focus:outline-none focus:border-[#0c1bd6] disabled:border-transparent disabled:text-[#334155] disabled:cursor-not-allowed"
                />
              </td>

              {/* HAND OVER DATE / TIME + START MACHINE TIME (Production Engineer Final Sign-Off Only) */}
              <td
                className={`p-2 h-44 ${getCellBg(
                  editable.handoverDateTime || editable.startMachineTime,
                  mode
                )}`}
              >
                <div className="space-y-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#475569] mb-0.5">
                      Date
                    </label>
                    <input
                      type="date"
                      aria-label="Hand Over Date"
                      required={isEngineerStep}
                      disabled={!editable.handoverDateTime}
                      value={handoverDatePart}
                      onChange={(e) =>
                        handleHandoverPartChange('date', e.target.value)
                      }
                      className="w-full px-1.5 py-1 bg-transparent border border-[#cbd5e1] rounded text-xs font-bold text-black focus:outline-none focus:border-[#0c1bd6] disabled:border-transparent disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#475569] mb-0.5">
                      Time
                    </label>
                    <input
                      type="time"
                      aria-label="Hand Over Time"
                      required={isEngineerStep}
                      disabled={!editable.handoverDateTime}
                      value={handoverTimePart}
                      onChange={(e) =>
                        handleHandoverPartChange('time', e.target.value)
                      }
                      className="w-full px-1.5 py-1 bg-transparent border border-[#cbd5e1] rounded text-xs font-bold text-black focus:outline-none focus:border-[#0c1bd6] disabled:border-transparent disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                  </div>
                  {!editable.handoverDateTime && !value.handoverDateTime && (
                    <p className="text-[10px] text-[#94a3b8] px-1">
                      Filled by Engineer
                    </p>
                  )}

                  {/* Start Machine Time — editable ONLY by Production Engineer during Final Sign-Off */}
                  <div className="pt-2 border-t border-black/25">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#475569] mb-0.5">
                      Start Machine Time
                    </label>
                    <input
                      type="time"
                      aria-label="Start Machine Time"
                      required={editable.startMachineTime}
                      disabled={!editable.startMachineTime}
                      value={extractTimePart(value.startMachineTime)}
                      onChange={(e) =>
                        handleFieldChange('startMachineTime', e.target.value)
                      }
                      className="w-full px-1.5 py-1 bg-transparent border border-[#cbd5e1] rounded text-xs font-bold text-black focus:outline-none focus:border-[#0c1bd6] disabled:border-transparent disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                    {!editable.startMachineTime && !value.startMachineTime && (
                      <p className="text-[10px] text-[#94a3b8] px-1 mt-0.5">
                        Prod. Engineer (Sign-off)
                      </p>
                    )}
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* 4. Spare Parts Used Row (Directly Above Complaint / Signatures Row) */}
        <div
          className={`flex flex-col sm:flex-row sm:items-stretch border-b border-black text-xs ${getCellBg(
            editable.spareParts,
            mode
          )}`}
        >
          <div className="px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-black sm:w-[22%] sm:border-r border-black shrink-0 bg-[#f8fafc] print:bg-white flex items-center">
            <span>SPARE PARTS USED :</span>
          </div>

          <div className="flex-1 p-2 space-y-2">
            {editable.spareParts ? (
              sparePartRows.map((row, idx) => {
                const selectedPart = spareParts.find(
                  (p) => p.partCode === row.partCode
                );
                const maxStock = selectedPart
                  ? Number(selectedPart.availableStock)
                  : undefined;

                return (
                  <div
                    key={idx}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                  >
                    <select
                      aria-label={`Spare Part ${idx + 1}`}
                      value={row.partCode || ''}
                      onChange={(e) =>
                        handleSpareRowChange(idx, 'partCode', e.target.value)
                      }
                      className="flex-1 min-w-[220px] h-8 px-2 bg-white border border-[#cbd5e1] rounded text-xs font-semibold text-black focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
                    >
                      <option value="">Select Spare Part (Optional)</option>
                      {spareParts.map((part) => (
                        <option
                          key={part.partCode}
                          value={part.partCode}
                          disabled={
                            part.availableStock <= 0 &&
                            row.partCode !== part.partCode
                          }
                        >
                          {part.partCode} — {part.description} (Stock:{' '}
                          {part.availableStock} {part.unit || 'pcs'})
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min="1"
                        max={maxStock && maxStock > 0 ? maxStock : undefined}
                        disabled={!row.partCode}
                        value={row.quantityUsed ?? ''}
                        onChange={(e) =>
                          handleSpareRowChange(
                            idx,
                            'quantityUsed',
                            e.target.value
                          )
                        }
                        placeholder="Qty"
                        aria-label={`Quantity Used ${idx + 1}`}
                        className="w-20 h-8 px-2 bg-white border border-[#cbd5e1] rounded text-xs font-bold text-black focus:outline-none focus:border-[#0c1bd6] disabled:bg-[#f1f5f9] disabled:text-[#94a3b8] disabled:cursor-not-allowed"
                      />
                      {selectedPart?.unit && (
                        <span className="text-[11px] font-semibold text-[#475569] min-w-[30px]">
                          {selectedPart.unit}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0 print:hidden">
                      {idx === sparePartRows.length - 1 && (
                        <button
                          type="button"
                          onClick={handleAddSpareRow}
                          title="Add another spare part"
                          aria-label="Add spare part row"
                          className="h-8 w-8 inline-flex items-center justify-center rounded border border-[#0c1bd6] bg-[#eef4ff] hover:bg-[#dce7ff] text-[#0c1bd6] transition-colors cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      )}
                      {(sparePartRows.length > 1 || row.partCode) && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSpareRow(idx)}
                          title={
                            sparePartRows.length > 1
                              ? 'Remove spare part row'
                              : 'Clear selection'
                          }
                          aria-label="Remove spare part row"
                          className="h-8 w-8 inline-flex items-center justify-center rounded border border-[#fecaca] bg-[#feeceb] hover:bg-[#fecaca]/60 text-[#dc2626] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="min-h-[32px] flex flex-wrap items-center gap-2 px-1">
                {Array.isArray(value.sparePartsUsed) &&
                value.sparePartsUsed.some(
                  (sp) => sp?.partCode && Number(sp?.quantityUsed || sp?.quantity || 0) > 0
                ) ? (
                  value.sparePartsUsed
                    .filter(
                      (sp) =>
                        sp?.partCode &&
                        Number(sp?.quantityUsed || sp?.quantity || 0) > 0
                    )
                    .map((sp, idx) => {
                      const matched = spareParts.find(
                        (p) => p.partCode === sp.partCode
                      );
                      const label =
                        sp.partName || matched?.description || sp.partCode;
                      const qty = sp.quantityUsed ?? sp.quantity ?? sp.qty;
                      const unit = sp.unit || matched?.unit || 'pcs';
                      return (
                        <span
                          key={`${sp.partCode}-${idx}`}
                          className="inline-flex items-center px-2 py-0.5 border border-black/40 bg-[#f8fafc] rounded text-[11px] font-semibold text-black"
                        >
                          {sp.partCode} — {label} ({qty} {unit})
                        </span>
                      );
                    })
                ) : (
                  <span className="text-[11px] text-[#64748b]">
                    {mode === 'create'
                      ? 'Filled by Engineer during repair update'
                      : 'None'}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 5. Signatures Row (4 Columns) */}
        <div className="grid grid-cols-4 text-xs">
          {/* COMPLAIN BY */}
          <div
            className={`border-r border-black flex flex-col ${getCellBg(
              editable.complainBy,
              mode
            )}`}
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
            className={`border-r border-black flex flex-col ${getCellBg(
              editable.attendedBy,
              mode
            )}`}
          >
            <div className="px-2.5 py-1.5 border-b border-black bg-[#f8fafc] print:bg-white text-[11px] font-extrabold uppercase text-center">
              ATTENDED BY
            </div>
            <div className="p-2 min-h-[54px] flex items-end">
              <input
                type="text"
                required={isEngineerStep}
                list={engineerOptions.length > 0 ? datalistId : undefined}
                disabled={!editable.attendedBy}
                value={value.attendedBy || ''}
                onChange={(e) =>
                  handleFieldChange('attendedBy', e.target.value)
                }
                placeholder={
                  editable.attendedBy
                    ? 'Enter / Select Engineer'
                    : mode === 'create'
                      ? 'Filled by Engineer'
                      : '—'
                }
                className="w-full px-1.5 py-1 bg-transparent text-xs font-semibold text-center text-black placeholder-[#94a3b8] focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
              />
              {engineerOptions.length > 0 && (
                <datalist id={datalistId}>
                  {engineerOptions.map((eng) => (
                    <option key={eng} value={eng} />
                  ))}
                </datalist>
              )}
            </div>
          </div>

          {/* PRODUCTION INCHARGE SIG */}
          <div
            className={`border-r border-black flex flex-col ${getCellBg(
              editable.productionInchargeSig,
              mode
            )}`}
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
                className="w-full px-1.5 py-1 bg-transparent text-xs font-semibold text-center text-black placeholder-[#94a3b8] focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* MAINTENANCE INCHARGE SIG */}
          <div
            className={`flex flex-col ${getCellBg(
              editable.maintenanceInchargeSig,
              mode
            )}`}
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
                className="w-full px-1.5 py-1 bg-transparent text-xs font-semibold text-center text-black placeholder-[#94a3b8] focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BreakdownCallSlip;
