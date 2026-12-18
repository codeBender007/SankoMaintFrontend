import sankoLogo from '../../assets/images/login-logo.png';

const splitDateTimeLocal = (val) => {
  if (!val) return { datePart: '', timePart: '' };
  const normalized = String(val).trim().replace(' ', 'T');
  const [rawDate = '', rawTime = ''] = normalized.split('T');
  return {
    datePart: rawDate.slice(0, 10),
    timePart: rawTime.slice(0, 5),
  };
};

const resolveEditableMap = (mode = 'create', fieldLocks = {}) => {
  if (mode === 'view') {
    return {
      machine: false,
      date: false,
      time: false,
      problemDescription: false,
      correctiveAction: false,
      handoverDateTime: false,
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
      handoverDateTime: false,
      productionInchargeSig: false,
      maintenanceInchargeSig: false,
      ...fieldLocks,
    };
  }

  // Step 2: Engineer fills Attended By, Corrective Action, Handover Date/Time & Maintenance Incharge Sig
  if (mode === 'engineer_update') {
    return {
      machine: false,
      date: false,
      time: false,
      problemDescription: false,
      complainBy: false,
      attendedBy: true,
      correctiveAction: true,
      handoverDateTime: true,
      maintenanceInchargeSig: true,
      productionInchargeSig: false,
      ...fieldLocks,
    };
  }

  // Step 3: Production Engineer (or Admin) signs off Production Incharge Sig
  if (mode === 'prod_signoff') {
    return {
      machine: false,
      date: false,
      time: false,
      problemDescription: false,
      complainBy: false,
      attendedBy: false,
      correctiveAction: false,
      handoverDateTime: false,
      maintenanceInchargeSig: false,
      productionInchargeSig: true,
      ...fieldLocks,
    };
  }

  // Admin 'edit' mode allows full administrative editing
  return {
    machine: true,
    date: true,
    time: true,
    problemDescription: true,
    correctiveAction: true,
    handoverDateTime: true,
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
  mode = 'create',
  role = '',
  fieldLocks,
}) => {
  const editable = resolveEditableMap(mode, fieldLocks);
  const isEngineerStep = mode === 'engineer_update';
  const isProdSignoffStep = mode === 'prod_signoff';

  const handleFieldChange = (field, nextVal) => {
    if (typeof onChange !== 'function') return;
    onChange({
      ...value,
      [field]: nextVal,
    });
  };

  const handleMachineSelect = (selectedMachineId) => {
    if (typeof onChange !== 'function') return;
    const matched = machines.find(
      (m) => String(m.id) === String(selectedMachineId)
    );
    if (matched) {
      const srSuffix = matched.machineSrNo
        ? ` (SR No: ${matched.machineSrNo})`
        : '';
      onChange({
        ...value,
        machineId: matched.id,
        machineName: matched.name,
        machineNameNo: `${matched.id} — ${matched.name}${srSuffix}`,
      });
    } else {
      onChange({
        ...value,
        machineId: selectedMachineId,
        machineNameNo: selectedMachineId,
      });
    }
  };

  const datalistId = `call-slip-engineers-${value.id || 'new'}`;
  const { datePart: handoverDatePart, timePart: handoverTimePart } =
    splitDateTimeLocal(value.handoverDateTime);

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
          <div className="flex-1 px-2.5 py-1.5 flex items-center gap-2">
            {editable.machine ? (
              machines.length > 0 ? (
                <select
                  required
                  value={String(value.machineId || '')}
                  onChange={(e) => handleMachineSelect(e.target.value)}
                  className="w-full h-8 px-2 bg-transparent hover:bg-[#f8fafc] focus:bg-[#eef4ff]/60 text-xs font-bold text-black focus:outline-none cursor-pointer"
                >
                  <option value="" disabled>
                    Select Machine
                  </option>
                  {machines.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.id} — {m.name}
                      {m.machineSrNo ? ` (SR No: ${m.machineSrNo})` : ''}
                    </option>
                  ))}
                </select>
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

        {/* 3. Main Table Grid (5 Columns) */}
        <table className="w-full border-collapse table-fixed border-b border-black text-xs text-black">
          <thead>
            <tr className="bg-[#f8fafc] print:bg-white border-b border-black text-[11px] font-extrabold uppercase tracking-wide text-center">
              <th className="w-[14%] py-2.5 px-2 border-r border-black">
                DATE
              </th>
              <th className="w-[12%] py-2.5 px-2 border-r border-black">
                TIME
              </th>
              <th className="w-[27%] py-2.5 px-2 border-r border-black">
                PROBLEM DESCRIPTION
              </th>
              <th className="w-[25%] py-2.5 px-2 border-r border-black">
                CORRECTIVE ACTION / ROOT CAUSE
              </th>
              <th className="w-[22%] py-2.5 px-2">HAND OVER DATE / TIME</th>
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

              {/* CORRECTIVE ACTION / ROOT CAUSE */}
              <td
                className={`p-2 border-r border-black h-44 ${getCellBg(
                  editable.correctiveAction,
                  mode
                )}`}
              >
                <textarea
                  required={isEngineerStep}
                  disabled={!editable.correctiveAction}
                  rows={7}
                  value={value.correctiveAction || ''}
                  onChange={(e) =>
                    handleFieldChange('correctiveAction', e.target.value)
                  }
                  placeholder={
                    editable.correctiveAction
                      ? 'Enter corrective action taken / root cause...'
                      : 'Filled by Engineer during repair update'
                  }
                  className="w-full h-full min-h-[148px] p-1.5 bg-transparent text-xs leading-relaxed text-black placeholder-[#94a3b8] resize-none focus:outline-none disabled:text-[#334155] disabled:cursor-not-allowed"
                />
              </td>

              {/* HAND OVER DATE / TIME */}
              <td
                className={`p-2 h-44 ${getCellBg(
                  editable.handoverDateTime,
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
                      className="w-full px-1.5 py-1 bg-transparent border border-[#cbd5e1] rounded text-xs font-bold text-black focus:outline-none focus:border-[#0b57d0] disabled:border-transparent disabled:text-[#334155] disabled:cursor-not-allowed"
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
                      className="w-full px-1.5 py-1 bg-transparent border border-[#cbd5e1] rounded text-xs font-bold text-black focus:outline-none focus:border-[#0b57d0] disabled:border-transparent disabled:text-[#334155] disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
                {!editable.handoverDateTime && !value.handoverDateTime && (
                  <p className="text-[10px] text-[#94a3b8] px-1 mt-1.5">
                    Filled by Engineer
                  </p>
                )}
              </td>
            </tr>
          </tbody>
        </table>

        {/* 4. Signatures Row (4 Columns) */}
        <div className="grid grid-cols-4 border-b border-black text-xs">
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

        {/* 5. Footer Row (3 Labels) */}
        <div className="grid grid-cols-3 bg-[#f8fafc] print:bg-white text-[11px] font-extrabold uppercase tracking-wider text-black">
          <div className="px-3 py-2 border-r border-black text-left">
            PREPARED BY
          </div>
          <div className="px-3 py-2 border-r border-black text-center">
            CHECKED BY
          </div>
          <div className="px-3 py-2 text-right">APPROVED BY</div>
        </div>
      </div>
    </div>
  );
};

export default BreakdownCallSlip;
