import { useEffect, useMemo, useState } from 'react';
import {
  useSearchParams,
  useParams,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { ArrowLeft, Printer, Loader2 } from 'lucide-react';
import sankoLogo from '../../assets/images/login-logo.png';
import { machineService } from './machineService';
import { useMachines } from '../../context/MachineContext';
import { useBreakdowns } from '../../context/BreakdownContext';

const MIN_VISIBLE_ROWS = 18;

const formatCardDate = (raw) => {
  if (!raw) return '';
  const text = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const [yyyy, mm, dd] = text.slice(0, 10).split('-');
    return `${dd}.${mm}.${yyyy}`;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return text;
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yyyy = parsed.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
};

const formatSpareUsed = (breakdown) => {
  if (!breakdown) return '';
  if (typeof breakdown.spareUsed === 'string' && breakdown.spareUsed.trim()) {
    return breakdown.spareUsed.trim();
  }
  if (Array.isArray(breakdown.sparePartsUsed) && breakdown.sparePartsUsed.length > 0) {
    return breakdown.sparePartsUsed
      .map((sp) => {
        if (typeof sp === 'string') return sp;
        const name = sp?.partName || sp?.name || sp?.partCode || '';
        const qty = sp?.quantity ?? sp?.qty;
        return name ? (qty ? `${name} (${qty})` : name) : '';
      })
      .filter(Boolean)
      .join(', ');
  }
  return '';
};

const MachineDetails = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { machineId: routeMachineId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { machines, isMachinesLoading } = useMachines();
  const { breakdowns, getRcaByBreakdownId } = useBreakdowns();

  const isSubQuery =
    searchParams.get('type') === 'sub' ||
    Boolean(location.state?.machine?.isSubMachine);
  const queryId = String(
    routeMachineId ||
      searchParams.get('id') ||
      location.state?.machine?.id ||
      machines[0]?.id ||
      ''
  ).trim();

  const [fetchedMachine, setFetchedMachine] = useState(null);
  const [isLoadingSingle, setIsLoadingSingle] = useState(false);

  useEffect(() => {
    let active = true;
    if (!queryId) return undefined;

    const loadSingle = async () => {
      setIsLoadingSingle(true);
      try {
        const res = isSubQuery
          ? await machineService.fetchSubMachineById(queryId)
          : await machineService.fetchMachineById(queryId);
        if (active && res) {
          setFetchedMachine(
            isSubQuery
              ? {
                  ...res,
                  isSubMachine: true,
                  equipmentType: res.subCategory || 'Sub-Machine',
                }
              : res
          );
        }
      } catch {
        // Fall back gracefully to live list / navigation state
      } finally {
        if (active) setIsLoadingSingle(false);
      }
    };

    loadSingle();
    return () => {
      active = false;
    };
  }, [queryId, isSubQuery]);

  const machine = useMemo(() => {
    if (fetchedMachine && String(fetchedMachine.id) === queryId) {
      return fetchedMachine;
    }
    if (
      location.state?.machine &&
      String(location.state.machine.id) === queryId
    ) {
      return location.state.machine;
    }
    const fromList = machines.find((m) => String(m.id) === queryId);
    if (fromList) return fromList;
    return machines[0] || null;
  }, [fetchedMachine, location.state, machines, queryId]);

  const groupedMachineOptions = useMemo(() => {
    const groups = new Map();
    machines.forEach((m) => {
      const groupName = m.equipmentType || m.MainMachine || 'Machines';
      if (!groups.has(groupName)) groups.set(groupName, []);
      groups.get(groupName).push(m);
    });
    return Array.from(groups.entries());
  }, [machines]);

  const historyRows = useMemo(() => {
    if (!machine) return [];

    const matchedBreakdowns = (breakdowns || []).filter((b) => {
      if (machine.isSubMachine) {
        return (
          (b.subMachineId != null &&
            String(b.subMachineId) === String(machine.id)) ||
          (machine.machineId && String(b.machineId) === String(machine.machineId))
        );
      }
      return String(b.machineId) === String(machine.id);
    });

    const mapped = matchedBreakdowns.map((b, idx) => {
      const linkedRca = getRcaByBreakdownId(b.breakdownId);
      const attended =
        b.attendedBy ||
        b.attended_by ||
        b.attendedEngineer ||
        (b.assignedEngineer && b.assignedEngineer !== 'Unassigned'
          ? b.assignedEngineer
          : '') ||
        '';

      return {
        key: b.breakdownId || `row-${idx + 1}`,
        sno: String(idx + 1),
        date: formatCardDate(b.breakdownDate || b.date || b.startTime),
        problem:
          b.problemDescription || linkedRca?.problemDescription || '',
        correctiveAction:
          b.correctiveAction ||
          linkedRca?.permanentCountermeasure ||
          linkedRca?.temporaryCountermeasure ||
          b.rca?.correctiveAction ||
          '',
        rootCause:
          linkedRca?.finalRootCause ||
          b.rootCause ||
          b.rca?.rootCause ||
          '',
        preventiveAction:
          linkedRca?.preventionPlan || b.rca?.preventiveAction || '',
        spareUsed: formatSpareUsed(b),
        reportedBy: b.complainBy || b.reportedBy || '',
        attendedBy: attended,
      };
    });

    const padded = [...mapped];
    while (padded.length < MIN_VISIBLE_ROWS) {
      padded.push({
        key: `empty-${padded.length}`,
        sno: '',
        date: '',
        problem: '',
        correctiveAction: '',
        rootCause: '',
        preventiveAction: '',
        spareUsed: '',
        reportedBy: '',
        attendedBy: '',
      });
    }
    return padded;
  }, [machine, breakdowns, getRcaByBreakdownId]);

  const handleMachineChange = (nextId) => {
    if (!nextId) return;
    if (routeMachineId) {
      navigate(`/machines/${encodeURIComponent(nextId)}`);
    } else {
      setSearchParams({ id: nextId });
    }
  };

  if ((isMachinesLoading || isLoadingSingle) && !machine) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-12 flex flex-col items-center justify-center gap-3 text-xs font-semibold text-[#64748b]">
        <Loader2 className="w-6 h-6 animate-spin text-[#0b57d0]" />
        <span>Loading Machine History Card...</span>
      </div>
    );
  }

  if (!machine) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-10 text-center space-y-4">
        <p className="text-sm font-bold text-[#0f172a]">
          Machine record not found.
        </p>
        <button
          type="button"
          onClick={() => navigate('/machines')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Machine Status</span>
        </button>
      </div>
    );
  }

  const displayId = machine.isSubMachine
    ? `SUB-${machine.id}`
    : String(machine.id);
  const machineName = machine.name || machine.MachineName || '';
  const machineNoPart = machine.serialNo
    ? ` / ${machine.serialNo}`
    : machine.machineSrNo
      ? ` / SR No: ${machine.machineSrNo}`
      : ` / ${displayId}`;
  const machineNameNoDisplay = `${machineName}${machineNoPart}`;

  return (
    <div className="space-y-4">
      {/* Top Action Bar (hidden when printing) */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/machines')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0b57d0] hover:text-[#0947ab] cursor-pointer w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Machine Status</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label
              htmlFor="history-card-machine-select"
              className="text-xs font-bold text-[#64748b] whitespace-nowrap"
            >
              Select Machine:
            </label>
            <select
              id="history-card-machine-select"
              value={machine.isSubMachine ? '' : String(machine.id)}
              onChange={(e) => handleMachineChange(e.target.value)}
              className="h-9 max-w-[260px] px-3 bg-white border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
            >
              {machine.isSubMachine && (
                <option value="">
                  {displayId} — {machineName}
                </option>
              )}
              {groupedMachineOptions.map(([group, groupItems]) => (
                <optgroup key={group} label={group}>
                  {groupItems.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.id} — {m.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold transition-all cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Exact MACHINE HISTORY CARD Sheet */}
      <div className="bg-white border border-[#cbd5e1] shadow-xs overflow-x-auto print:border-0 print:shadow-none print:overflow-visible">
        <div className="min-w-[1100px] bg-white text-black font-sans print:min-w-0">
          <table className="w-full border-collapse table-fixed border-2 border-black text-black">
            <colgroup>
              <col className="w-[5.5%]" />
              <col className="w-[8.5%]" />
              <col className="w-[16%]" />
              <col className="w-[17%]" />
              <col className="w-[13%]" />
              <col className="w-[13%]" />
              <col className="w-[9%]" />
              <col className="w-[9%]" />
              <col className="w-[9%]" />
            </colgroup>

            <tbody>
              {/* Row 1: Logo + Company Name */}
              <tr className="border-b-2 border-black">
                <td
                  colSpan={9}
                  className="relative px-3 py-2 text-center align-middle"
                >
                  <img
                    src={sankoLogo}
                    alt="Sanko Gosei Logo"
                    className="h-9 w-auto object-contain absolute left-2 top-1/2 -translate-y-1/2"
                  />
                  <span className="text-[17px] font-extrabold tracking-wide uppercase">
                    SANKO GOSEI TECHNOLOGY INDIA LTD
                  </span>
                </td>
              </tr>

              {/* Row 2: Sheet Subtitle */}
              <tr className="border-b-2 border-black">
                <td
                  colSpan={9}
                  className="px-3 py-1.5 text-center text-[16px] font-extrabold tracking-wide uppercase"
                >
                  MACHINE HISTORY CARD
                </td>
              </tr>

              {/* Rows 3-5: Left Blank Box + Right Metadata Box */}
              <tr>
                <td
                  colSpan={6}
                  rowSpan={3}
                  className="border-r-2 border-b-2 border-black bg-white"
                />
                <td
                  colSpan={3}
                  className="border-b border-black px-2 py-1 text-[12px] font-medium"
                >
                  FORMATE NO-STD/MNT/F07
                </td>
              </tr>
              <tr>
                <td
                  colSpan={3}
                  className="border-b border-black px-2 py-1 text-[12px] font-medium"
                >
                  REVISION NO -00
                </td>
              </tr>
              <tr>
                <td
                  colSpan={3}
                  className="border-b-2 border-black px-2 py-1 text-[12px] font-medium"
                >
                  REVISION DATE-18.11.2018
                </td>
              </tr>

              {/* Row 6: MACHINE NAME/NO Info Row */}
              <tr className="border-b border-black">
                <td colSpan={9} className="px-2 py-1.5 text-[12px]">
                  <span className="font-extrabold uppercase tracking-wide">
                    MACHINE NAME/NO
                  </span>
                  <span className="ml-3 font-bold text-[#0f172a]">
                    {machineNameNoDisplay}
                  </span>
                </td>
              </tr>

              {/* Row 7: History Table Header Row */}
              <tr className="border-b-2 border-black text-[11.5px] font-extrabold uppercase tracking-tight text-left bg-white">
                <th className="border-r border-black px-1.5 py-1.5">S.NO.</th>
                <th className="border-r border-black px-1.5 py-1.5">DATE</th>
                <th className="border-r border-black px-1.5 py-1.5">PROBLEM</th>
                <th className="border-r border-black px-1.5 py-1.5">
                  CORRECTIVE ACTION
                </th>
                <th className="border-r border-black px-1.5 py-1.5">
                  ROOT CAUSE
                </th>
                <th className="border-r border-black px-1.5 py-1.5">
                  PREVENTIVE ACTION
                </th>
                <th className="border-r border-black px-1.5 py-1.5">
                  SPARE USED
                </th>
                <th className="border-r border-black px-1.5 py-1.5">
                  REPORTED BY
                </th>
                <th className="px-1.5 py-1.5">ATTENDED BY</th>
              </tr>

              {/* Dynamic Data Rows + Empty Bordered Rows */}
              {historyRows.map((row) => (
                <tr
                  key={row.key}
                  className="border-b border-black text-[11.5px] align-top"
                >
                  <td className="border-r border-black px-1.5 py-1.5 h-8 text-center font-semibold">
                    {row.sno}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 whitespace-nowrap">
                    {row.date}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.problem}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.correctiveAction}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.rootCause}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.preventiveAction}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.spareUsed}
                  </td>
                  <td className="border-r border-black px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.reportedBy}
                  </td>
                  <td className="px-1.5 py-1.5 h-8 break-words leading-snug">
                    {row.attendedBy}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default MachineDetails;
