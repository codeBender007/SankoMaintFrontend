import { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Loader2,
  AlertCircle,
  Layers,
} from 'lucide-react';
import Modal from '../../../components/common/Modal';
import SearchInput from '../../../components/common/SearchInput';
import { useMachines } from '../../../context/MachineContext';
import { useNotifications } from '../../../context/NotificationContext';

const inputCls =
  'w-full h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

const emptySubForm = (machine = null) => ({
  MachineId: machine?.id ? String(machine.id) : '',
  SubCategory: '',
  Sno: '',
  MachineName: '',
  MachineSrNo: machine?.machineSrNo ? String(machine.machineSrNo) : '',
  Model: '',
  Make: '',
  Type: '',
  SerialNo: '',
  YearOfManu: '',
  InstallDate: '',
  MaxConnect: '',
  ApproxCostInr: '',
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

const SubMachinesModal = ({
  isOpen,
  onClose,
  machine,
  allMachines = [],
  canAdd = false,
  canEdit = false,
  canDelete = false,
}) => {
  const {
    fetchSubMachines,
    fetchMachineSubMachines,
    fetchSubMachineById,
    createSubMachine,
    createMachineSubMachine,
    updateSubMachine,
    deleteSubMachine,
    bulkDeleteSubMachines,
  } = useMachines();
  const { notify } = useNotifications();

  const [subMachines, setSubMachines] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [selectedSubCategory, setSelectedSubCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const [selectedIds, setSelectedIds] = useState([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  // Add / Edit sub-machine form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSubId, setEditingSubId] = useState(null);
  const [formData, setFormData] = useState(() => emptySubForm(machine));
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const machineId = machine?.id || '';

  const loadSubMachines = useCallback(async () => {
    if (!isOpen) return;
    setIsLoading(true);
    setError('');
    try {
      const params = {
        sub_category: selectedSubCategory || undefined,
        search: searchQuery.trim() || undefined,
      };
      const res = machineId
        ? await fetchMachineSubMachines(machineId, params)
        : await fetchSubMachines(params);
      setSubMachines(res.sub_machines || []);
      setSubCategories(res.sub_categories || []);
      setSelectedIds([]);
    } catch (err) {
      setError(err?.message || 'Unable to load sub-machines from server.');
    } finally {
      setIsLoading(false);
    }
  }, [
    isOpen,
    machineId,
    selectedSubCategory,
    searchQuery,
    fetchMachineSubMachines,
    fetchSubMachines,
  ]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    const fetchInitial = async () => {
      setIsLoading(true);
      setError('');
      try {
        const params = {
          sub_category: selectedSubCategory || undefined,
          search: searchQuery.trim() || undefined,
        };
        const res = machineId
          ? await fetchMachineSubMachines(machineId, params)
          : await fetchSubMachines(params);
        if (active) {
          setSubMachines(res.sub_machines || []);
          setSubCategories(res.sub_categories || []);
          setSelectedIds([]);
        }
      } catch (err) {
        if (active) {
          setError(err?.message || 'Unable to load sub-machines from server.');
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchInitial();
    return () => {
      active = false;
    };
  }, [
    isOpen,
    machineId,
    selectedSubCategory,
    searchQuery,
    fetchMachineSubMachines,
    fetchSubMachines,
  ]);

  const handleCloseModal = () => {
    setIsFormOpen(false);
    setEditingSubId(null);
    setSelectedSubCategory('');
    setSearchQuery('');
    setSelectedIds([]);
    setError('');
    onClose();
  };

  const handleOpenAdd = () => {
    setEditingSubId(null);
    setFormError('');
    setFormData(emptySubForm(machine));
    setIsFormOpen(true);
  };

  const handleOpenEdit = async (sub) => {
    setEditingSubId(sub.id);
    setFormError('');
    const mapSubToForm = (s) => ({
      MachineId: String(s.machineId ?? s.MachineId ?? machine?.id ?? ''),
      SubCategory: s.subCategory ?? s.SubCategory ?? '',
      Sno: s.sno !== null && s.sno !== undefined ? String(s.sno) : '',
      MachineName: s.name ?? s.MachineName ?? '',
      MachineSrNo: s.machineSrNo ?? s.MachineSrNo ?? '',
      Model: s.model ?? s.Model ?? '',
      Make: s.make ?? s.Make ?? '',
      Type: s.type ?? s.Type ?? '',
      SerialNo: s.serialNo ?? s.SerialNo ?? '',
      YearOfManu: s.yearOfManufacture ?? s.YearOfManu ?? '',
      InstallDate: toIsoDateInput(s.installationDate ?? s.InstallDate),
      MaxConnect: s.maxLoad ?? s.MaxConnect ?? '',
      ApproxCostInr: s.approxCost ?? s.ApproxCostInr ?? '',
    });

    setFormData(mapSubToForm(sub));
    setIsFormOpen(true);

    try {
      const fresh = await fetchSubMachineById(sub.id);
      if (fresh) {
        setFormData(mapSubToForm(fresh));
      }
    } catch (err) {
      setFormError(err?.message || 'Failed to load latest sub-machine details.');
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!formData.SubCategory.trim() || !formData.MachineName.trim()) {
      setFormError('Sub-Category and Machine Name are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingSubId) {
        await updateSubMachine(editingSubId, formData);
        notify({
          type: 'success',
          title: 'Sub-Machine Updated',
          message: `Sub-machine "${formData.MachineName.trim()}" updated.`,
          route: '/machines',
        });
      } else if (machine?.id) {
        await createMachineSubMachine(machine.id, formData);
        notify({
          type: 'success',
          title: 'Sub-Machine Created',
          message: `Sub-machine "${formData.MachineName.trim()}" added to ${machine.name}.`,
          route: '/machines',
        });
      } else {
        if (!formData.MachineId) {
          setFormError('Please select a parent machine.');
          setIsSubmitting(false);
          return;
        }
        await createSubMachine(formData);
        notify({
          type: 'success',
          title: 'Sub-Machine Created',
          message: `Sub-machine "${formData.MachineName.trim()}" created.`,
          route: '/machines',
        });
      }
      setIsFormOpen(false);
      setEditingSubId(null);
      await loadSubMachines();
    } catch (err) {
      setFormError(
        err?.data?.detail || err?.message || 'Failed to save sub-machine.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteOne = async (sub) => {
    if (!canDelete) return;
    setError('');
    try {
      await deleteSubMachine(sub.id);
      notify({
        type: 'success',
        title: 'Sub-Machine Deleted',
        message: `Sub-machine "${sub.name}" deleted.`,
        route: '/machines',
      });
      await loadSubMachines();
    } catch (err) {
      setError(err?.message || 'Failed to delete sub-machine.');
    }
  };

  const handleBulkDelete = async () => {
    if (!canDelete || selectedIds.length === 0 || isBulkDeleting) return;
    setIsBulkDeleting(true);
    setError('');
    try {
      const res = await bulkDeleteSubMachines(selectedIds);
      notify({
        type: 'success',
        title: 'Sub-Machines Deleted',
        message: res?.message || `Deleted ${selectedIds.length} sub-machine(s).`,
        route: '/machines',
      });
      await loadSubMachines();
    } catch (err) {
      setError(err?.message || 'Failed to bulk delete sub-machines.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === subMachines.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(subMachines.map((s) => s.id));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleCloseModal}
      title={
        machine
          ? `Sub-Machines — ${machine.name}`
          : 'All Auxiliary Sub-Machines'
      }
      subtitle={
        machine
          ? `Main Machine: ${machine.equipmentType || '—'} | SR No: ${machine.machineSrNo || '—'}`
          : 'Manage all auxiliary sub-machines across the plant'
      }
      maxWidth="max-w-5xl"
      scrollable
    >
      <div className="p-5 space-y-4 overflow-y-auto text-xs">
        {error && (
          <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-[#b91c1c] font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search sub-machine, model, make, serial..."
              className="w-full sm:w-64"
            />
            <select
              value={selectedSubCategory}
              onChange={(e) => setSelectedSubCategory(e.target.value)}
              aria-label="Filter by Sub-Category"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
            >
              <option value="">All Sub-Categories ({subCategories.length})</option>
              {subCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {canDelete && selectedIds.length > 0 && (
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={handleBulkDelete}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-60 text-white font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {isBulkDeleting
                    ? 'Deleting...'
                    : `Delete Selected (${selectedIds.length})`}
                </span>
              </button>
            )}
            {canAdd && (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Sub-Machine</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Add/Edit Sub-Machine Form */}
        {isFormOpen && (
          <form
            onSubmit={handleFormSubmit}
            className="p-4 rounded-xl bg-[#f8fafc] border border-[#d6deeb] space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-extrabold text-[#0f172a]">
                {editingSubId ? 'Edit Sub-Machine' : 'Add Sub-Machine'}
              </h4>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="text-[#64748b] hover:text-[#0f172a] font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
            {formError && (
              <div className="p-2.5 rounded-lg bg-[#feeceb] border border-red-200 text-[#b91c1c] font-semibold">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {!machine?.id && (
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Parent Machine *
                  </label>
                  <select
                    value={formData.MachineId}
                    onChange={(e) =>
                      setFormData({ ...formData, MachineId: e.target.value })
                    }
                    className={inputCls}
                    required
                  >
                    <option value="">Select Machine</option>
                    {allMachines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.machineSrNo ? `(SR ${m.machineSrNo})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block font-bold text-[#334155] mb-1">
                  Sub-Category *
                </label>
                <input
                  type="text"
                  value={formData.SubCategory}
                  onChange={(e) =>
                    setFormData({ ...formData, SubCategory: e.target.value })
                  }
                  placeholder="e.g. TWIN LOADER, ROBOT"
                  className={inputCls}
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1">
                  Machine Name *
                </label>
                <input
                  type="text"
                  value={formData.MachineName}
                  onChange={(e) =>
                    setFormData({ ...formData, MachineName: e.target.value })
                  }
                  placeholder="e.g. TWIN LOADER"
                  className={inputCls}
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1">
                  Machine Sr. No.
                </label>
                <input
                  type="text"
                  value={formData.MachineSrNo}
                  onChange={(e) =>
                    setFormData({ ...formData, MachineSrNo: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1">
                  Model
                </label>
                <input
                  type="text"
                  value={formData.Model}
                  onChange={(e) =>
                    setFormData({ ...formData, Model: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1">
                  Make
                </label>
                <input
                  type="text"
                  value={formData.Make}
                  onChange={(e) =>
                    setFormData({ ...formData, Make: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1">
                  Serial No.
                </label>
                <input
                  type="text"
                  value={formData.SerialNo}
                  onChange={(e) =>
                    setFormData({ ...formData, SerialNo: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1">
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
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1">
                  Installation Date
                </label>
                <input
                  type="date"
                  value={formData.InstallDate}
                  onChange={(e) =>
                    setFormData({ ...formData, InstallDate: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block font-bold text-[#334155] mb-1">
                  Max Connected Load
                </label>
                <input
                  type="text"
                  value={formData.MaxConnect}
                  onChange={(e) =>
                    setFormData({ ...formData, MaxConnect: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-60 text-white font-bold cursor-pointer"
              >
                {isSubmitting
                  ? 'Saving...'
                  : editingSubId
                    ? 'Update Sub-Machine'
                    : 'Save Sub-Machine'}
              </button>
            </div>
          </form>
        )}

        {/* Sub-Machines Table */}
        <div className="border border-[#edf1f7] rounded-xl overflow-x-auto">
          {isLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-[#64748b] font-semibold">
              <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
              <span>Loading sub-machines...</span>
            </div>
          ) : subMachines.length === 0 ? (
            <div className="py-10 flex flex-col items-center justify-center gap-1.5 text-[#64748b]">
              <Layers className="w-5 h-5 text-[#94a3b8]" />
              <span className="font-semibold">No sub-machines found.</span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[10px] font-bold text-[#64748b] uppercase">
                  {canDelete && (
                    <th className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={
                          subMachines.length > 0 &&
                          selectedIds.length === subMachines.length
                        }
                        onChange={toggleSelectAll}
                        aria-label="Select all sub-machines"
                      />
                    </th>
                  )}
                  <th className="py-2.5 px-3">Sub-Category</th>
                  <th className="py-2.5 px-3">SR No</th>
                  <th className="py-2.5 px-3">Name</th>

                  <th className="py-2.5 px-3">Model</th>
                  <th className="py-2.5 px-3">Make</th>
                  <th className="py-2.5 px-3">Serial No</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9]">
                {subMachines.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#f8fafc]">
                    {canDelete && (
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(sub.id)}
                          onChange={() => toggleSelect(sub.id)}
                          aria-label={`Select ${sub.name}`}
                        />
                      </td>
                    )}
                    <td className="py-2.5 px-3 font-bold text-[#0c1bd6]">
                      {sub.subCategory || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[#475569]">
                      {sub.machineSrNo || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#0f172a]">
                      {sub.name || '—'}
                    </td>

                    <td className="py-2.5 px-3 text-[#475569]">
                      {sub.model || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[#475569]">
                      {sub.make || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[#475569]">
                      {sub.serialNo || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(sub)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white font-bold cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteOne(sub)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default SubMachinesModal;
