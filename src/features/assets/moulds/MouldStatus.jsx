import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  ArrowUpRight,
  Plus,
  Edit3,
  Trash2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useAssets } from '../../../context/AssetContext';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import { MOULD_STATUSES, MOULD_TYPES } from '../assetData';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

const formatDate = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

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

const emptyForm = (moulds, mouldType = MOULD_TYPES[0]) => ({
  id: `MLD-SG-${800 + moulds.length + 1}`,
  name: '',
  mouldType,
  make: '',
  model: '',
  serialNo: '',
  cavities: '2',
  compatibleMachines: [],
  location: 'Tool Room Rack A-01',
  installationDate: new Date().toISOString().slice(0, 10),
  status: 'Available',
  remarks: '',
});

const MouldStatus = () => {
  const navigate = useNavigate();
  const { moulds, machines, registerMould, updateMould, deleteMould } = useAssets();
  const { hasPermission } = useAuth();

  // RBAC permission checks (no hardcoded role names)
  const canAddMould = hasPermission('machines.add');
  const canEditMould = hasPermission('machines.edit');
  const canDeleteMould = hasPermission('admin.manage_users');

  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMouldId, setEditingMouldId] = useState(null);
  const [formData, setFormData] = useState(() => emptyForm(moulds));
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const { notify } = useNotifications();

  // Brief initial hydration indicator for consistent loading UX
  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 180);
    return () => clearTimeout(timer);
  }, []);

  const showFeedback = (type, message) => {
    notify({
      type: type || 'info',
      title: type === 'error' ? 'Mould Error' : 'Mould Status Updated',
      message,
      route: '/assets/moulds',
    });
  };

  const typeCounts = moulds.reduce((acc, m) => {
    const key = m.mouldType || MOULD_TYPES[0];
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const filteredMoulds = moulds.filter((m) => {
    const matchesStatus = statusFilter === 'All' || m.status === statusFilter;
    const matchesType =
      typeFilter === 'All' || (m.mouldType || MOULD_TYPES[0]) === typeFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [m.id, m.name, m.make, m.serialNo]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    return matchesStatus && matchesType && matchesSearch;
  });

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedMoulds,
    setCurrentPage,
  } = usePagination(filteredMoulds, 10, `${searchQuery}|${statusFilter}|${typeFilter}`);

  const handleOpenDetails = (mould) => {
    navigate(`/assets/moulds/details?id=${encodeURIComponent(mould.id)}`, {
      state: { mould },
    });
  };

  const handleOpenAddModal = () => {
    if (!canAddMould) return;
    setEditingMouldId(null);
    setFormError('');
    setFormData(
      emptyForm(moulds, typeFilter === 'All' ? MOULD_TYPES[0] : typeFilter)
    );
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (mould) => {
    if (!canEditMould || !mould) return;
    setEditingMouldId(mould.id);
    setFormError('');
    setFormData({
      id: mould.id || '',
      name: mould.name || '',
      mouldType: mould.mouldType || MOULD_TYPES[0],
      make: mould.make || '',
      model: mould.model || '',
      serialNo: mould.serialNo || '',
      cavities: String(mould.cavities ?? 1),
      compatibleMachines: Array.isArray(mould.compatibleMachines)
        ? mould.compatibleMachines
        : [],
      location: mould.location || mould.currentLocation || '',
      installationDate: toIsoDateInput(mould.installationDate),
      status: MOULD_STATUSES.includes(mould.status) ? mould.status : 'Available',
      remarks: mould.remarks || '',
    });
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingMouldId(null);
    setFormError('');
  };

  const toggleCompatibleMachine = (machineId) => {
    setFormData((prev) => {
      const exists = prev.compatibleMachines.includes(machineId);
      return {
        ...prev,
        compatibleMachines: exists
          ? prev.compatibleMachines.filter((id) => id !== machineId)
          : [...prev.compatibleMachines, machineId],
      };
    });
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    setFormError('');

    const cleanId = formData.id.trim().toUpperCase();
    const cleanName = formData.name.trim();
    const cleanMake = formData.make.trim();
    const cleanModel = formData.model.trim();
    const cleanSerial = formData.serialNo.trim();
    const cleanLocation = formData.location.trim();
    const cavitiesNum = Number(formData.cavities);

    if (
      !cleanId ||
      !cleanName ||
      !cleanMake ||
      !cleanModel ||
      !cleanSerial ||
      !cleanLocation ||
      !Number.isFinite(cavitiesNum) ||
      cavitiesNum < 1
    ) {
      setFormError(
        'Please complete all required fields (Mould ID, Name, Make, Model, Serial Number, Cavities ≥ 1, and Location).'
      );
      return;
    }

    // Unique Mould ID validation (Add mode)
    if (
      !editingMouldId &&
      moulds.some((m) => m.id.trim().toLowerCase() === cleanId.toLowerCase())
    ) {
      setFormError(`Mould ID "${cleanId}" already exists. Please enter a unique Mould ID.`);
      return;
    }

    // Unique Serial Number validation (Add & Edit)
    const duplicateSerial = moulds.find(
      (m) =>
        m.id !== editingMouldId &&
        String(m.serialNo || '').trim().toLowerCase() === cleanSerial.toLowerCase()
    );
    if (duplicateSerial) {
      setFormError(
        `Serial Number "${cleanSerial}" is already assigned to ${duplicateSerial.id}.`
      );
      return;
    }

    const formattedInstall = formData.installationDate
      ? formatDate(formData.installationDate)
      : '—';

    const payload = {
      name: cleanName,
      mouldType: formData.mouldType,
      make: cleanMake,
      model: cleanModel,
      serialNo: cleanSerial,
      cavities: cavitiesNum,
      compatibleMachines: formData.compatibleMachines,
      location: cleanLocation,
      currentLocation: cleanLocation,
      installationDate: formattedInstall,
      status: formData.status,
      remarks: formData.remarks.trim(),
    };

    if (editingMouldId) {
      if (!canEditMould) return;
      updateMould(editingMouldId, payload);
      showFeedback('success', `Mould ${editingMouldId} updated successfully.`);
    } else {
      if (!canAddMould) return;
      registerMould({
        id: cleanId,
        partNumber: '—',
        customer: 'Internal Program',
        steelGrade: 'P20',
        dimensions: '—',
        weightKg: 0,
        runnerCategory: formData.mouldType === 'Hot Runner Mould' ? 'Hot Runner' : 'Cold Runner',
        runnerType: formData.mouldType,
        cycleTime: '—',
        ejectionType: '—',
        coolingCircuits: 0,
        tonnageRange: '—',
        assignedMachineId: '',
        totalShots: 0,
        ratedLifeShots: 100000,
        refurbIntervalShots: 50000,
        shotsSinceRefurb: 0,
        lastServiceDate: new Date().toISOString().slice(0, 10),
        nextServiceDate: '—',
        ...payload,
      });
      showFeedback('success', `Mould ${cleanId} (${cleanName}) added to register.`);
    }

    handleCloseModal();
  };

  const handleConfirmDelete = () => {
    if (!canDeleteMould || !deleteTarget) return;
    deleteMould(deleteTarget.id);
    showFeedback('success', `Mould ${deleteTarget.id} deleted from register.`);
    setDeleteTarget(null);
  };

  const pillCls = (active) =>
    `px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
      active
        ? 'bg-[#0c1bd6] text-white shadow-xs'
        : 'bg-[#f3f6fb] text-[#475569] hover:text-[#0f172a]'
    }`;

  return (
    <div className="space-y-5">
      {/* Mould Master Register Table Section */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mould Master Register &amp; Status
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Click View Details to inspect full mould specifications, compatibility &amp; status
              </p>
            </div>

            {canAddMould && (
              <div className="ml-auto flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Mould</span>
                </button>
              </div>
            )}
          </div>

          {/* Mould Type Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {['All', ...MOULD_TYPES].map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={pillCls(typeFilter === type).replace(
                  'bg-[#0c1bd6]',
                  'bg-[#0f172a]'
                )}
              >
                {type === 'All'
                  ? `All Moulds (${moulds.length})`
                  : `${type} (${typeCounts[type] || 0})`}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search Mould ID, name, make, or serial number..."
              className="w-full sm:w-80"
            />

            {/* Segmented Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {['All', ...MOULD_STATUSES].map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={pillCls(statusFilter === status)}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-[#64748b]">
              <Loader2 className="w-5 h-5 animate-spin text-[#0c1bd6]" />
              <span>Loading mould master register...</span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  <th className="py-3.5 px-5 whitespace-nowrap">S.No.</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Mould ID</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Mould Name</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Mould Type</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Make</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Model</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Serial Number</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Cavities</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Compatible Machine(s)</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Location</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Installation Date</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Current Status</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                {paginatedMoulds.map((mould, index) => (
                  <tr key={mould.id} className="hover:bg-[#f8fafc] transition-colors">
                    <td className="py-3.5 px-5 text-[#64748b] font-semibold whitespace-nowrap">
                      {startItem + index}
                    </td>
                    <td className="py-3.5 px-5 font-bold text-[#0c1bd6] whitespace-nowrap">
                      {mould.id}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#0f172a] whitespace-nowrap">
                      {mould.name}
                    </td>
                    <td className="py-3.5 px-5 text-[#334155] font-medium whitespace-nowrap">
                      {mould.mouldType || '—'}
                    </td>
                    <td className="py-3.5 px-5 text-[#64748b] whitespace-nowrap">
                      {mould.make || '—'}
                    </td>
                    <td className="py-3.5 px-5 text-[#334155] font-medium whitespace-nowrap">
                      {mould.model || '—'}
                    </td>
                    <td className="py-3.5 px-5 text-[#64748b] whitespace-nowrap">
                      {mould.serialNo || '—'}
                    </td>
                    <td className="py-3.5 px-5 text-[#334155] font-semibold whitespace-nowrap">
                      {mould.cavities ?? '—'}
                    </td>
                    <td className="py-3.5 px-5 text-[#334155] font-medium whitespace-nowrap">
                      {Array.isArray(mould.compatibleMachines) &&
                      mould.compatibleMachines.length > 0
                        ? mould.compatibleMachines.join(', ')
                        : '—'}
                    </td>
                    <td className="py-3.5 px-5 text-[#64748b] whitespace-nowrap">
                      {mould.location || mould.currentLocation || '—'}
                    </td>
                    <td className="py-3.5 px-5 text-[#64748b] whitespace-nowrap">
                      {mould.installationDate || '—'}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <StatusBadge status={mould.status} showDot />
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-1.5">
                      {canEditMould && (
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(mould)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      {canDeleteMould && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(mould)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#feeceb] hover:bg-red-200/70 text-[#b91c1c] text-xs font-bold transition-colors cursor-pointer"
                          title="Delete Mould"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenDetails(mould)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Details</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredMoulds.length === 0 && (
                  <tr>
                    <td colSpan={13} className="py-10 text-center text-sm text-[#64748b]">
                      No moulds match your current search or filters.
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

      {/* Add / Edit Mould Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingMouldId ? `Edit Mould — ${editingMouldId}` : 'Add New Mould'}
        subtitle={
          editingMouldId
            ? 'Update existing mould master details and operational status'
            : 'Register a new mould into the master register'
        }
        maxWidth="max-w-2xl"
        scrollable
      >
        <form onSubmit={handleFormSubmit} className="p-6 space-y-4 text-xs overflow-y-auto">
          {formError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-[#b91c1c] font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Mould ID *</label>
              <input
                type="text"
                value={formData.id}
                disabled={Boolean(editingMouldId)}
                onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                className={`${inputCls} font-bold disabled:opacity-65 disabled:cursor-not-allowed`}
                placeholder="e.g. MLD-SG-801"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Mould Name *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Door Trim Clip Housing 2-Cavity"
                className={inputCls}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Mould Type *</label>
              <select
                value={formData.mouldType}
                onChange={(e) => setFormData({ ...formData, mouldType: e.target.value })}
                className={inputCls}
              >
                {MOULD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Make *</label>
              <input
                type="text"
                value={formData.make}
                onChange={(e) => setFormData({ ...formData, make: e.target.value })}
                placeholder="e.g. Sanko MoldTech"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Model *</label>
              <input
                type="text"
                value={formData.model}
                onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                placeholder="e.g. SM-204-HR"
                className={inputCls}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Serial Number *
              </label>
              <input
                type="text"
                value={formData.serialNo}
                onChange={(e) => setFormData({ ...formData, serialNo: e.target.value })}
                placeholder="e.g. SN-MLD-2026-0801"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Number of Cavities *
              </label>
              <input
                type="number"
                min="1"
                value={formData.cavities}
                onChange={(e) => setFormData({ ...formData, cavities: e.target.value })}
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Status *</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className={inputCls}
              >
                {MOULD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Location *</label>
              <input
                type="text"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                placeholder="e.g. Tool Room Rack A-01"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Installation Date
              </label>
              <input
                type="date"
                value={formData.installationDate}
                onChange={(e) =>
                  setFormData({ ...formData, installationDate: e.target.value })
                }
                className={inputCls}
              />
            </div>
          </div>

          {/* Compatible Machine(s) from Machine Master */}
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Compatible Machine(s) — Select from Machine Master
            </label>
            <div className="max-h-36 overflow-y-auto p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-2">
              {machines.map((m) => {
                const checked = formData.compatibleMachines.includes(m.id);
                return (
                  <label
                    key={m.id}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#eef4ff] border-[#0c1bd6]/40 text-[#0c1bd6] font-bold'
                        : 'bg-white border-[#edf1f7] text-[#334155] font-medium'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCompatibleMachine(m.id)}
                      className="accent-[#0c1bd6]"
                    />
                    <span className="truncate">
                      {m.id} — {m.name}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">Remarks</label>
            <textarea
              rows={2}
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              placeholder="Optional tooling notes, maintenance observations, or storage instructions..."
              className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={handleCloseModal}
              className="px-4 py-2.5 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer"
            >
              {editingMouldId ? 'Save Changes' : 'Add Mould'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Mould Deletion"
        subtitle="This action removes the mould record from the master register"
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="p-6 space-y-4 text-xs">
            <p className="text-[#334155] leading-relaxed">
              Are you sure you want to delete{' '}
              <strong className="text-[#0f172a]">
                {deleteTarget.id} — {deleteTarget.name}
              </strong>{' '}
              (Serial: <strong>{deleteTarget.serialNo}</strong>)?
            </p>
            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold cursor-pointer"
              >
                Delete Mould
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default MouldStatus;
