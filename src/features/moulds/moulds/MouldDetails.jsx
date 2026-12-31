import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Boxes,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
} from 'lucide-react';
import sankoLogo from '../../../assets/images/login-logo.png';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import { extractMouldApiError, getMouldById } from '../services/mouldsApi';
import {
  listMouldBreakdowns,
  listMouldRCAs,
} from '../services/mouldBreakdownsApi';

const MIN_CARD_ROWS = 10;

const formatDisplayDate = (val) => {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
};

const MouldDetails = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { mouldId: routeMouldId } = useParams();
  const [searchParams] = useSearchParams();

  const mouldIdParam = routeMouldId || searchParams.get('id');
  const navMould = location.state?.mould || null;

  const [mould, setMould] = useState(navMould);
  const [breakdowns, setBreakdowns] = useState([]);
  const [rcas, setRcas] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [partialNotice, setPartialNotice] = useState('');

  // Filter controls
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const fetchAll = useCallback(
    async ({ signal } = {}) => {
      if (!mouldIdParam) {
        setIsLoading(false);
        setLoadError('No Mould ID specified in URL.');
        return;
      }

      setIsLoading(true);
      setLoadError('');
      setPartialNotice('');

      const [mouldRes, bdRes, rcaRes] = await Promise.allSettled([
        getMouldById(mouldIdParam, { signal }),
        listMouldBreakdowns({
          mouldId: mouldIdParam,
          page: 1,
          pageSize: 200,
          signal,
        }),
        listMouldRCAs({
          mouldId: mouldIdParam,
          page: 1,
          pageSize: 200,
          signal,
        }),
      ]);

      if (signal?.aborted) return;

      if (mouldRes.status === 'fulfilled' && mouldRes.value) {
        setMould(mouldRes.value);
      } else if (!navMould && mouldRes.status === 'rejected') {
        setLoadError(
          extractMouldApiError(
            mouldRes.reason,
            'Unable to load mould details from the server.'
          )
        );
      }

      const missingEndpoints = [];
      if (bdRes.status === 'fulfilled') {
        setBreakdowns(bdRes.value.items || []);
      } else {
        setBreakdowns([]);
        missingEndpoints.push('Breakdowns');
      }

      if (rcaRes.status === 'fulfilled') {
        setRcas(rcaRes.value.items || []);
      } else {
        setRcas([]);
        missingEndpoints.push('RCA');
      }

      if (missingEndpoints.length > 0) {
        setPartialNotice(
          `Could not load ${missingEndpoints.join(' & ')} history from the server yet (endpoint unavailable or no records).`
        );
      }

      setIsLoading(false);
    },
    [mouldIdParam, navMould]
  );

  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;

    (async () => {
      if (!mouldIdParam) {
        if (isMounted) {
          setIsLoading(false);
          setLoadError('No Mould ID specified in URL.');
        }
        return;
      }

      const [mouldRes, bdRes, rcaRes] = await Promise.allSettled([
        getMouldById(mouldIdParam, { signal: controller.signal }),
        listMouldBreakdowns({
          mouldId: mouldIdParam,
          page: 1,
          pageSize: 200,
          signal: controller.signal,
        }),
        listMouldRCAs({
          mouldId: mouldIdParam,
          page: 1,
          pageSize: 200,
          signal: controller.signal,
        }),
      ]);

      if (!isMounted || controller.signal.aborted) return;

      if (mouldRes.status === 'fulfilled' && mouldRes.value) {
        setMould(mouldRes.value);
        setLoadError('');
      } else if (!navMould && mouldRes.status === 'rejected') {
        setLoadError(
          extractMouldApiError(
            mouldRes.reason,
            'Unable to load mould details from the server.'
          )
        );
      }

      const missingEndpoints = [];
      if (bdRes.status === 'fulfilled') {
        setBreakdowns(bdRes.value.items || []);
      } else {
        setBreakdowns([]);
        missingEndpoints.push('Breakdowns');
      }

      if (rcaRes.status === 'fulfilled') {
        setRcas(rcaRes.value.items || []);
      } else {
        setRcas([]);
        missingEndpoints.push('RCA');
      }

      if (missingEndpoints.length > 0) {
        setPartialNotice(
          `Could not load ${missingEndpoints.join(' & ')} history from the server yet (endpoint unavailable or no records).`
        );
      }

      setIsLoading(false);
    })();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [mouldIdParam, navMould]);

  // Merge Breakdown + RCA records into unified STD/MNT/F07 Mould History Card rows
  const mergedHistoryRows = useMemo(() => {
    const bdRows = breakdowns.map((b) => ({
      key: `mbd-${b.mould_breakdown_id}`,
      entryType: 'breakdown',
      recordId: b.mould_breakdown_id,
      sortDate: b.breakdownDate || b.raisedAt || b.createdAt || '',
      date: formatDisplayDate(b.breakdownDate || b.raisedAt),
      category: `Breakdown (${b.category || 'Minor'})`,
      problem: b.problemDescription || '—',
      correctiveAction: b.correctiveAction || '—',
      rootCause: b.rootCause || '—',
      preventiveAction: b.preventiveAction || b.maintenanceRemarks || '—',
      spareUsed: b.sparePartsSummary || '—',
      reportedBy: b.complainBy || '—',
      attendedBy: b.attendedBy || '—',
    }));

    const rcaRows = rcas.map((r) => ({
      key: `mrca-${r.mould_rca_id}`,
      entryType: 'rca',
      recordId: r.mould_rca_id,
      sortDate: r.dateOfOccurrence || r.createdAt || '',
      date: formatDisplayDate(r.dateOfOccurrence || r.createdAt),
      category: `RCA (${r.status})`,
      problem: r.problemDescription || '—',
      correctiveAction:
        r.capa_actions
          ?.map((c) => c.capa_description)
          .filter(Boolean)
          .join('; ') || '—',
      rootCause:
        r.why_analysis
          ?.filter((w) => w.analysis_type === 'OCCURRENCE' && w.reason_text)
          .slice(-1)[0]?.reason_text || '—',
      preventiveAction: r.horizontalDeployment || '—',
      spareUsed: '—',
      reportedBy: r.preparedByName || '—',
      attendedBy: r.verifiedByName || r.approvedByName || r.teamMembers || '—',
    }));

    return [...bdRows, ...rcaRows]
      .sort((a, b) => String(b.sortDate).localeCompare(String(a.sortDate)))
      .map((row, idx) => ({ ...row, sNo: idx + 1 }));
  }, [breakdowns, rcas]);

  const filteredHistoryRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedHistoryRows.filter((row) => {
      if (categoryFilter && row.entryType !== categoryFilter) return false;
      if (!q) return true;
      return (
        String(row.date).toLowerCase().includes(q) ||
        String(row.category).toLowerCase().includes(q) ||
        String(row.problem).toLowerCase().includes(q) ||
        String(row.correctiveAction).toLowerCase().includes(q) ||
        String(row.rootCause).toLowerCase().includes(q) ||
        String(row.reportedBy).toLowerCase().includes(q) ||
        String(row.attendedBy).toLowerCase().includes(q)
      );
    });
  }, [mergedHistoryRows, searchQuery, categoryFilter]);

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems,
    setCurrentPage,
  } = usePagination(
    filteredHistoryRows,
    10,
    `${mouldIdParam}|${searchQuery}|${categoryFilter}`
  );

  // Pad screen rows with empty bordered rows to match STD/MNT/F07 sheet look
  const screenRows = useMemo(() => {
    const padCount = Math.max(0, MIN_CARD_ROWS - paginatedItems.length);
    const blanks = Array.from({ length: padCount }, (_, idx) => ({
      key: `empty-${idx}`,
      entryType: 'empty',
      sNo: '',
      date: '',
      category: '',
      problem: '',
      correctiveAction: '',
      rootCause: '',
      preventiveAction: '',
      spareUsed: '',
      reportedBy: '',
      attendedBy: '',
    }));
    return [...paginatedItems, ...blanks];
  }, [paginatedItems]);

  const mouldNameNoDisplay = mould
    ? `${mould.partNo || ''} — ${mould.mouldName || ''} (Mould ID #${mould.id})`
    : mouldIdParam
      ? `Mould ID #${mouldIdParam}`
      : '—';

  const handleRowClick = (row) => {
    if (row.entryType === 'rca') {
      navigate(
        `/moulds/breakdowns/rca?rcaId=${encodeURIComponent(row.recordId)}`
      );
    } else if (row.entryType === 'breakdown') {
      navigate('/moulds/breakdowns');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar (Hidden on Print) */}
      <div className="print:hidden bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/moulds/status')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] hover:text-[#059669] text-[#334155] text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Mould Status</span>
          </button>
          <div>
            <h2 className="text-base font-extrabold text-[#0f172a]">
              Mould History Card
            </h2>
            <p className="text-xs text-[#64748b] font-medium">
              {mouldNameNoDisplay}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => fetchAll()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] hover:text-[#059669] disabled:opacity-60 text-[#334155] text-xs font-bold cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Card</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip (Hidden on Print) */}
      <section className="print:hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              PM Cycle / Target
            </p>
            <p className="text-sm font-extrabold text-[#0f172a] mt-1 truncate">
              {mould?.pmCycleTarget || '—'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#ecfdf5] text-[#059669] flex items-center justify-center shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
            Plastic Raw Material
          </p>
          <p className="text-sm font-extrabold text-[#0f172a] mt-1 truncate">
            {mould?.plasticRawMaterial || '—'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Breakdowns
            </p>
            <p className="text-2xl font-extrabold text-[#c2410c] mt-1">
              {isLoading ? '—' : breakdowns.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#fff7ed] text-[#c2410c] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              RCA Reports
            </p>
            <p className="text-2xl font-extrabold text-[#059669] mt-1">
              {isLoading ? '—' : rcas.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#ecfdf5] text-[#059669] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
        </div>
      </section>

      {loadError && (
        <div className="print:hidden rounded-2xl border border-red-200 bg-[#feeceb] px-5 py-3 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {partialNotice && !loadError && (
        <div className="print:hidden rounded-2xl border border-[#fed7aa] bg-[#fff7ed] px-5 py-3 text-xs font-semibold text-[#9a3412] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{partialNotice}</span>
        </div>
      )}

      {/* Filter Bar (Hidden on Print) */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center gap-2.5">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search date, problem, corrective action, root cause..."
          className="w-full sm:w-80"
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter Mould History by Category"
          className="h-9 px-3 bg-white border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a]"
        >
          <option value="">All Categories ({mergedHistoryRows.length})</option>
          <option value="breakdown">Breakdowns ({breakdowns.length})</option>
          <option value="rca">RCA Reports ({rcas.length})</option>
        </select>
      </div>

      {isLoading && (
        <div className="print:hidden flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857] text-xs font-semibold">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>Fetching live mould history records...</span>
        </div>
      )}

      {/* Exact MOULD HISTORY CARD Sheet (STD/MNT/F07 — mirrors MachineDetails.jsx) */}
      <div className="bg-white border border-[#cbd5e1] shadow-xs overflow-x-auto print:border-0 print:shadow-none print:overflow-visible">
        <div className="min-w-[1100px] bg-white text-black font-sans print:min-w-0">
          <table className="w-full border-collapse table-fixed border-2 border-black text-black">
            <colgroup>
              <col className="w-[4.5%]" />
              <col className="w-[8.5%]" />
              <col className="w-[10%]" />
              <col className="w-[14.5%]" />
              <col className="w-[15%]" />
              <col className="w-[11.5%]" />
              <col className="w-[12%]" />
              <col className="w-[8%]" />
              <col className="w-[8%]" />
              <col className="w-[8%]" />
            </colgroup>

            <tbody>
              {/* Row 1: Logo + Company Name */}
              <tr className="border-b-2 border-black">
                <td
                  colSpan={10}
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
                  colSpan={10}
                  className="px-3 py-1.5 text-center text-[16px] font-extrabold tracking-wide uppercase"
                >
                  MOULD HISTORY CARD
                </td>
              </tr>

              {/* Rows 3-5: Left Mould Metadata + Right Document Metadata Box */}
              <tr>
                <td
                  colSpan={7}
                  rowSpan={3}
                  className="border-r-2 border-b-2 border-black bg-white px-3 py-2 align-top text-[12px]"
                >
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <div>
                      <span className="font-bold">PART NO:</span>{' '}
                      <span>{mould?.partNo || '—'}</span>
                    </div>
                    <div>
                      <span className="font-bold">MOULD ID:</span>{' '}
                      <span>{mould?.id ?? mouldIdParam ?? '—'}</span>
                    </div>
                    <div>
                      <span className="font-bold">PM CYCLE / TARGET:</span>{' '}
                      <span>{mould?.pmCycleTarget || '—'}</span>
                    </div>
                    <div>
                      <span className="font-bold">PLASTIC RAW MATERIAL:</span>{' '}
                      <span>{mould?.plasticRawMaterial || '—'}</span>
                    </div>
                  </div>
                </td>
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
                  REVISION NO-01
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

              {/* Row 6: MOULD NAME/NO Info Row */}
              <tr className="border-b border-black">
                <td colSpan={10} className="px-2 py-1.5 text-[12px]">
                  <span className="font-extrabold uppercase tracking-wide">
                    MOULD NAME/NO
                  </span>
                  <span className="ml-3 font-bold text-[#0f172a]">
                    {mouldNameNoDisplay}
                  </span>
                </td>
              </tr>

              {/* Row 7: History Table Header Row (Exact 10 columns matching STD/MNT/F07) */}
              <tr className="border-b-2 border-black text-[11.5px] font-extrabold uppercase tracking-tight text-left bg-white">
                <th className="border-r border-black px-1.5 py-1.5">S.NO.</th>
                <th className="border-r border-black px-1.5 py-1.5">DATE</th>
                <th className="border-r border-black px-1.5 py-1.5">CATEGORY</th>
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
              {screenRows.map((row) => {
                const isClickable = row.entryType !== 'empty';
                return (
                  <tr
                    key={row.key}
                    onClick={isClickable ? () => handleRowClick(row) : undefined}
                    className={`border-b border-black text-[11.5px] align-top ${
                      isClickable
                        ? 'hover:bg-[#ecfdf5]/60 cursor-pointer'
                        : 'h-8'
                    }`}
                  >
                    <td className="border-r border-black px-1.5 py-1.5 text-center font-semibold">
                      {row.sNo}
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 font-semibold">
                      {row.category}
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 break-words">
                      {row.problem}
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 break-words">
                      {row.correctiveAction}
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 break-words">
                      {row.rootCause}
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 break-words">
                      {row.preventiveAction}
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 break-words">
                      {row.spareUsed}
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 break-words">
                      {row.reportedBy}
                    </td>
                    <td className="px-1.5 py-1.5 break-words">
                      {row.attendedBy}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Client-Side Pagination (Hidden on Print) */}
      <div className="print:hidden bg-white rounded-2xl border border-[#edf1f7] overflow-hidden">
        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          startItem={startItem}
          endItem={endItem}
          onPageChange={setCurrentPage}
        />
      </div>
    </div>
  );
};

export default MouldDetails;
