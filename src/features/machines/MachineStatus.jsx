import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Upload, ClipboardCheck, Edit3, Trash2, Loader2, AlertCircle, Layers, Eye } from 'lucide-react';
import { useMachines } from '../../context/MachineContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import Modal from '../../components/common/Modal';
import SearchInput from '../../components/common/SearchInput';
import TablePagination from '../../components/common/TablePagination';
import { usePagination } from '../../hooks/usePagination';
import { machineService } from './machineService';
import { getMachineChecksheetPermissions } from './checksheetService';
import ExcelUploadModal from './ExcelUploadModal';
import SubMachinesModal from './SubMachinesModal';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0b57d0]';

const emptyForm = (machines, mainMachine = '') => ({
  MainMachine: mainMachine,
  Sno: machines.length > 0 ? String(machines.length + 1) : '',
  MachineName: '',
  Category: '',
  MachineSrNo: '',
  Model: '',
  Make: '',
  Type: '',
  SerialNo: '',
  YearOfManu: '',
  InstalLDate: '',
  MaxConnect: '',
});

const toIsoDateInput = (value) => {
  if (!value || value === '—') return '';
  const trimmed = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  const yyyy = parsed.getFullYear();
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const MachineStatus = () => {
  const navigate = useNavigate();
  const {
    machines,
    machineFilterOptions,
    isMachinesLoading,
    machinesError,
    refreshMachines,
    addMachine,
    updateMachine,
    deactivateMachine,
    bulkDeleteMachines,
    fetchMainMachines,
    fetchMachinesByMainMachine,
    fetchSubMachines,
    machineChecksheets,
  } = useMachines();
  const { hasPermission } = useAuth();
  const canAddMachine = hasPermission('machines.add');
  const canEditMachine = hasPermission('machines.edit');
  const isAdmin =
    hasPermission('admin.manage_users') || hasPermission('admin.manage_roles');
  const canDeleteMachine = isAdmin && canEditMachine;
  const checksheetPerms = getMachineChecksheetPermissions(hasPermission);

  const submittedCount = machineChecksheets.filter(
    (r) => r.status === 'Submitted'
  ).length;
  const engineerApprovedCount = machineChecksheets.filter(
    (r) => r.status === 'Engineer Approved'
  ).length;
  const technicianActiveCount = machineChecksheets.filter(
    (r) => r.status === 'Draft' || r.status === 'Submitted'
  ).length;

  const [searchQuery, setSearchQuery] = useState('');
  const [mainCategoryOptions, setMainCategoryOptions] = useState([]);
  const [filter1MainMachine, setFilter1MainMachine] = useState('');
  const [machinesForFilter1, setMachinesForFilter1] = useState([]);
  const [isFilter1Loading, setIsFilter1Loading] = useState(false);

  const [filter2MachineId, setFilter2MachineId] = useState('');
  const [allSubMachines, setAllSubMachines] = useState([]);
  const [filter3SubMachineId, setFilter3SubMachineId] = useState('');
  const [isSubLoading, setIsSubLoading] = useState(false);

  // Bulk selection & Sub-Machines Modal
  const [selectedMachineIds, setSelectedMachineIds] = useState([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [subModalState, setSubModalState] = useState({
    isOpen: false,
    machine: null,
  });

  // Add / Edit Machine Popup Modal State
  const [isMachineModalOpen, setIsMachineModalOpen] = useState(false);
  const [editingMachineId, setEditingMachineId] = useState(null);
  const [isCustomMainMachine, setIsCustomMainMachine] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [formData, setFormData] = useState(() => emptyForm(machines));
  const [modalError, setModalError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingMachine, setDeletingMachine] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const { notify } = useNotifications();

  const TABLE_COLUMNS = [
    { key: 'sno', label: 'S.NO.' },
    { key: 'name', label: 'MACHINE NAME' },
    { key: 'category', label: 'CATEGORY' },
    { key: 'model', label: 'MODEL' },
    { key: 'make', label: 'MAKE' },
    { key: 'type', label: 'TYPE' },
    { key: 'serialNo', label: 'Serial No' },
    { key: 'yearOfManufacture', label: 'YEAR OF MANUFACTURE' },
    { key: 'installationDate', label: 'INSTALLATION DATE' },
    { key: 'maxLoad', label: 'MAX CONNECTED LOAD' },
  ];

  // Fetch 1st filter options (GET /api/machines/main-machines) and all auxiliary sub-machines (GET /api/machines/sub-machines)
  const loadFilterData = useCallback(async () => {
    setIsSubLoading(true);
    try {
      const [mainRes, subRes] = await Promise.all([
        fetchMainMachines().catch(() => ({ main_machines: [] })),
        fetchSubMachines().catch(() => ({ sub_machines: [] })),
      ]);
      setMainCategoryOptions(
        Array.isArray(mainRes?.main_machines) ? mainRes.main_machines : []
      );
      setAllSubMachines(
        Array.isArray(subRes?.sub_machines) ? subRes.sub_machines : []
      );
    } finally {
      setIsSubLoading(false);
    }
  }, [fetchMainMachines, fetchSubMachines]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      setIsSubLoading(true);
      try {
        const [mainRes, subRes] = await Promise.all([
          fetchMainMachines().catch(() => ({ main_machines: [] })),
          fetchSubMachines().catch(() => ({ sub_machines: [] })),
        ]);
        if (active) {
          setMainCategoryOptions(
            Array.isArray(mainRes?.main_machines) ? mainRes.main_machines : []
          );
          setAllSubMachines(
            Array.isArray(subRes?.sub_machines) ? subRes.sub_machines : []
          );
        }
      } finally {
        if (active) setIsSubLoading(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [fetchMainMachines, fetchSubMachines]);

  // Fetch 2nd filter machines whenever 1st filter changes (GET /api/machines/by-main-machine)
  useEffect(() => {
    let active = true;
    const loadByMain = async () => {
      if (!filter1MainMachine) {
        setMachinesForFilter1([]);
        return;
      }
      setIsFilter1Loading(true);
      try {
        const res = await fetchMachinesByMainMachine(filter1MainMachine, {
          includeSubMachines: true,
        });
        if (active) {
          setMachinesForFilter1(
            Array.isArray(res?.machines) ? res.machines : []
          );
        }
      } catch (err) {
        if (active) {
          setMachinesForFilter1([]);
          notify({
            type: 'error',
            title: 'Filter Load Failed',
            message:
              err?.message || 'Unable to load machines for selected category.',
            route: '/machines',
          });
        }
      } finally {
        if (active) setIsFilter1Loading(false);
      }
    };
    loadByMain();
    return () => {
      active = false;
    };
  }, [filter1MainMachine, fetchMachinesByMainMachine, notify]);

  const mainMachineOptions = (() => {
    if (mainCategoryOptions.length > 0) return mainCategoryOptions;
    if (
      Array.isArray(machineFilterOptions?.main_machines) &&
      machineFilterOptions.main_machines.length > 0
    ) {
      return machineFilterOptions.main_machines.filter(Boolean);
    }
    const seen = new Set();
    machines.forEach((m) => {
      const val = String(m?.equipmentType ?? m?.MainMachine ?? '').trim();
      if (val) seen.add(val);
    });
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  })();

  const formCategoryOptions =
    formData.MainMachine && !mainMachineOptions.includes(formData.MainMachine)
      ? [formData.MainMachine, ...mainMachineOptions]
      : mainMachineOptions;

  const categorySelectOptions = Array.from(
    new Set([
      'A',
      'B',
      'C',
      ...(Array.isArray(machineFilterOptions?.categories)
        ? machineFilterOptions.categories.filter(Boolean)
        : []),
      ...(formData.Category ? [formData.Category] : []),
    ])
  );

  const makeDatalistOptions = Array.isArray(machineFilterOptions?.makes)
    ? machineFilterOptions.makes.filter(Boolean)
    : [];

  const isMainGroupName = (name) => {
    const lower = String(name ?? '').trim().toLowerCase();
    return (
      lower.includes('injection moulding') ||
      lower.includes('utilities') ||
      lower.includes('assembly') ||
      lower.includes('aseembly')
    );
  };

  const matchedMainGroups = mainMachineOptions.filter(isMainGroupName);
  const mainGroupFilterOptions =
    matchedMainGroups.length > 0 ? matchedMainGroups : mainMachineOptions;

  const isImmSelected = filter1MainMachine
    .trim()
    .toLowerCase()
    .includes('injection moulding');

  const getMachineSrNo = (machine) =>
    String(machine?.machineSrNo ?? machine?.MachineSrNo ?? '').trim();

  const normalizeSrNo = (val) => {
    const trimmed = String(val ?? '').trim();
    if (!trimmed) return '';
    if (/^\d+$/.test(trimmed)) return String(Number(trimmed));
    return trimmed.toLowerCase();
  };

  const selectedFilter2Machine =
    machinesForFilter1.find((m) => m.id === filter2MachineId) || null;

  const selectedFilter2SrNo = selectedFilter2Machine
    ? normalizeSrNo(getMachineSrNo(selectedFilter2Machine))
    : '';

  // 3rd Filter: For Injection Moulding + selected 2nd filter machine,
  // match all auxiliary machines whose Machine SR No matches the selected IMM machine's SR No.
  // For Utilities / Assembly, keep 3rd filter empty.
  const matchingAuxiliaryMachines = (() => {
    if (!isImmSelected || !selectedFilter2Machine || !selectedFilter2SrNo) {
      return [];
    }

    const byKey = new Map();
    const subCandidates = [
      ...allSubMachines,
      ...(Array.isArray(selectedFilter2Machine.subMachines)
        ? selectedFilter2Machine.subMachines
        : []),
    ];

    subCandidates.forEach((s) => {
      if (normalizeSrNo(getMachineSrNo(s)) === selectedFilter2SrNo) {
        const key = `sub-${s.id}`;
        if (!byKey.has(key)) {
          byKey.set(key, {
            ...s,
            filterKey: key,
            equipmentType: s.subCategory || 'Auxiliary Machine',
            category: '—',
            isSubMachine: true,
          });
        }
      }
    });

    machines.forEach((m) => {
      const groupName = m?.equipmentType ?? m?.MainMachine ?? '';
      if (
        !isMainGroupName(groupName) &&
        normalizeSrNo(getMachineSrNo(m)) === selectedFilter2SrNo
      ) {
        const key = `main-${m.id}`;
        if (!byKey.has(key)) {
          byKey.set(key, {
            ...m,
            filterKey: key,
            isSubMachine: false,
          });
        }
      }
    });

    return Array.from(byKey.values());
  })();

  const selectedFilter3Item =
    matchingAuxiliaryMachines.find((s) => s.filterKey === filter3SubMachineId) ||
    null;

  const baseDisplayRows = (() => {
    if (!filter1MainMachine) return machines;
    if (!selectedFilter2Machine) return machinesForFilter1;
    if (isImmSelected) {
      if (selectedFilter3Item) return [selectedFilter3Item];
      return [selectedFilter2Machine, ...matchingAuxiliaryMachines];
    }
    return [selectedFilter2Machine];
  })();

  const filteredMachines = baseDisplayRows.filter((machine) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [
        machine.id,
        machine.name,
        machine.equipmentType,
        machine.model,
        machine.make,
        machine.serialNo,
        machine.line,
        getMachineSrNo(machine),
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    return matchesSearch;
  });

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedMachines,
    setCurrentPage,
  } = usePagination(
    filteredMachines,
    10,
    `${searchQuery}|${filter1MainMachine}|${filter2MachineId}|${filter3SubMachineId}`
  );

  const handleRefreshAll = async () => {
    setSelectedMachineIds([]);
    await refreshMachines();
    await loadFilterData();
    if (filter1MainMachine) {
      const res = await fetchMachinesByMainMachine(filter1MainMachine, {
        includeSubMachines: true,
      });
      setMachinesForFilter1(Array.isArray(res?.machines) ? res.machines : []);
    }
  };

  const handleBulkDeleteSelected = async () => {
    if (!canDeleteMachine || selectedMachineIds.length === 0 || isBulkDeleting) {
      return;
    }
    setIsBulkDeleting(true);
    try {
      const res = await bulkDeleteMachines(selectedMachineIds);
      notify({
        type: 'success',
        title: 'Machines Deleted',
        message:
          res?.message ||
          `Deleted ${selectedMachineIds.length} machine(s) successfully.`,
        roles: ['Admin'],
        route: '/machines',
      });
      setSelectedMachineIds([]);
      await handleRefreshAll();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Bulk Delete Failed',
        message: err?.message || 'Failed to delete selected machines.',
        route: '/machines',
      });
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleToggleSelectMachine = (id) => {
    setSelectedMachineIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllOnPage = () => {
    const pageIds = paginatedMachines
      .filter((m) => !m.isSubMachine)
      .map((m) => m.id);
    const allSelected =
      pageIds.length > 0 && pageIds.every((id) => selectedMachineIds.includes(id));
    if (allSelected) {
      setSelectedMachineIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedMachineIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleOpenAddModal = () => {
    if (!canAddMachine) return;
    setEditingMachineId(null);
    setModalError('');
    setIsCustomMainMachine(false);
    const defaultCategory =
      filter1MainMachine ||
      selectedFilter2Machine?.equipmentType ||
      mainMachineOptions[0] ||
      '';
    setFormData(emptyForm(machines, defaultCategory));
    setIsMachineModalOpen(true);
  };

  const handleOpenEditModal = async (machine) => {
    if (!canEditMachine || !machine) return;
    setEditingMachineId(machine.id);
    setModalError('');
    setIsCustomMainMachine(false);

    const mapMachineToForm = (m) => ({
      MainMachine: m.MainMachine ?? m.equipmentType ?? '',
      Sno:
        m.Sno !== undefined && m.Sno !== null
          ? String(m.Sno)
          : m.sno !== undefined && m.sno !== null
            ? String(m.sno)
            : '',
      MachineName: m.MachineName ?? m.name ?? '',
      Category: m.Category ?? m.category ?? '',
      MachineSrNo: m.MachineSrNo ?? m.machineSrNo ?? '',
      Model: m.Model ?? m.model ?? '',
      Make: m.Make ?? m.make ?? '',
      Type: m.Type ?? m.type ?? '',
      SerialNo: m.SerialNo ?? m.serialNo ?? '',
      YearOfManu:
        m.YearOfManu !== undefined && m.YearOfManu !== null
          ? String(m.YearOfManu)
          : m.yearOfManufacture || '',
      InstalLDate: toIsoDateInput(m.InstalLDate ?? m.installationDate),
      MaxConnect: m.MaxConnect ?? m.maxLoad ?? '',
    });

    setFormData(mapMachineToForm(machine));
    setIsMachineModalOpen(true);

    try {
      const freshMachine = await machineService.fetchMachineById(machine.id);
      if (freshMachine) {
        setFormData(mapMachineToForm(freshMachine));
      }
    } catch (err) {
      setModalError(
        err?.message || 'Unable to load latest machine details from server.'
      );
    }
  };

  const handleConfirmDeleteMachine = async () => {
    if (!canDeleteMachine || !deletingMachine || isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deactivateMachine(deletingMachine.id);
      const removedId = deletingMachine.id;
      const removedName = deletingMachine.name;
      setDeletingMachine(null);
      await handleRefreshAll();
      notify({
        type: 'success',
        title: 'Machine Deleted',
        message: `${removedId} (${removedName}) has been deactivated and removed from the active register.`,
        roles: ['Admin'],
        route: '/machines',
      });
    } catch (err) {
      const msg = err?.message || 'Failed to delete machine. Please try again.';
      setDeleteError(msg);
      notify({
        type: 'error',
        title: 'Machine Deletion Failed',
        message: msg,
        route: '/machines',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCloseMachineModal = () => {
    setIsMachineModalOpen(false);
    setEditingMachineId(null);
    setIsCustomMainMachine(false);
    setModalError('');
  };

  const handleMachineFormSubmit = async (e) => {
    e.preventDefault();
    setModalError('');

    const payload = {
      MainMachine: formData.MainMachine,
      Sno: formData.Sno,
      MachineName: formData.MachineName,
      Category: formData.Category,
      MachineSrNo: formData.MachineSrNo,
      Model: formData.Model,
      Make: formData.Make,
      Type: formData.Type,
      SerialNo: formData.SerialNo,
      YearOfManu: formData.YearOfManu,
      InstalLDate: formData.InstalLDate,
      MaxConnect: formData.MaxConnect,
    };

    setIsSubmitting(true);
    try {
      if (editingMachineId) {
        if (!canEditMachine) return;
        await updateMachine(editingMachineId, payload);
        await handleRefreshAll();
        handleCloseMachineModal();
        notify({
          type: 'success',
          title: 'Machine Updated',
          message: `Machine "${formData.MachineName.trim()}" updated successfully.`,
          route: '/machines',
        });
        return;
      }

      if (!canAddMachine) return;
      const created = await addMachine(payload);
      await handleRefreshAll();
      handleCloseMachineModal();
      notify({
        type: 'success',
        title: 'Machine Created',
        message: `Machine "${created?.name || formData.MachineName.trim()}" created successfully.`,
        route: '/machines',
      });
    } catch (err) {
      const detail = err?.data?.detail;
      setModalError(
        (typeof detail === 'string' && detail) ||
        err?.message ||
        'Failed to save machine record.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {machinesError && (
        <div className="bg-[#feeceb] rounded-2xl border border-red-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-[#b91c1c]">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {machinesError}
          </span>
          <button
            type="button"
            onClick={refreshMachines}
            className="px-3 py-1.5 rounded-xl bg-white border border-red-200 hover:bg-red-50 text-[#b91c1c] font-bold cursor-pointer self-start sm:self-auto"
          >
            Retry
          </button>
        </div>
      )}
      {/* Role-Based Portal Checksheet Queue Banner */}
      {checksheetPerms.canEngineerReview && submittedCount > 0 && (
        <div className="bg-white rounded-2xl border border-[#fed7aa] px-5 py-3.5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <ClipboardCheck className="w-4 h-4 text-[#ea580c] shrink-0" />
            <span className="font-semibold text-[#334155]">
              <strong className="text-[#c2410c]">{submittedCount}</strong> submitted machine
              checksheet{submittedCount > 1 ? 's are' : ' is'} awaiting Engineer review.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/machines/inspection-history')}
            className="px-3.5 py-1.5 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
          >
            Review Checksheets
          </button>
        </div>
      )}

      {checksheetPerms.canAdminApprove && engineerApprovedCount > 0 && (
        <div className="bg-white rounded-2xl border border-[#bfdbfe] px-5 py-3.5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <ClipboardCheck className="w-4 h-4 text-[#0b57d0] shrink-0" />
            <span className="font-semibold text-[#334155]">
              <strong className="text-[#0b57d0]">{engineerApprovedCount}</strong>{' '}
              Engineer-approved checksheet{engineerApprovedCount > 1 ? 's are' : ' is'} awaiting
              Admin final approval.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/machines/inspection-history')}
            className="px-3.5 py-1.5 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
          >
            Approve &amp; Close Checksheets
          </button>
        </div>
      )}

      {checksheetPerms.canFillAndSubmit && technicianActiveCount > 0 && (
        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-3.5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <ClipboardCheck className="w-4 h-4 text-[#0b57d0] shrink-0" />
            <span className="font-semibold text-[#334155]">
              Open <strong>Machine Inspection</strong> to fill or submit assigned checksheets, or
              track your submitted checksheet statuses in Inspection History.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/machines/inspection-history')}
            className="px-3.5 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0b57d0] text-[#0b57d0] hover:text-white text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
          >
            My Checksheets ({technicianActiveCount})
          </button>
        </div>
      )}

      {/* Machine Master Register Table Section */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">Machine Master Register &amp; Status</h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Click View Details to inspect full machine profile &amp; telemetry
              </p>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2.5 shrink-0">
              {canDeleteMachine && selectedMachineIds.length > 0 && (
                <button
                  type="button"
                  disabled={isBulkDeleting}
                  onClick={handleBulkDeleteSelected}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-60 text-white text-xs font-bold transition-all cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>
                    {isBulkDeleting
                      ? 'Deleting...'
                      : `Delete Selected (${selectedMachineIds.length})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubModalState({ isOpen: true, machine: null })}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#0b57d0] hover:text-[#0b57d0] text-[#334155] text-xs font-bold transition-all cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                <span>All Sub-Machines</span>
              </button>
              {canAddMachine && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsUploadModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#0b57d0] hover:text-[#0b57d0] text-[#334155] text-xs font-bold transition-all cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Upload Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenAddModal}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Machine</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search ID, machine name, model, make, serial..."
                className="w-full sm:w-64"
              />
              {/* 1st Filter: Main Machine (Injection Moulding, Utilities, Assembly) */}
              <select
                value={filter1MainMachine}
                onChange={(e) => {
                  setFilter1MainMachine(e.target.value);
                  setFilter2MachineId('');
                  setFilter3SubMachineId('');
                }}
                aria-label="Main Machine"
                className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer sm:w-60"
              >
                <option value="">Select Main Machine</option>
                {mainGroupFilterOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              {/* 2nd Filter: Machines in Selected Main Machine Group */}
              <select
                value={filter2MachineId}
                onChange={(e) => {
                  setFilter2MachineId(e.target.value);
                  setFilter3SubMachineId('');
                }}
                disabled={!filter1MainMachine || isFilter1Loading}
                aria-label="Machine"
                className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed sm:w-64"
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
                        <option key={machine.id} value={machine.id}>
                          {machine.name}
                          {srNo ? ` (SR No: ${srNo})` : ''}
                        </option>
                      );
                    })}
                  </>
                )}
              </select>

              {/* 3rd Filter: Auxiliary / Sub-Machines matching Machine SR No (only for Injection Moulding) */}
              <select
                value={filter3SubMachineId}
                onChange={(e) => setFilter3SubMachineId(e.target.value)}
                disabled={
                  !isImmSelected ||
                  !selectedFilter2Machine ||
                  isSubLoading ||
                  matchingAuxiliaryMachines.length === 0
                }
                aria-label="Auxiliary Machine"
                className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed sm:w-72"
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
                      Select Auxiliary Machine ({matchingAuxiliaryMachines.length} matching SR No: {getMachineSrNo(selectedFilter2Machine)})
                    </option>
                    {matchingAuxiliaryMachines.map((item) => (
                      <option key={item.filterKey} value={item.filterKey}>
                        {item.name}
                        {item.equipmentType ? ` — ${item.equipmentType}` : ''}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {isMachinesLoading || isFilter1Loading ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-[#64748b]">
              <Loader2 className="w-5 h-5 animate-spin text-[#0b57d0]" />
              <span>Loading machines from database...</span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  {canDeleteMachine && (
                    <th className="py-3.5 px-4">
                      <input
                        type="checkbox"
                        checked={
                          paginatedMachines.length > 0 &&
                          paginatedMachines.every((m) =>
                            selectedMachineIds.includes(m.id)
                          )
                        }
                        onChange={handleToggleSelectAllOnPage}
                        aria-label="Select all machines on page"
                      />
                    </th>
                  )}
                  {TABLE_COLUMNS.map((col) => (
                    <th key={col.key} className="py-3.5 px-5 whitespace-nowrap">
                      {col.label}
                    </th>
                  ))}
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                {paginatedMachines.map((machine, index) => (
                  <tr
                    key={machine.filterKey || `${machine.isSubMachine ? 'sub' : 'main'}-${machine.id}`}
                    className={`transition-colors ${!machine.isSubMachine &&
                      selectedFilter2Machine?.id === machine.id
                      ? 'bg-[#eef4ff]/70 hover:bg-[#eef4ff]'
                      : 'hover:bg-[#f8fafc]'
                      }`}
                  >
                    {canDeleteMachine && (
                      <td className="py-3.5 px-4">
                        {!machine.isSubMachine && (
                          <input
                            type="checkbox"
                            checked={selectedMachineIds.includes(machine.id)}
                            onChange={() =>
                              handleToggleSelectMachine(machine.id)
                            }
                            aria-label={`Select ${machine.name || machine.id}`}
                          />
                        )}
                      </td>
                    )}
                    {TABLE_COLUMNS.map((col) => {
                      if (col.key === 'sno') {
                        return (
                          <td
                            key={col.key}
                            className="py-3.5 px-5 text-[#64748b] font-semibold whitespace-nowrap"
                          >
                            {machine.sno ?? startItem + index}
                          </td>
                        );
                      }
                      if (col.key === 'name') {
                        return (
                          <td key={col.key} className="py-3.5 px-5 whitespace-nowrap">
                            <div>
                              <p className="font-semibold text-[#0f172a]">
                                {machine.name || machine.MachineName || '—'}
                              </p>
                              <p className="text-[11px] text-[#94a3b8]">
                                {machine.equipmentType || machine.MainMachine || ''}
                              </p>
                            </div>
                          </td>
                        );
                      }
                      const cellClass =
                        col.key === 'category'
                          ? 'text-[#334155] font-semibold'
                          : col.key === 'model' || col.key === 'maxLoad'
                            ? 'text-[#334155] font-medium'
                            : 'text-[#64748b]';

                      const rawFallbackMap = {
                        category: machine.category ?? machine.Category,
                        model: machine.model ?? machine.Model,
                        make: machine.make ?? machine.Make,
                        type: machine.type ?? machine.Type,
                        serialNo: machine.serialNo ?? machine.SerialNo,
                        yearOfManufacture:
                          machine.yearOfManufacture || machine.YearOfManu,
                        installationDate:
                          machine.installationDate ?? machine.InstalLDate,
                        maxLoad: machine.maxLoad ?? machine.MaxConnect,
                      };
                      const val = rawFallbackMap[col.key] ?? machine[col.key];
                      const displayVal =
                        val === undefined || val === null || val === ''
                          ? '—'
                          : val;

                      return (
                        <td
                          key={col.key}
                          className={`py-3.5 px-5 whitespace-nowrap ${cellClass}`}
                        >
                          {displayVal}
                        </td>
                      );
                    })}
                    <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/machines/details?id=${encodeURIComponent(
                              machine.id
                            )}${machine.isSubMachine ? '&type=sub' : ''}`,
                            { state: { machine } }
                          )
                        }
                        aria-label={`View details for ${machine.name || machine.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0b57d0] text-[#0b57d0] hover:text-white text-xs font-bold transition-all cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Details</span>
                      </button>
                      {machine.isSubMachine ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSubModalState({
                              isOpen: true,
                              machine:
                                machines.find(
                                  (m) =>
                                    String(m.id) === String(machine.machineId)
                                ) || null,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-all cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>Manage Sub-Machine</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setSubModalState({ isOpen: true, machine })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-all cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>Sub ({machine.subMachineCount ?? 0})</span>
                          </button>
                          {canEditMachine && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(machine)}
                              aria-label={`Edit ${machine.name || machine.id}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0b57d0] text-[#0b57d0] hover:text-white text-xs font-bold transition-all cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          {canDeleteMachine && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError('');
                                setDeletingMachine(machine);
                              }}
                              aria-label={`Delete ${machine.name || machine.id}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredMachines.length === 0 && (
                  <tr>
                    <td
                      colSpan={TABLE_COLUMNS.length + (canDeleteMachine ? 2 : 1)}
                      className="py-10 text-center text-sm text-[#64748b]"
                    >
                      No machines match your current search or filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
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

      {/* Excel upload modal */}
      <ExcelUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        existingMachines={machines}
        onImportSuccess={handleRefreshAll}
      />

      {/* Sub-Machines Management Modal */}
      <SubMachinesModal
        isOpen={subModalState.isOpen}
        onClose={() => setSubModalState({ isOpen: false, machine: null })}
        machine={subModalState.machine}
        allMachines={machines}
        canAdd={canAddMachine}
        canEdit={canEditMachine}
        canDelete={canDeleteMachine}
      />

      {/* Add / Edit Machine Popup Form Modal */}
      <Modal
        isOpen={isMachineModalOpen}
        onClose={handleCloseMachineModal}
        title={editingMachineId ? `Edit Machine — ${editingMachineId}` : 'Add New Machine'}
        subtitle={
          editingMachineId
            ? 'Update existing machine master details and operational status'
            : 'Register a new machine into the master register'
        }
        maxWidth="max-w-xl"
        scrollable
      >
        <form onSubmit={handleMachineFormSubmit} className="p-6 space-y-4 text-xs overflow-y-auto">
          {modalError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-[#b91c1c] font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-bold text-[#334155]">
                  Main Machine Name
                </label>
                {mainMachineOptions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsCustomMainMachine((prev) => !prev)}
                    className="text-[11px] font-bold text-[#0b57d0] hover:underline cursor-pointer"
                  >
                    {isCustomMainMachine ? 'Select Existing' : '+ Custom'}
                  </button>
                )}
              </div>
              {isCustomMainMachine || mainMachineOptions.length === 0 ? (
                <input
                  type="text"
                  value={formData.MainMachine}
                  onChange={(e) =>
                    setFormData({ ...formData, MainMachine: e.target.value })
                  }
                  placeholder="e.g. INJECTION MOULDING MACHINE"
                  className={inputCls}
                />
              ) : (
                <select
                  value={formData.MainMachine}
                  onChange={(e) => {
                    if (e.target.value === '__CUSTOM__') {
                      setIsCustomMainMachine(true);
                      setFormData({ ...formData, MainMachine: '' });
                    } else {
                      setFormData({ ...formData, MainMachine: e.target.value });
                    }
                  }}
                  className={inputCls}
                >
                  <option value="">Select Main Machine</option>
                  {formCategoryOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Custom Main Machine...</option>
                </select>
              )}
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                S.No.
              </label>
              <input
                type="number"
                min="1"
                value={formData.Sno}
                onChange={(e) =>
                  setFormData({ ...formData, Sno: e.target.value })
                }
                placeholder="Optional serial row no."
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Machine Name *
              </label>
              <input
                type="text"
                value={formData.MachineName}
                onChange={(e) =>
                  setFormData({ ...formData, MachineName: e.target.value })
                }
                placeholder="e.g. INJECTION MOULDING 660 TON I"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Category
              </label>
              <select
                value={formData.Category}
                onChange={(e) =>
                  setFormData({ ...formData, Category: e.target.value })
                }
                className={inputCls}
              >
                <option value="">—</option>
                {categorySelectOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Machine Sr. No.
              </label>
              <input
                type="text"
                value={formData.MachineSrNo}
                onChange={(e) =>
                  setFormData({ ...formData, MachineSrNo: e.target.value })
                }
                placeholder="e.g. 11"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Model
              </label>
              <input
                type="text"
                value={formData.Model}
                onChange={(e) =>
                  setFormData({ ...formData, Model: e.target.value })
                }
                placeholder="e.g. OMEGA 660-85 OZ"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Make
              </label>
              <input
                type="text"
                list="machine-make-options"
                value={formData.Make}
                onChange={(e) =>
                  setFormData({ ...formData, Make: e.target.value })
                }
                placeholder="e.g. MILACRON"
                className={inputCls}
              />
              <datalist id="machine-make-options">
                {makeDatalistOptions.map((mk) => (
                  <option key={mk} value={mk} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Type
              </label>
              <input
                type="text"
                list="machine-type-options"
                value={formData.Type}
                onChange={(e) =>
                  setFormData({ ...formData, Type: e.target.value })
                }
                placeholder="e.g. SERVO, ELECTRICAL"
                className={inputCls}
              />
              <datalist id="machine-type-options">
                {['SERVO', 'ELECTRICAL', 'Hydraulic', 'Hybrid', 'All Electrical'].map(
                  (t) => (
                    <option key={t} value={t} />
                  )
                )}
              </datalist>
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Serial No.
              </label>
              <input
                type="text"
                value={formData.SerialNo}
                onChange={(e) =>
                  setFormData({ ...formData, SerialNo: e.target.value })
                }
                placeholder="e.g. DJ601DA010100"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Year of Manufacture
              </label>
              <input
                type="number"
                min="1900"
                max="2100"
                value={formData.YearOfManu}
                onChange={(e) =>
                  setFormData({ ...formData, YearOfManu: e.target.value })
                }
                placeholder="e.g. 2017"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Installation Date
              </label>
              <input
                type="date"
                value={formData.InstalLDate}
                onChange={(e) =>
                  setFormData({ ...formData, InstalLDate: e.target.value })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Max Connected Load
              </label>
              <input
                type="text"
                value={formData.MaxConnect}
                onChange={(e) =>
                  setFormData({ ...formData, MaxConnect: e.target.value })
                }
                placeholder="e.g. 200 A or 2.5 KW"
                className={inputCls}
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleCloseMachineModal}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] disabled:opacity-60 text-white font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] transition-all cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : editingMachineId ? 'Update Machine' : 'Save Machine'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Admin Delete Machine Confirmation Modal */}
      <Modal
        isOpen={canDeleteMachine && Boolean(deletingMachine)}
        onClose={() => !isDeleting && setDeletingMachine(null)}
        title="Delete Machine"
        subtitle={
          deletingMachine
            ? `${deletingMachine.id} — ${deletingMachine.name}`
            : ''
        }
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          {deleteError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{deleteError}</span>
            </div>
          )}
          <p className="text-[#334155] font-medium leading-relaxed">
            Are you sure you want to delete machine{' '}
            <strong className="text-[#0b57d0]">{deletingMachine?.id}</strong> (
            <strong className="text-[#0f172a]">{deletingMachine?.name}</strong>)? This will deactivate the machine from the active register.
          </p>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setDeletingMachine(null)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] disabled:opacity-60 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDeleteMachine}
              className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {isDeleting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>{isDeleting ? 'Deleting...' : 'Delete Machine'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MachineStatus;
