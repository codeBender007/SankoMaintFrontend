import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Eye,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { useAuth } from '../../../context/AuthContext';
import { usePagination } from '../../../hooks/usePagination';
import { listMoulds } from '../services/mouldsApi';
import {
  extractMouldApiError,
  listMouldPmHistory,
} from '../services/mouldPmApi';
import {
  MOULD_PM_FILTER_FREQUENCIES,
  MOULD_PM_STATUS_BADGE_STYLES,
  MOULD_PM_STATUSES,
} from './mouldPmData';

const HISTORY_STATUS_OPTIONS = [
  'All Status',
  ...MOULD_PM_STATUSES.filter((s) => s !== 'Scheduled'),
];

const MouldPMHistory = () => {
  const navigate = useNavigate();
  const { activeRole, user, hasPermission } = useAuth();

  const normalizedRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const isAdmin = normalizedRole === 'admin';
  const isEngineer =
    normalizedRole === 'engineer' ||
    normalizedRole === 'maintenance engineer' ||
    normalizedRole === 'mould engineer';
  const isTechnician = normalizedRole === 'technician';
  const isProductionEngineer = normalizedRole === 'production engineer';

  const canViewHistory =
    !isProductionEngineer &&
    (isAdmin ||
      isEngineer ||
      isTechnician ||
      hasPermission('pm.view_history') ||
      hasPermission('inspections.view'));

  const [records, setRecords] = useState([]);
  const [moulds, setMoulds] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [mouldFilter, setMouldFilter] = useState('');
  const [frequencyFilter, setFrequencyFilter] = useState('All Frequencies');
  const [statusFilter, setStatusFilter] = useState('All Status');

  const fetchHistory = useCallback(async ({ signal } = {}) => {
    setIsLoading(true);
    setNotice('');
    try {
      const [mRes, pmRes] = await Promise.allSettled([
        listMoulds({ page: 1, pageSize: 500, signal }),
        listMouldPmHistory({ page: 1, pageSize: 200, signal }),
      ]);
      if (signal?.aborted) return;

      if (mRes.status === 'fulfilled') setMoulds(mRes.value.items || []);

      if (pmRes.status === 'fulfilled') {
        setRecords(pmRes.value.items || []);
      } else {
        const err = pmRes.reason;
        if (err?.isAborted || err?.name === 'AbortError') return;
        setRecords([]);
        setNotice(
          extractMouldApiError(
            err,
            'Unable to load Mould PM history from server.'
          )
        );
      }
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canViewHistory) return undefined;
    const controller = new AbortController();
    let isMounted = true;
    (async () => {
      try {
        const [mRes, pmRes] = await Promise.allSettled([
          listMoulds({ page: 1, pageSize: 500, signal: controller.signal }),
          listMouldPmHistory({
            page: 1,
            pageSize: 200,
            signal: controller.signal,
          }),
        ]);
        if (!isMounted || controller.signal.aborted) return;

        if (mRes.status === 'fulfilled') setMoulds(mRes.value.items || []);
        if (pmRes.status === 'fulfilled') {
          setRecords(pmRes.value.items || []);
          setNotice('');
        } else {
          const err = pmRes.reason;
          if (err?.isAborted || err?.name === 'AbortError') return;
          setRecords([]);
          setNotice(
            extractMouldApiError(
              err,
              'Unable to load Mould PM history from server.'
            )
          );
        }
      } finally {
        if (isMounted && !controller.signal.aborted) setIsLoading(false);
      }
    })();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [canViewHistory]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (mouldFilter && String(rec.mouldId) !== String(mouldFilter)) {
        return false;
      }
      if (
        frequencyFilter !== 'All Frequencies' &&
        rec.frequency !== frequencyFilter
      ) {
        return false;
      }
      if (statusFilter !== 'All Status' && rec.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return [
        rec.pmCode,
        rec.partNo,
        rec.mouldName,
        rec.mouldLabel,
        rec.frequency,
        rec.performedBy,
        rec.verifiedBy,
        rec.status,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [records, searchQuery, mouldFilter, frequencyFilter, statusFilter]);

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems,
    setCurrentPage,
  } = usePagination(
    filteredRecords,
    10,
    `${searchQuery}|${mouldFilter}|${frequencyFilter}|${statusFilter}`
  );

  const handleOpenChecksheet = (rec) => {
    const params = new URLSearchParams();
    if (rec.inspectionId) params.set('inspectionId', String(rec.inspectionId));
    if (rec.scheduleId) params.set('scheduleId', String(rec.scheduleId));
    if (rec.mouldId) params.set('mouldId', String(rec.mouldId));
    if (rec.frequency) params.set('frequency', rec.frequency);
    if (rec.inspectionDate || rec.scheduledDate) {
      params.set('date', rec.inspectionDate || rec.scheduledDate);
    }
    if (rec.pmCode) params.set('pmCode', rec.pmCode);
    const target =
      rec.frequency === 'Daily'
        ? '/moulds/pm/daily-checksheet'
        : '/moulds/pm/checksheet';
    navigate(`${target}?${params.toString()}`);
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      mouldFilter ||
      frequencyFilter !== 'All Frequencies' ||
      statusFilter !== 'All Status'
  );

  if (!canViewHistory) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-10 text-center max-w-xl mx-auto mt-6">
        <ShieldAlert className="w-8 h-8 text-[#b91c1c] mx-auto mb-3" />
        <h3 className="text-lg font-extrabold text-[#0f172a]">
          Access Restricted
        </h3>
        <p className="text-xs text-[#64748b] mt-1">
          Maintenance History is accessible only to Admin, Engineer, and
          Technician roles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div className="rounded-2xl border border-[#fde68a] bg-[#fef3c7]/70 px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-semibold text-[#b45309]">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => fetchHistory()}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-[#fde68a] text-[#b45309] text-xs font-bold cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mould Maintenance History
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Review submitted, verified, rejected, and approved Daily,
                Quarterly, and Yearly Mould PM checksheets.
              </p>
            </div>

            <div className="flex items-center gap-2.5 ml-auto shrink-0">
              <span className="px-3.5 py-1.5 rounded-full bg-[#ecfdf5] text-[#047857] text-xs font-extrabold">
                Total Records: {filteredRecords.length}
              </span>
              <button
                type="button"
                onClick={() => fetchHistory()}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#059669] hover:text-[#059669] disabled:opacity-60 text-[#334155] text-xs font-bold cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search PM ID, Part No, Mould Name, technician..."
              className="w-full sm:w-64"
            />

            <select
              value={mouldFilter}
              onChange={(e) => setMouldFilter(e.target.value)}
              aria-label="Filter History by Mould"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] sm:max-w-xs cursor-pointer"
            >
              <option value="">All Moulds</option>
              {moulds.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.partNo} — {m.mouldName} (#{m.id})
                </option>
              ))}
            </select>

            <select
              value={frequencyFilter}
              onChange={(e) => setFrequencyFilter(e.target.value)}
              aria-label="Filter History by Frequency"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] cursor-pointer"
            >
              {MOULD_PM_FILTER_FREQUENCIES.map((freq) => (
                <option key={freq} value={freq}>
                  {freq}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter History by Status"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] cursor-pointer"
            >
              {HISTORY_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setMouldFilter('');
                  setFrequencyFilter('All Frequencies');
                  setStatusFilter('All Status');
                }}
                className="h-9 px-3 rounded-xl bg-[#f1f5f9] hover:bg-[#ecfdf5] text-[#334155] hover:text-[#059669] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="py-3.5 px-4 whitespace-nowrap">PM ID</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Mould</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Frequency</th>
                <th className="py-3.5 px-4 whitespace-nowrap">
                  Scheduled / Inspected Date
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">Performed By</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Verified By</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-xs">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                  >
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
                      <span>Loading Mould PM history...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                  >
                    {hasActiveFilters
                      ? 'No Mould PM history records match the current filters.'
                      : 'No submitted or completed Mould PM checksheets yet.'}
                  </td>
                </tr>
              ) : (
                paginatedItems.map((rec) => (
                  <tr
                    key={rec.inspectionId || rec.pmCode}
                    className="hover:bg-[#f8fafc] transition-colors"
                  >
                    <td className="py-3.5 px-4 font-bold text-[#059669] whitespace-nowrap">
                      {rec.pmCode}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-bold text-[#0f172a]">
                        {rec.mouldName || '—'}
                      </div>
                      <div className="text-[10.5px] font-semibold text-[#64748b]">
                        {rec.partNo || `Mould #${rec.mouldId ?? '—'}`}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="inline-flex px-2.5 py-0.5 rounded-lg bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857] text-[11px] font-bold">
                        {rec.frequency}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#334155] whitespace-nowrap">
                      {rec.scheduledDate || '—'}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#334155] whitespace-nowrap">
                      {rec.performedBy || '—'}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#334155] whitespace-nowrap">
                      {rec.verifiedBy || '—'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                          MOULD_PM_STATUS_BADGE_STYLES[rec.status] ||
                          'bg-[#f8fafc] border-[#e2e8f0] text-[#475569]'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenChecksheet(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ecfdf5] hover:bg-[#059669] text-[#047857] hover:text-white text-xs font-bold transition-all cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View / Review Checksheet</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          startItem={startItem}
          endItem={endItem}
          onPageChange={setCurrentPage}
        />
      </section>
    </div>
  );
};

export default MouldPMHistory;
