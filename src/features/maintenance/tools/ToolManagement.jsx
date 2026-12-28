import { useEffect, useState } from 'react';
import {
  Plus,
  Edit3,
  Eye,
  RotateCcw,
  AlertTriangle,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import { loadFromStorage, saveToStorage } from '../../../utils/storage';
import {
  TOOL_CATEGORIES,
  TOOL_CONDITIONS,
  TOOL_CONDITION_VARIANTS,
  initialTools,
} from './toolData';

const TOOLS_STORAGE_KEY = 'sanko_gosei_tool_inventory_v1';

const isValidToolRecord = (item) =>
  Boolean(
    item &&
      typeof item === 'object' &&
      typeof item.toolId === 'string' &&
      item.toolId.trim() &&
      typeof item.toolName === 'string' &&
      item.toolName.trim()
  );

const loadInitialTools = () => {
  const stored = loadFromStorage(TOOLS_STORAGE_KEY, null);
  if (!Array.isArray(stored) || stored.length === 0) {
    return initialTools;
  }

  const seen = new Set();
  const validStored = stored.filter((item) => {
    if (!isValidToolRecord(item)) return false;
    const key = item.toolId.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (validStored.length === 0) {
    return initialTools;
  }

  // Preserve any seed records not yet present without overwriting saved edits or duplicating
  const missingSeeds = initialTools.filter(
    (seed) => !seen.has(seed.toolId.trim().toLowerCase())
  );

  return [...validStored, ...missingSeeds];
};

const ToolManagement = () => {
  const { hasPermission } = useAuth();
  const { notify } = useNotifications();
  const [tools, setTools] = useState(loadInitialTools);

  useEffect(() => {
    saveToStorage(TOOLS_STORAGE_KEY, tools);
  }, [tools]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [conditionFilter, setConditionFilter] = useState('All Conditions');

  // Modals
  const [isToolFormOpen, setIsToolFormOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [toolFormError, setToolFormError] = useState('');
  const [selectedToolDetails, setSelectedToolDetails] = useState(null);

  // Add / Edit Tool form
  const [toolForm, setToolForm] = useState({
    toolId: '',
    toolName: '',
    toolCategory: TOOL_CATEGORIES[0],
    makeModel: '',
    totalQuantity: 1,
    availableQuantity: 1,
    toolCondition: 'Good',
    location: '',
    remarks: '',
  });

  // Permissions driven by AuthContext
  const canAddTool = hasPermission('inventory.add_tool');
  const canEditTool = hasPermission('inventory.edit_tool');

  // Filtered tools
  const filteredTools = tools.filter((tool) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      tool.toolId.toLowerCase().includes(q) ||
      tool.toolName.toLowerCase().includes(q) ||
      (tool.makeModel || '').toLowerCase().includes(q) ||
      (tool.location || '').toLowerCase().includes(q);
    const matchesCategory =
      categoryFilter === 'All Categories' || tool.toolCategory === categoryFilter;
    const matchesCondition =
      conditionFilter === 'All Conditions' || tool.toolCondition === conditionFilter;

    return matchesSearch && matchesCategory && matchesCondition;
  });

  const toolsPagination = usePagination(
    filteredTools,
    10,
    `${searchQuery}|${categoryFilter}|${conditionFilter}`
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('All Categories');
    setConditionFilter('All Conditions');
  };

  // Open Add Tool Modal
  const handleOpenAddModal = () => {
    if (!canAddTool) return;
    setIsEditMode(false);
    setToolFormError('');
    const maxNum = tools.reduce((max, t) => {
      const n = Number(String(t.toolId).split('-').pop());
      return Number.isNaN(n) ? max : Math.max(max, n);
    }, 200);
    setToolForm({
      toolId: `TL-${maxNum + 1}`,
      toolName: '',
      toolCategory: TOOL_CATEGORIES[0],
      makeModel: '',
      totalQuantity: 1,
      availableQuantity: 1,
      toolCondition: 'Good',
      location: 'Tool Room Bay-1',
      remarks: '',
    });
    setIsToolFormOpen(true);
  };

  // Open Edit Tool Modal
  const handleOpenEditModal = (tool) => {
    if (!canEditTool) return;
    setIsEditMode(true);
    setToolFormError('');
    setToolForm({
      toolId: tool.toolId,
      toolName: tool.toolName,
      toolCategory: tool.toolCategory,
      makeModel: tool.makeModel || '',
      totalQuantity: tool.totalQuantity ?? 1,
      availableQuantity: tool.availableQuantity ?? 0,
      toolCondition: tool.toolCondition,
      location: tool.location || '',
      remarks: tool.remarks || '',
    });
    setIsToolFormOpen(true);
  };

  // Submit Add / Edit Tool with validation
  const handleToolFormSubmit = (e) => {
    e.preventDefault();
    if (isEditMode && !canEditTool) return;
    if (!isEditMode && !canAddTool) return;

    const trimmedId = toolForm.toolId.trim();
    const trimmedName = toolForm.toolName.trim();
    const trimmedMakeModel = toolForm.makeModel.trim();
    const trimmedLocation = toolForm.location.trim();
    const totalQty = Number(toolForm.totalQuantity);
    const availableQty = Number(toolForm.availableQuantity);

    if (!trimmedId) {
      setToolFormError('Tool ID is required.');
      return;
    }

    if (!trimmedName) {
      setToolFormError('Tool Name is required.');
      return;
    }

    if (!isEditMode) {
      const duplicateExists = tools.some(
        (t) => t.toolId.toLowerCase() === trimmedId.toLowerCase()
      );
      if (duplicateExists) {
        setToolFormError(
          `Tool ID "${trimmedId}" already exists. Please enter a unique Tool ID.`
        );
        return;
      }
    }

    if (
      toolForm.totalQuantity === '' ||
      Number.isNaN(totalQty) ||
      totalQty < 0
    ) {
      setToolFormError('Total Quantity must be 0 or greater.');
      return;
    }

    if (
      toolForm.availableQuantity === '' ||
      Number.isNaN(availableQty) ||
      availableQty < 0
    ) {
      setToolFormError('Available Quantity must be 0 or greater.');
      return;
    }

    if (availableQty > totalQty) {
      setToolFormError('Available Quantity cannot exceed Total Quantity.');
      return;
    }

    setToolFormError('');

    const normalizedTool = {
      toolId: trimmedId,
      toolName: trimmedName,
      toolCategory: toolForm.toolCategory,
      makeModel: trimmedMakeModel,
      totalQuantity: totalQty,
      availableQuantity: availableQty,
      toolCondition: toolForm.toolCondition,
      location: trimmedLocation,
      remarks: toolForm.remarks.trim(),
    };

    if (isEditMode) {
      setTools((prev) =>
        prev.map((t) => (t.toolId === trimmedId ? normalizedTool : t))
      );
    } else {
      setTools((prev) => [normalizedTool, ...prev]);
    }

    setIsToolFormOpen(false);
    notify({
      type: 'success',
      title: isEditMode ? 'Tool Updated' : 'Tool Added',
      message: `${normalizedTool.toolId} (${normalizedTool.toolName}) ${isEditMode ? 'updated' : 'added to tool register'}.`,
      roles: ['Admin', 'Engineer', 'Technician'],
      route: '/inventory/tools',
    });
  };

  return (
    <div className="space-y-5">
      {/* Search & Filters Card */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 flex-1">
            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Search Tool
              </label>
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Tool ID, name, make/model, location..."
                variant="bordered"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Tool Category
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                <option value="All Categories">All Categories</option>
                {TOOL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Condition
              </label>
              <select
                value={conditionFilter}
                onChange={(e) => setConditionFilter(e.target.value)}
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                <option value="All Conditions">All Conditions</option>
                {TOOL_CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>

            {canAddTool && (
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="h-10 px-4 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Tool</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 9-Column Tool Inventory Table */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-extrabold text-[#0f172a]">
              Tool Inventory
            </h3>
            <p className="text-xs font-medium text-[#64748b] mt-0.5">
              Registered tools, quantities, condition, and storage locations
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-xs font-bold self-start sm:self-auto">
            {filteredTools.length} Tool{filteredTools.length === 1 ? '' : 's'} Listed
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="py-3.5 px-4">Tool ID</th>
                <th className="py-3.5 px-4">Tool Name</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Make / Model</th>
                <th className="py-3.5 px-4">Total Quantity</th>
                <th className="py-3.5 px-4">Available Quantity</th>
                <th className="py-3.5 px-4">Condition</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
              {toolsPagination.paginatedItems.map((tool) => (
                <tr
                  key={tool.toolId}
                  className="hover:bg-[#f8fafc]/80 transition-colors"
                >
                  <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                    {tool.toolId}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-[#0f172a] whitespace-nowrap">
                    {tool.toolName}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className="px-2.5 py-1 rounded-lg bg-[#f3f6fb] text-[#334155] text-xs font-bold">
                      {tool.toolCategory}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-[#475569] font-medium whitespace-nowrap">
                    {tool.makeModel || '—'}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-[#334155] whitespace-nowrap">
                    {tool.totalQuantity}
                  </td>
                  <td className="py-3.5 px-4 font-extrabold text-[#0f172a] whitespace-nowrap">
                    {tool.availableQuantity}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <StatusBadge
                      status={tool.toolCondition}
                      variant={TOOL_CONDITION_VARIANTS[tool.toolCondition] || 'blue'}
                      showDot
                    />
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f3f6fb] text-[#334155] text-xs font-bold">
                      <MapPin className="w-3 h-3 text-[#0c1bd6]" />
                      {tool.location || '—'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedToolDetails(tool)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>

                    {canEditTool && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(tool)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredTools.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-[#64748b]">
                    No tools match your selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={toolsPagination.currentPage}
          totalPages={toolsPagination.totalPages}
          totalItems={toolsPagination.totalItems}
          startItem={toolsPagination.startItem}
          endItem={toolsPagination.endItem}
          onPageChange={toolsPagination.setCurrentPage}
        />
      </section>

      {/* Modal 1: Add / Edit Tool */}
      <Modal
        isOpen={isToolFormOpen}
        onClose={() => {
          setIsToolFormOpen(false);
          setToolFormError('');
        }}
        title={isEditMode ? `Edit Tool (${toolForm.toolId})` : 'Add New Tool'}
        subtitle={
          isEditMode
            ? 'Update tool inventory details, quantities, condition, or location'
            : 'Register a new tool in Tool Inventory'
        }
        scrollable
      >
        <form onSubmit={handleToolFormSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          {toolFormError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{toolFormError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Tool ID *</label>
              <input
                type="text"
                required
                disabled={isEditMode}
                value={toolForm.toolId}
                onChange={(e) => {
                  setToolForm({ ...toolForm, toolId: e.target.value });
                  setToolFormError('');
                }}
                placeholder="e.g. TL-208"
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0c1bd6]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Category *
              </label>
              <select
                value={toolForm.toolCategory}
                onChange={(e) =>
                  setToolForm({ ...toolForm, toolCategory: e.target.value })
                }
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                {TOOL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">Tool Name *</label>
            <input
              type="text"
              required
              value={toolForm.toolName}
              onChange={(e) => {
                setToolForm({ ...toolForm, toolName: e.target.value });
                setToolFormError('');
              }}
              placeholder="e.g. Digital Vernier Caliper 300mm"
              className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Make / Model *
              </label>
              <input
                type="text"
                required
                value={toolForm.makeModel}
                onChange={(e) =>
                  setToolForm({ ...toolForm, makeModel: e.target.value })
                }
                placeholder="e.g. Mitutoyo / CD-12AX"
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Condition *
              </label>
              <select
                value={toolForm.toolCondition}
                onChange={(e) =>
                  setToolForm({ ...toolForm, toolCondition: e.target.value })
                }
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
              >
                {TOOL_CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Total Quantity *
              </label>
              <input
                type="number"
                min="0"
                required
                value={toolForm.totalQuantity}
                onChange={(e) => {
                  setToolForm({ ...toolForm, totalQuantity: e.target.value });
                  setToolFormError('');
                }}
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Available Quantity *
              </label>
              <input
                type="number"
                min="0"
                required
                value={toolForm.availableQuantity}
                onChange={(e) => {
                  setToolForm({ ...toolForm, availableQuantity: e.target.value });
                  setToolFormError('');
                }}
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Location *
            </label>
            <input
              type="text"
              required
              value={toolForm.location}
              onChange={(e) =>
                setToolForm({ ...toolForm, location: e.target.value })
              }
              placeholder="e.g. Tool Room Bay-1"
              className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#334155] mb-1.5">Remarks</label>
            <input
              type="text"
              value={toolForm.remarks}
              onChange={(e) => setToolForm({ ...toolForm, remarks: e.target.value })}
              placeholder="Calibration date, maintenance notes, or storage remarks..."
              className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setIsToolFormOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer"
            >
              {isEditMode ? 'Update Tool' : 'Save Tool'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: View Tool Details (Inventory Info Only) */}
      <Modal
        isOpen={Boolean(selectedToolDetails)}
        onClose={() => setSelectedToolDetails(null)}
        maxWidth="max-w-xl"
        headerContent={
          selectedToolDetails && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0c1bd6] text-xs font-extrabold">
                {selectedToolDetails.toolId}
              </span>
              <StatusBadge
                status={selectedToolDetails.toolCondition}
                variant={
                  TOOL_CONDITION_VARIANTS[selectedToolDetails.toolCondition] || 'blue'
                }
                showDot
              />
            </div>
          )
        }
      >
        {selectedToolDetails && (
          <div className="p-6 space-y-4 text-xs">
            <div>
              <p className="text-[#64748b] font-medium">Tool Name</p>
              <h4 className="text-base font-extrabold text-[#0f172a] mt-0.5">
                {selectedToolDetails.toolName}
              </h4>
            </div>

            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
              <div>
                <p className="text-[#64748b]">Category</p>
                <p className="font-bold text-[#0f172a] mt-0.5">
                  {selectedToolDetails.toolCategory}
                </p>
              </div>
              <div>
                <p className="text-[#64748b]">Make / Model</p>
                <p className="font-bold text-[#0f172a] mt-0.5">
                  {selectedToolDetails.makeModel || '—'}
                </p>
              </div>
              <div>
                <p className="text-[#64748b]">Total Quantity</p>
                <p className="text-sm font-extrabold text-[#0f172a] mt-0.5">
                  {selectedToolDetails.totalQuantity}
                </p>
              </div>
              <div>
                <p className="text-[#64748b]">Available Quantity</p>
                <p className="text-sm font-extrabold text-[#15803d] mt-0.5">
                  {selectedToolDetails.availableQuantity}
                </p>
              </div>
              <div>
                <p className="text-[#64748b]">Location</p>
                <p className="font-bold text-[#0c1bd6] mt-0.5">
                  {selectedToolDetails.location || '—'}
                </p>
              </div>
              <div>
                <p className="text-[#64748b]">Condition</p>
                <p className="font-bold text-[#0f172a] mt-0.5">
                  {selectedToolDetails.toolCondition}
                </p>
              </div>
              {selectedToolDetails.remarks && (
                <div className="col-span-2">
                  <p className="text-[#64748b]">Remarks</p>
                  <p className="font-medium text-[#334155] mt-0.5">
                    {selectedToolDetails.remarks}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#f1f5f9]">
              {canEditTool && (
                <button
                  type="button"
                  onClick={() => {
                    const tool = selectedToolDetails;
                    setSelectedToolDetails(null);
                    handleOpenEditModal(tool);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#eef4ff] text-[#0c1bd6] font-bold hover:bg-[#0c1bd6] hover:text-white transition-colors cursor-pointer"
                >
                  Edit Tool
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedToolDetails(null)}
                className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ToolManagement;
