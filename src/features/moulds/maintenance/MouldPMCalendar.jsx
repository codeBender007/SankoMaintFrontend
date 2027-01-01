import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Table2,
  Trash2,
} from 'lucide-react';
import Modal from '../../../components/common/Modal';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { useAuth } from '../../../context/AuthContext';
import { usePagination } from '../../../hooks/usePagination';
import { listMoulds } from '../services/mouldsApi';
import {
  createMouldPmSchedule,
  deleteMouldPmSchedule,
  extractMouldApiError,
  listMouldPmSchedules,
  updateMouldPmSchedule,
} from '../services/mouldPmApi';
import {
  formatLocalIsoDate,
  MOULD_PM_FILTER_FREQUENCIES,
  MOULD_PM_FREQUENCIES,
  MOULD_PM_STATUS_BADGE_STYLES,
  MOULD_PM_STATUSES,
  MOULD_PM_TECHNICIANS_POOL_LABEL,
  projectMouldPmDatesInMonth,
} from './mouldPmData';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const buildInitialForm = () => ({
  mouldId: '',
  frequency: 'Quarterly',
  scheduledDate: formatLocalIsoDate(new Date()),
});

const MouldPMCalendar = () => {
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

  const canViewPm =
    !isProductionEngineer &&
    (isAdmin ||
      isEngineer ||
      isTechnician ||
      hasPermission('pm.view_calendar') ||
      hasPermission('inspections.view'));
  const canManageSchedules = canViewPm && (isAdmin || isEngineer);

  // View Tab: Calendar (default) | Table
  const [activeTab, setActiveTab] = useState('calendar');
  const [viewMonthDate, setViewMonthDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Data state (live API + React state only)
  const [schedules, setSchedules] = useState([]);
  const [moulds, setMoulds] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [backendNotice, setBackendNotice] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [frequencyFilter, setFrequencyFilter] = useState('All Frequencies');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [mouldFilter, setMouldFilter] = useState('');

  // Create / Edit Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [formState, setFormState] = useState(buildInitialForm);
  const [mouldPickerSearch, setMouldPickerSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete Modal
  const [deletingSchedule, setDeletingSchedule] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchData = useCallback(async ({ signal } = {}) => {
    setIsLoading(true);
    setBackendNotice('');
    try {
      const [mouldRes, pmRes] = await Promise.allSettled([
        listMoulds({ page: 1, pageSize: 500, signal }),
        listMouldPmSchedules({ page: 1, pageSize: 500, signal }),
      ]);
      if (signal?.aborted) return;

      if (mouldRes.status === 'fulfilled') {
        setMoulds(mouldRes.value.items || []);
      }

      if (pmRes.status === 'fulfilled') {
        setSchedules(pmRes.value.items || []);
      } else {
        const err = pmRes.reason;
        if (err?.isAborted || err?.name === 'AbortError') return;
        setSchedules([]);
        setBackendNotice(
          extractMouldApiError(
            err,
            'Unable to load Mould PM schedules from server.'
          )
        );
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!canViewPm) return undefined;
    const controller = new AbortController();
    let isMounted = true;
    (async () => {
      try {
        const [mouldRes, pmRes] = await Promise.allSettled([
          listMoulds({ page: 1, pageSize: 500, signal: controller.signal }),
          listMouldPmSchedules({
            page: 1,
            pageSize: 500,
            signal: controller.signal,
          }),
        ]);
        if (!isMounted || controller.signal.aborted) return;

        if (mouldRes.status === 'fulfilled') {
          setMoulds(mouldRes.value.items || []);
        }

        if (pmRes.status === 'fulfilled') {
          setSchedules(pmRes.value.items || []);
          setBackendNotice('');
        } else {
          const err = pmRes.reason;
          if (err?.isAborted || err?.name === 'AbortError') return;
          setSchedules([]);
          if (err?.statusCode === 404 || err?.status === 404) {
            setBackendNotice(
              'Moulds PM backend API (/api/moulds/pm) is not connected yet (Phase 2). Moulds master list is loaded live.'
            );
          } else {
            setBackendNotice(
              extractMouldApiError(
                err,
                'Unable to load Mould PM schedules from server.'
              )
            );
          }
        }
      } finally {
        if (isMounted && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    })();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [canViewPm]);

  const filteredMouldOptions = useMemo(() => {
    const q = mouldPickerSearch.trim().toLowerCase();
    if (!q) return moulds;
    return moulds.filter(
      (m) =>
        String(m.partNo || '').toLowerCase().includes(q) ||
        String(m.mouldName || '').toLowerCase().includes(q) ||
        String(m.id).includes(q)
    );
  }, [moulds, mouldPickerSearch]);

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schedules.filter((item) => {
      if (
        frequencyFilter !== 'All Frequencies' &&
        item.frequency !== frequencyFilter
      ) {
        return false;
      }
      if (statusFilter !== 'All Status' && item.status !== statusFilter) {
        return false;
      }
      if (mouldFilter && String(item.mouldId) !== String(mouldFilter)) {
        return false;
      }
      if (!q) return true;
      return [
        item.pmCode,
        item.partNo,
        item.mouldName,
        item.mouldLabel,
        item.frequency,
        item.status,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [schedules, searchQuery, frequencyFilter, statusFilter, mouldFilter]);

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedSchedules,
    setCurrentPage,
  } = usePagination(
    filteredSchedules,
    10,
    `${searchQuery}|${frequencyFilter}|${statusFilter}|${mouldFilter}`
  );

  // Calendar Grid Days
  const calendarDays = useMemo(() => {
    const year = viewMonthDate.getFullYear();
    const month = viewMonthDate.getMonth();
    const firstDayIdx = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDayIdx; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({ day, iso });
    }
    return cells;
  }, [viewMonthDate]);

  const schedulesByDate = useMemo(() => {
    const map = {};
    const seenKeys = new Set();
    const viewYear = viewMonthDate.getFullYear();
    const viewMonth = viewMonthDate.getMonth();

    // 1. Place all real persisted schedules on their exact scheduledDate first
    filteredSchedules.forEach((item) => {
      const key = String(item.scheduledDate || '').slice(0, 10);
      if (!key) return;
      const dedupKey = `${item.mouldId ?? ''}|${item.frequency}|${key}`;
      if (seenKeys.has(dedupKey)) return;
      seenKeys.add(dedupKey);
      if (!map[key]) map[key] = [];
      map[key].push({ ...item, isProjected: false });
    });

    // 2. Project future recurring cycle occurrences (Daily, Quarterly, Yearly)
    //    inside the visible month only when no live row already covers that date
    filteredSchedules.forEach((item) => {
      const projectedDates = projectMouldPmDatesInMonth(
        item,
        viewYear,
        viewMonth
      );
      projectedDates.forEach((occ) => {
        if (!occ.isProjected) return;
        const dedupKey = `${item.mouldId ?? ''}|${item.frequency}|${occ.isoDate}`;
        if (seenKeys.has(dedupKey)) return;
        seenKeys.add(dedupKey);
        if (!map[occ.isoDate]) map[occ.isoDate] = [];
        map[occ.isoDate].push({
          ...item,
          scheduledDate: occ.isoDate,
          status: 'Scheduled',
          isProjected: true,
        });
      });
    });

    return map;
  }, [filteredSchedules, viewMonthDate]);

  const todayIso = formatLocalIsoDate(new Date());

  const handleOpenChecksheet = (item) => {
    const params = new URLSearchParams();
    // Never pass an earlier anchor day's scheduleId/pmCode for projected dates
    if (!item.isProjected && item.scheduleId) {
      params.set('scheduleId', String(item.scheduleId));
    }
    if (item.mouldId) params.set('mouldId', String(item.mouldId));
    if (item.frequency) params.set('frequency', item.frequency);
    if (item.scheduledDate) params.set('date', item.scheduledDate);
    if (!item.isProjected && item.pmCode) params.set('pmCode', item.pmCode);

    const targetRoute =
      item.frequency === 'Daily'
        ? '/moulds/pm/daily-checksheet'
        : '/moulds/pm/checksheet';
    navigate(`${targetRoute}?${params.toString()}`);
  };

  const handleOpenCreateModal = () => {
    if (!canManageSchedules) return;
    setEditingSchedule(null);
    setFormState(buildInitialForm());
    setMouldPickerSearch('');
    setFormError('');
    setIsFormOpen(true);
  };

  const handleOpenEditModal = (item) => {
    if (!canManageSchedules) return;
    setEditingSchedule(item);
    setFormState({
      mouldId: item.mouldId ? String(item.mouldId) : '',
      frequency: MOULD_PM_FREQUENCIES.includes(item.frequency)
        ? item.frequency
        : 'Quarterly',
      scheduledDate: item.scheduledDate || formatLocalIsoDate(new Date()),
    });
    setMouldPickerSearch('');
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (!canManageSchedules || isSaving) return;
    const mouldIdNum = Number(formState.mouldId);
    if (!mouldIdNum) {
      setFormError('Please select a Mould.');
      return;
    }
    if (!formState.scheduledDate) {
      setFormError('Please select a Scheduled Date.');
      return;
    }

    setIsSaving(true);
    setFormError('');
    try {
      const payload = {
        mould_id: mouldIdNum,
        frequency: formState.frequency,
        scheduled_date: formState.scheduledDate,
      };
      const res = editingSchedule
        ? await updateMouldPmSchedule(editingSchedule.scheduleId, payload)
        : await createMouldPmSchedule(payload);
      setIsFormOpen(false);
      setFeedbackBanner({
        type: 'success',
        message: res.message || 'Mould PM schedule saved successfully.',
      });
      await fetchData();
    } catch (err) {
      setFormError(
        extractMouldApiError(err, 'Unable to save Mould PM schedule.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!canManageSchedules || !deletingSchedule || isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      const res = await deleteMouldPmSchedule(deletingSchedule.scheduleId);
      setDeletingSchedule(null);
      setFeedbackBanner({
        type: 'success',
        message: res.message || 'Mould PM schedule deleted.',
      });
      await fetchData();
    } catch (err) {
      setDeleteError(
        extractMouldApiError(err, 'Unable to delete Mould PM schedule.')
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    frequencyFilter !== 'All Frequencies' ||
    statusFilter !== 'All Status' ||
    mouldFilter
  );

  if (!canViewPm) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-10 text-center shadow-[0_2px_12px_rgba(15,23,42,0.03)] max-w-xl mx-auto mt-6">
        <div className="w-14 h-14 rounded-2xl bg-[#feeceb] text-[#b91c1c] flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h3 className="text-lg font-extrabold text-[#0f172a]">
          Access Restricted
        </h3>
        <p className="text-xs sm:text-sm text-[#64748b] mt-2 leading-relaxed">
          Preventive Maintenance is accessible only to Admin, Engineer, and
          Technician roles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {feedbackBanner && (
        <div
          className={`rounded-2xl border px-5 py-3 flex items-center justify-between gap-3 text-xs font-semibold ${feedbackBanner.type === 'error'
            ? 'bg-[#feeceb] border-red-200 text-[#b91c1c]'
            : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
            }`}
        >
          <span className="flex items-center gap-2">
            {feedbackBanner.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedbackBanner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs font-bold opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {backendNotice && (
        <div className="rounded-2xl border border-[#fde68a] bg-[#fef3c7]/70 px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-semibold text-[#b45309]">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{backendNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => fetchData()}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-[#fde68a] text-[#b45309] text-xs font-bold cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Main Card */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mould Preventive Maintenance Schedule
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Schedule and track Mould PM cycles across Daily, Quarterly, and
                Yearly frequencies (pool-assigned to{' '}
                {MOULD_PM_TECHNICIANS_POOL_LABEL}).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 ml-auto shrink-0">
              {/* View Mode Switcher */}
              <div className="inline-flex p-1 rounded-xl bg-[#f1f5f9] border border-[#e2e8f0]">
                <button
                  type="button"
                  onClick={() => setActiveTab('calendar')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${activeTab === 'calendar'
                    ? 'bg-[#059669] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#0f172a]'
                    }`}
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Calendar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('table')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${activeTab === 'table'
                    ? 'bg-[#059669] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#0f172a]'
                    }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Schedule Table</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => fetchData()}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#059669] hover:text-[#059669] disabled:opacity-60 text-[#334155] text-xs font-bold transition-all cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>

              {canManageSchedules && (
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add PM</span>
                </button>
              )}
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search PM ID, Part No, Mould Name..."
              className="w-full sm:w-64"
            />

            <select
              value={mouldFilter}
              onChange={(e) => setMouldFilter(e.target.value)}
              aria-label="Filter by Mould"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] sm:max-w-xs cursor-pointer"
            >
              <option value="">All Moulds ({moulds.length})</option>
              {moulds.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.partNo} — {m.mouldName} (#{m.id})
                </option>
              ))}
            </select>

            <select
              value={frequencyFilter}
              onChange={(e) => setFrequencyFilter(e.target.value)}
              aria-label="Filter by Frequency"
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
              aria-label="Filter by Status"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] cursor-pointer"
            >
              <option value="All Status">All Status</option>
              {MOULD_PM_STATUSES.map((st) => (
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
                  setFrequencyFilter('All Frequencies');
                  setStatusFilter('All Status');
                  setMouldFilter('');
                }}
                className="h-9 px-3 rounded-xl bg-[#f1f5f9] hover:bg-[#ecfdf5] text-[#334155] hover:text-[#059669] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}

            <span className="ml-auto px-3 py-1 rounded-full bg-[#ecfdf5] text-[#047857] text-xs font-extrabold">
              {filteredSchedules.length} Schedules
            </span>
          </div>
        </div>

        {/* ==================== CALENDAR TAB ==================== */}
        {activeTab === 'calendar' ? (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setViewMonthDate(
                      (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1)
                    )
                  }
                  className="p-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] hover:text-[#059669] text-[#334155] cursor-pointer"
                  aria-label="Previous Month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <h4 className="text-sm sm:text-base font-extrabold text-[#0f172a] min-w-[160px] text-center">
                  {viewMonthDate.toLocaleString(undefined, {
                    month: 'long',
                    year: 'numeric',
                  })}
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setViewMonthDate(
                      (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1)
                    )
                  }
                  className="p-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] hover:text-[#059669] text-[#334155] cursor-pointer"
                  aria-label="Next Month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setViewMonthDate(
                    new Date(now.getFullYear(), now.getMonth(), 1)
                  );
                }}
                className="px-3 py-1.5 rounded-xl bg-[#ecfdf5] hover:bg-[#d1fae5] text-[#047857] text-xs font-bold cursor-pointer"
              >
                Today
              </button>
            </div>

            {/* Status Color Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-50 border border-blue-300" />
                <span>Scheduled / Pending Fill</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#fef3c7] border border-[#fde68a]" />
                <span>In Review / Pending Approval</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#fef2f2] border border-[#fecaca]" />
                <span>Rejected</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#d1fae5] border border-[#6ee7b7]" />
                <span>Approved / Closed</span>
              </span>
            </div>

            <div className="grid grid-cols-7 border border-[#e2e8f0] rounded-xl overflow-hidden">
              {WEEKDAYS.map((dayName) => (
                <div
                  key={dayName}
                  className="bg-[#f8fafc] border-b border-r last:border-r-0 border-[#e2e8f0] py-2 text-center text-[11px] font-extrabold text-[#64748b] uppercase tracking-wider"
                >
                  {dayName}
                </div>
              ))}

              {calendarDays.map((cell, idx) => {
                if (!cell) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[104px] bg-[#f8fafc]/60 border-b border-r border-[#e2e8f0]"
                    />
                  );
                }
                const dayItems = schedulesByDate[cell.iso] || [];
                const isToday = cell.iso === todayIso;
                return (
                  <div
                    key={cell.iso}
                    className={`min-h-[104px] p-2 border-b border-r border-[#e2e8f0] flex flex-col gap-1 ${isToday ? 'bg-[#ecfdf5]/50' : 'bg-white'
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-extrabold w-6 h-6 rounded-full flex items-center justify-center ${isToday
                          ? 'bg-[#059669] text-white'
                          : 'text-[#334155]'
                          }`}
                      >
                        {cell.day}
                      </span>
                      {dayItems.length > 0 && (
                        <span className="text-[10px] font-bold text-[#047857]">
                          {dayItems.length} PM
                        </span>
                      )}
                    </div>
                    <div className="space-y-1 overflow-y-auto max-h-[80px]">
                      {dayItems.map((item) => {
                        const isPendingFill =
                          item.status === 'Scheduled' ||
                          item.status === 'Draft';
                        const statusLabel = isPendingFill
                          ? `${item.status} (Pending Fill)`
                          : item.status;
                        return (
                          <button
                            key={`${item.mouldPmId || item.pmCode}-${cell.iso}-${item.isProjected ? 'proj' : 'live'}`}
                            type="button"
                            onClick={() => handleOpenChecksheet(item)}
                            title={`${item.mouldLabel} • ${item.frequency} • ${statusLabel}${item.isProjected ? ' (Projected Cycle)' : ''}`}
                            className={`w-full text-left px-1.5 py-1 rounded-md border text-[10px] font-bold truncate cursor-pointer transition-opacity hover:opacity-85 ${item.isProjected ? 'border-dashed opacity-85 ' : ''
                              }${MOULD_PM_STATUS_BADGE_STYLES[item.status] ||
                              'bg-blue-50 border-blue-200 text-blue-700'
                              }`}
                          >
                            [{item.frequency[0]}] {item.partNo || item.mouldName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* ==================== SCHEDULE TABLE TAB ==================== */
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                    <th className="py-3.5 px-4 whitespace-nowrap">PM ID</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Mould</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Frequency</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">
                      Scheduled Date
                    </th>
                    <th className="py-3.5 px-4 whitespace-nowrap">
                      Assigned Technician
                    </th>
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
                        colSpan={7}
                        className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                      >
                        <div className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
                          <span>Loading Mould PM schedules...</span>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedSchedules.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                      >
                        {hasActiveFilters
                          ? 'No Mould PM schedules match the current filters.'
                          : 'No Mould PM schedules created yet.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedSchedules.map((item) => (
                      <tr
                        key={item.mouldPmId || item.pmCode}
                        className="hover:bg-[#f8fafc] transition-colors"
                      >
                        <td className="py-3.5 px-4 font-bold text-gray-900 whitespace-nowrap">
                          {item.pmCode}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-bold text-[#0f172a]">
                            {item.mouldName || '—'}
                          </div>
                          <div className="text-[10.5px] font-semibold text-[#64748b]">
                            {item.partNo || `Mould #${item.mouldId ?? '—'}`}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex px-2.5 py-0.5 rounded-lg bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857] text-[11px] font-bold">
                            {item.frequency}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#334155] whitespace-nowrap">
                          {item.scheduledDate || '—'}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-[#475569] whitespace-nowrap">
                          {item.assignedTechnician ||
                            MOULD_PM_TECHNICIANS_POOL_LABEL}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-1 rounded-lg border text-[11px] font-bold ${MOULD_PM_STATUS_BADGE_STYLES[item.status] ||
                              'bg-[#f8fafc] border-[#e2e8f0] text-[#475569]'
                              }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenChecksheet(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#ecfdf5] hover:bg-[#059669] text-[#047857] hover:text-white text-xs font-bold transition-all cursor-pointer"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            <span>Open Checksheet</span>
                          </button>
                          {canManageSchedules && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError('');
                                  setDeletingSchedule(item);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-xs font-bold cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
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
          </>
        )}
      </section>

      {/* Add / Edit PM Schedule Modal (Admin & Engineer Only) */}
      <Modal
        isOpen={canManageSchedules && isFormOpen}
        onClose={() => !isSaving && setIsFormOpen(false)}
        title={editingSchedule ? 'Edit Mould PM Schedule' : 'Add Mould PM Schedule'}
        subtitle="Pool-assigned to All Technicians • Frequencies: Daily, Quarterly, Yearly"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmitForm} className="p-6 space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block font-bold text-[#334155]">
              Select Mould <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={mouldPickerSearch}
              onChange={(e) => setMouldPickerSearch(e.target.value)}
              placeholder="Filter moulds by Part No or Mould Name..."
              className="w-full h-9 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-medium text-[#0f172a] focus:outline-none focus:border-[#059669]"
            />
            <select
              required
              value={formState.mouldId}
              onChange={(e) =>
                setFormState((p) => ({ ...p, mouldId: e.target.value }))
              }
              className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-white text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] cursor-pointer"
            >
              <option value="">
                Select Mould ({filteredMouldOptions.length} available)
              </option>
              {filteredMouldOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.partNo} — {m.mouldName} (#{m.id})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                PM Frequency <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={formState.frequency}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, frequency: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-white text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] cursor-pointer"
              >
                {MOULD_PM_FREQUENCIES.map((freq) => (
                  <option key={freq} value={freq}>
                    {freq}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Scheduled Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={formState.scheduledDate}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, scheduledDate: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-white text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669]"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setIsFormOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] cursor-pointer"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {isSaving
                  ? 'Saving...'
                  : editingSchedule
                    ? 'Save Changes'
                    : 'Create PM Schedule'}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete PM Schedule Modal */}
      <Modal
        isOpen={canManageSchedules && Boolean(deletingSchedule)}
        onClose={() => !isDeleting && setDeletingSchedule(null)}
        title="Delete Mould PM Schedule"
        subtitle={deletingSchedule ? `PM ID: ${deletingSchedule.pmCode}` : ''}
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          {deleteError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold">
              {deleteError}
            </div>
          )}
          <p className="text-[#334155] font-medium leading-relaxed">
            Are you sure you want to delete Mould PM schedule{' '}
            <strong className="text-[#0f172a]">
              {deletingSchedule?.pmCode}
            </strong>{' '}
            ({deletingSchedule?.mouldLabel} • {deletingSchedule?.frequency})?
          </p>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setDeletingSchedule(null)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isDeleting ? 'Deleting...' : 'Delete PM'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MouldPMCalendar;
